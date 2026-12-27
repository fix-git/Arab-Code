import "server-only";
import { deliverRecovery } from "./recovery-delivery";
import { randomInt } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { index } from "./crypto";
import { issue, json, throttle } from "./session";
import { store } from "./store";
import { accountSender, otpMail } from "./account-mail";
import { recoveryEvent } from "./password-reset";

function readEmail(input: unknown) {
  if (typeof input !== "string") return null;
  const value = input.trim().normalize("NFC").toLowerCase();
  return value.length <= 254 && /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u.test(value) ? value : null;
}
const proofFor = (subject: string, code: string) => index("otp-login:v1", subject + ":" + code);

// Passwordless sign-in for verified email accounts. The request response is
// deliberately opaque (202) whether or not the address has an account, and
// codes are only ever prepared for email-provider accounts — an address
// registered through Google/GitHub/Discord/etc. cannot enter this way.
export async function requestOtp(req: NextRequest, input: Record<string, unknown>) {
  const email = readEmail(input.email);
  if (!email) return json({ error: "invalid" }, 400);
  const subject = index("email", email);
  if (await throttle(req, "otp-request-ip", 25) || await throttle(req, "otp-request-mail", 3, subject))
    return json({ error: "limit" }, 429);
  const key = process.env.ARAB_RESEND_API_KEY?.trim();
  if (!key && process.env.VERCEL_ENV === "production") {
    recoveryEvent("unconfigured");
    return json({ error: "service" }, 503);
  }
  const en = input.lang === "en";
  after(async () => {
    if (!key) return;
    try {
      const code = String(randomInt(0, 100000000)).padStart(8, "0");
      const prepared = await store<{ ok: number } | null>({ op: "otpPrepare", subject, proof: proofFor(subject, code) });
      if (!prepared?.ok) return recoveryEvent("not_prepared");
      const result = await deliverRecovery(JSON.stringify({
        from: accountSender, to: [email], ...otpMail(code, en),
      }), key);
      recoveryEvent(result.accepted ? "accepted" : "failed", result.status, result.attempts);
    } catch {
      recoveryEvent("unavailable");
    }
  });
  return json({ ok: true }, 202, { "Retry-After": "60" });
}

export async function verifyOtp(req: NextRequest, input: Record<string, unknown>) {
  const email = readEmail(input.email);
  const code = typeof input.code === "string" ? input.code.trim() : "";
  if (!email || !/^\d{8}$/.test(code)) return json({ error: "invalid" }, 400);
  const subject = index("email", email);
  if (await throttle(req, "otp-login-ip", 45) || await throttle(req, "otp-login-mail", 12, subject))
    return json({ error: "limit" }, 429);
  const result = await store<{ uid: string; ok: number } | null>({
    op: "otpConsume", subject, proof: proofFor(subject, code),
  });
  if (!result?.ok || !result.uid) return json({ error: "invalid_code" }, 400);
  return issue(req, json({ ok: true }), result.uid, undefined, undefined,
    () => json({ error: "account_restricted", appealOnly: true }, 403));
}
