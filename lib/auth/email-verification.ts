import "server-only";
import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { digest, index, open, seal, verifyPassword } from "./crypto";
import { issue, json, throttle, sessionDigest } from "./session";
import { store } from "./store";
import { siteOrigin } from "../site";
import { emailVerificationRequired } from "../security-config";
import { accountSender, activationMail } from "./account-mail";
import { recordHealth } from "../record-platform-health";

import { emailKey, registerAccount } from "./account-email";

const purpose = "signup-email-v1";
const lifetime = 30 * 60 * 1000;

// uid is set only for legacy unverified accounts re-verifying ownership;
// their row already exists and confirmSignup flips email_verified instead
// of creating a new account.
type PendingSignup = { email: string; name: string; hash: string; expires: number; uid?: string; signupId?: string };

export function requiresEmailVerification() {
  return emailVerificationRequired();
}

// A receipt can only check this specific registration. It cannot activate the
// account or issue a session. Duplicate signups receive a nonmatching UUID.
const statusPurpose = "signup-status-v1";
type Receipt = { key: string; id: string; expires: number };
export function waitingResponse(key: string, id: string = randomUUID(), expires = Date.now() + lifetime) {
  const receipt = seal(statusPurpose, { key, id, expires });
  return json({ ok: true, verifyEmail: true, receipt }, 202);
}

export async function signupStatus(req: NextRequest, input: Record<string, unknown>) {
  const value = input.receipt;
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{80,512}$/.test(value))
    return json({ error: "invalid" }, 400);
  let receipt: Receipt;
  try {
    receipt = open<Receipt>(statusPurpose, value);
  } catch {
    return json({ error: "invalid" }, 400);
  }
  if (!Number.isSafeInteger(receipt.expires) || receipt.expires <= Date.now())
    return json({ error: "expired" }, 410);
  if (await throttle(req, "signup-status", 150, digest(value))) return json({ error: "limit" }, 429);
  const row = await store<{ id: string; email_verified: number } | null>({ op: "lookup", key: receipt.key });
  if (row?.id !== receipt.id || row.email_verified !== 1) return json({ activated: false });
  const hash = await sessionDigest();
  const viewer = hash ? await store<{ id: string } | null>({ op: "session", hash }) : null;
  return json({ activated: true, signedIn: viewer?.id === receipt.id });
}

export async function sendSignupVerification(
  input: Omit<PendingSignup, "expires" | "signupId">,
  lang: unknown,
  localOrigin: string,
) {
  let succeeded = false;
  try {
    // Normalize at this single choke point: one caller passes the fresh
    // signup name, the other passes a name read back from a legacy profile.
    input = {
      ...input,
      name: input.name.normalize("NFC"),
      email: input.email.trim().normalize("NFC").toLowerCase(),
    };
    const apiKey = process.env.ARAB_RESEND_API_KEY;
    if (!apiKey) throw Error();
    const expires = Date.now() + lifetime;
    const signupId = input.uid ?? randomUUID();
    const token = seal(purpose, { ...input, signupId, expires });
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
        from: accountSender,
        to: [input.email],
        ...activationMail(url, lang === "en"),
      }),
    });
    await response.body?.cancel().catch(() => {});
    if (!response.ok) throw Error();
    succeeded = true;
    return waitingResponse(index("email", input.email), signupId, expires);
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
  if (pending.uid) {
    // Legacy account: flip the existing row to verified. Bound to the
    // password hash carried by the sealed token, so a password change
    // since the mail was sent invalidates the link. No data is deleted.
    const flipped = await store<{ id: string } | null>({
      op: "verifyEmail", id: pending.uid, password: pending.hash,
    });
    return flipped
      ? issue(req, json({ ok: true }), flipped.id)
      : json({ error: "credentials" }, 401);
  }
  const key = emailKey(pending.email);
  const user = await registerAccount({
    op: "create",
    provider: "email",
    id: pending.signupId ?? randomUUID(),
    subject: key,
    emailKey: key,
    username: index("username", pending.name.toLowerCase()),
    password: pending.hash,
    profile: seal("profile", { name: pending.name, email: pending.email }),
    verified: 1,
  });
  if (!user || !("id" in user)) {
    if (user?.reason === "email_taken") return json({ error: "already_registered" }, 409);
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
