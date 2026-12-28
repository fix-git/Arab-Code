import "server-only";
import { deliverRecovery } from "./recovery-delivery";
import { randomInt } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { index, open, seal } from "./crypto";
import { flags, json, throttle } from "./session";
import { store } from "./store";
import { accountSender, signupOtpMail } from "./account-mail";
import { accountEmailTaken } from "./account-email";
import { recoveryEvent } from "./password-reset";

export const signupCookie = "__Host-arab-signup-otp";

function readEmail(input: unknown) {
  if (typeof input !== "string") return null;
  const value = input.trim().normalize("NFC").toLowerCase();
  return value.length <= 254 && /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u.test(value) ? value : null;
}
const proofFor = (subject: string, code: string) => index("signup-otp:v1", subject + ":" + code);

// Signup starts with an emailed one-time code instead of a link: the address
// owner proves mailbox control first, then picks a username (password
// optional) and the account is created verified. Responses stay opaque for
// addresses that already own an account.
export async function requestSignupOtp(req: NextRequest, input: Record<string, unknown>) {
  const email = readEmail(input.email);
  if (!email) return json({ error: "invalid" }, 400);
  const subject = index("email", email);
  if (await throttle(req, "signup-otp-ip", 25) || await throttle(req, "signup-otp-mail", 3, subject))
    return json({ error: "limit" }, 429);
  const key = process.env.ARAB_RESEND_API_KEY?.trim();
  if (!key) {
    recoveryEvent("unconfigured");
    return json({ error: "service" }, 503);
  }
  const en = input.lang === "en";
  // Respond before the lookup so delivery timing and cooldowns cannot reveal membership.
  after(async () => {
    try {
      if (await accountEmailTaken(subject)) return;
      const code = String(randomInt(0, 100000000)).padStart(8, "0");
      const prepared = await store<{ ok: number } | null>({
        op: "signupOtpPrepare", subject, proof: proofFor(subject, code),
      });
      if (!prepared?.ok) {
        recoveryEvent("not_prepared");
        return;
      }
      const result = await deliverRecovery(JSON.stringify({
        from: accountSender, to: [email], ...signupOtpMail(code, en),
      }), key);
      recoveryEvent(result.accepted ? "accepted" : "failed", result.status, result.attempts);
    } catch {
      recoveryEvent("unavailable");
    }
  });
  return json({ ok: true }, 202, { "Retry-After": "60" });
}

export async function verifySignupOtp(req: NextRequest, input: Record<string, unknown>) {
  const email = readEmail(input.email);
  const code = typeof input.code === "string" ? input.code.trim() : "";
  if (!email || !/^\d{8}$/.test(code)) return json({ error: "invalid" }, 400);
  const subject = index("email", email);
  if (await throttle(req, "signup-otp-verify-ip", 45) || await throttle(req, "signup-otp-verify-mail", 12, subject))
    return json({ error: "limit" }, 429);
  const result = await store<{ ok: number } | null>({
    op: "signupOtpConsume", subject, proof: proofFor(subject, code),
  });
  if (!result?.ok) return json({ error: "invalid_code" }, 400);
  // Disclose membership only to a verified mailbox owner. Never issue
  // signup proof or a login session for an existing account.
  if (await accountEmailTaken(subject)) return json({ error: "existing" }, 409);
  const response = json({ ok: true });
  response.cookies.set(signupCookie, seal("signup-otp", { subject, expires: Date.now() + 600000 }), { ...flags, maxAge: 600 });
  return response;
}

// Subject bound by a fresh OTP verification, or undefined. Registration
// only treats the email as verified when this matches the signup email.
export function signupProofSubject(req: NextRequest): string | undefined {
  try {
    const proof = open<{ subject: string; expires: number }>("signup-otp", req.cookies.get(signupCookie)?.value || "");
    return proof.expires > Date.now() && /^[a-zA-Z0-9_-]{43}$/.test(proof.subject) ? proof.subject : undefined;
  } catch {
    return undefined;
  }
}
