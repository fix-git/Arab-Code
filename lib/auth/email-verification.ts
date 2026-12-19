import "server-only";
import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { digest, index, open, seal, verifyPassword } from "./crypto";
import { issue, json, throttle } from "./session";
import { store } from "./store";
import { siteOrigin } from "../site";
import { recordHealth } from "../record-platform-health";

const purpose = "signup-email-v1";
const lifetime = 30 * 60 * 1000;
const sender = "Arab Code <no-reply@mail.arabcode.bmg-inc.web.id>";
const templateId = "fc66513c-5d37-4f09-a60a-95408caafcb9";
type PendingSignup = { email: string; name: string; hash: string; expires: number };

export function requiresEmailVerification() {
  return process.env.ARAB_EMAIL_VERIFY === "1";
}

export async function sendSignupVerification(
  input: Omit<PendingSignup, "expires">,
  lang: unknown,
  localOrigin: string,
) {
  let succeeded = false;
  try {
    const apiKey = process.env.ARAB_RESEND_API_KEY;
    if (!apiKey) throw Error();
    const token = seal(purpose, { ...input, expires: Date.now() + lifetime });
    const origin = process.env.VERCEL ? siteOrigin : localOrigin;
    const url = origin + (lang === "en" ? "/en" : "/ar") + "/activate#" + token;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: sender,
        to: [input.email],
        template: { id: templateId, variables: { ACTIVATION_URL: url } },
      }),
    });
    await response.body?.cancel().catch(() => {});
    if (!response.ok) throw Error();
    succeeded = true;
    return json({ ok: true, verifyEmail: true }, 202);
  } catch {
    return json({ error: "service" }, 503);
  } finally {
    recordHealth("activation_email", succeeded);
  }
}

export async function confirmSignup(req: NextRequest, input: Record<string, unknown>) {
  if (!requiresEmailVerification()) return json({ error: "service" }, 503);
  const { token, password } = input;
  if (
    typeof token !== "string" || !/^[A-Za-z0-9_-]{60,2000}$/.test(token) ||
    typeof password !== "string" || password.length > 128 || !password
  ) return json({ error: "invalid" }, 400);
  if (await throttle(req, "email-confirm", 25)) return json({ error: "limit" }, 429);
  let pending: PendingSignup;
  try {
    pending = open<PendingSignup>(purpose, token);
    if (!Number.isSafeInteger(pending.expires) || pending.expires <= Date.now())
      return json({ error: "expired" }, 410);
  } catch {
    return json({ error: "expired" }, 410);
  }
  if (await throttle(req, "email-confirm", 8, digest(token)))
    return json({ error: "limit" }, 429);
  // Require the original password so opening an unsolicited link cannot
  // activate a signup someone else started for this mailbox.
  if (!(await verifyPassword(password, pending.hash)))
    return json({ error: "credentials" }, 401);
  const user = await store<{ id: string } | null>({
    op: "create",
    provider: "email",
    id: randomUUID(),
    subject: index("email", pending.email),
    username: index("username", pending.name.toLowerCase()),
    password: pending.hash,
    profile: seal("profile", { name: pending.name, email: pending.email }),
    verified: 1,
  });
  if (!user) {
    // Only after proving possession of the signup token and its password
    // distinguish a used link from a username claimed in the meantime.
    const existing = await store<{ id: string } | null>({
      op: "lookup", key: index("email", pending.email),
    });
    if (existing) return json({ error: "already_registered" }, 409);
    const claimedName = await store<{ id: string } | null>({
      op: "lookup", key: index("username", pending.name.toLowerCase()),
    });
    return json({ error: claimedName ? "username_taken" : "unavailable" }, 409);
  }
  return issue(req, json({ ok: true }), user.id);
}
