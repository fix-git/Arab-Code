import "server-only";
import type { NextRequest } from "next/server";
import { randomBytes, randomUUID } from "node:crypto";
import { captchaOk } from "./captcha";
import { index, open, passwordHash, seal, verifyPassword } from "./crypto";
import { isWeakPassword } from "./password-policy";
import { securityEvent } from "../security-log";
import { flags, issue, json, throttle } from "./session";
import { signupCookie, signupProofSubject } from "./signup-otp";
import { store } from "./store";
import { requiresEmailVerification, sendSignupVerification, waitingResponse } from "./email-verification";

import { accountEmailTaken, registerAccount, emailKey } from "./account-email";

import { mutate } from "../portal";
import { isAgentHandle } from "../agent-identity";

type EmailInput = { displayName?: unknown; email?: unknown; username?: unknown; password?: unknown; lang?: unknown; turnstileToken?: unknown };
export async function emailAuth(
  req: NextRequest,
  data: EmailInput,
  register: boolean,
) {
  if (typeof data.email !== "string")
    return json({ error: "invalid" }, 400);
  const email = data.email.trim().normalize("NFC").toLowerCase(),
    // Password is optional for OTP-verified signup (details step may omit it).
    password = typeof data.password === "string" ? data.password : "";
  if (!email || email.length > 254 || password.length > 128 || (!register && !password))
    return json({ error: "invalid" }, 400);
  const lookup = index(email.includes("@") ? "email" : "username", email);
  const viaOtp = register && email.includes("@") && signupProofSubject(req) === lookup;
  const action = register ? "register" : "login";
  if (
    (await throttle(req, action, register ? 8 : 35)) ||
    (await throttle(req, action, register ? 4 : 10, lookup))
  )
    return json({ error: "limit" }, 429);
  let profilePending = false;
  let id: string;
  let expectedPassword: string | undefined;
  if (register) {
    // NFC-normalize like the email above and the login lookup: without it the
    // same display name in decomposed form would index to a different
    // username_key and could never sign in by username.
    const name = typeof data.username === "string" ? data.username.trim().normalize("NFC") : "";
    if (
      !/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u.test(email) ||
      !/^[\p{L}\p{N}_-]{3,32}$/u.test(name) ||
      // A password is optional after OTP verification; when one is set it
      // must still pass the full policy. Without OTP it stays mandatory.
      (password
        ? Array.from(password).length < 15 || !password.trim() || isWeakPassword(password, email)
        : !viaOtp)
    )
      return json({ error: "invalid" }, 400);
    if (!(await captchaOk(req, data.turnstileToken,"signup")))
      return json({ error: "captcha" }, 400);
    const displayName = typeof data.displayName === "string" ? data.displayName.trim().normalize("NFC") : "";
    const handle = name.toLowerCase();
    if (viaOtp && data.displayName !== undefined) {
      if (!displayName || displayName.length > 60 || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(displayName)
        || !/^[a-z][a-z0-9_-]{2,23}$/.test(handle)) return json({error:"invalid"},400);
      if (handle.startsWith("dev-") || isAgentHandle(handle) || ["arabcode","admin","support","moderator","bmg"].includes(handle))
        return json({error:"username_taken"},409);
      const snapshot = await store<{people:{handle:string}[]}>({op:"hub",uid:"",alias:"",action:{type:"list",item:"",person:handle}});
      if (snapshot.people.some(person=>person.handle===handle)) return json({error:"username_taken"},409);
    }
    if (requiresEmailVerification() && !viaOtp) {
      const [emailTaken, nameTaken] = await Promise.all([
        accountEmailTaken(lookup),
        store<{ id: string } | null>({
          op: "lookup",
          key: index("username", name.toLowerCase()),
        }),
      ]);
      // Handles are public, so a taken username whose email is free can be
      // reported without paying for the expensive password hash. Every
      // other path hashes first (below) so timing stays comparable.
      if (nameTaken && !emailTaken) return json({ error: "username_taken" }, 409);
      const hash = await passwordHash(password);
      // Anti-enumeration: an already-registered email gets the exact same
      // response shape as a fresh signup. No mail is sent to the victim
      // address. The passwordHash above already ran, keeping timing
      // comparable between the taken and fresh paths.
      if (emailTaken) return waitingResponse(lookup);
      if (nameTaken) return json({ error: "username_taken" }, 409);
      return sendSignupVerification({ email, name, hash }, data.lang, req.nextUrl.origin);
    }
    // OTP-verified accounts may skip the password: store a hash of a random
    // secret (the row still needs one) — sign-in then works via OTP codes,
    // and setting a real password stays available through reset.
    const hash = await passwordHash(password || randomBytes(32).toString("base64url"));
    const user = await registerAccount({
      op: "create",
      provider: "email",
      id: randomUUID(),
      subject: lookup,
      emailKey: lookup,
      username: index("username", name.toLowerCase()),
      password: hash,
      profile: seal("profile", { name: viaOtp && displayName ? displayName : name, email }),
      verified: viaOtp ? 1 : 0,
    });
    if (!user || !("id" in user)) return json({ error: "unavailable" }, 409);
    id = user.id;
    if (viaOtp && displayName) {
      // The account already exists. Never invite a duplicate registration on a profile error.
      try {
        const saved = await mutate(id, {type:"profile",handle,displayName,bio:""});
        profilePending = !saved || typeof saved !== "object" || !("handle" in saved);
      } catch { profilePending = true; }
    }
  } else {
    const user = await store<{ id: string; password_hash: string; provider: string; email_verified: number; profile_box: string } | null>({
      op: "lookup",
      key: lookup,
    });
    if (!(await verifyPassword(password, user?.password_hash)) || !user) {
      securityEvent("login_failed", { action });
      return json({ error: "credentials" }, 401);
    }
    // Legacy unverified email accounts never receive a full session while
    // verification is required (always the case in production). Their data
    // is preserved; re-verification flips the existing row (see
    // email-verification.ts). Resends are account-throttled.
    if (
      requiresEmailVerification() &&
      user.provider === "email" &&
      user.email_verified !== 1
    ) {
      if (await throttle(req, "login-verify-resend", 3, lookup))
        return waitingResponse(lookup);
      let knownEmail = email.includes("@") ? email : "";
      let knownName = "";
      try {
        const profile = open<{ email: string; name: string }>("profile", user.profile_box);
        knownEmail = profile.email || knownEmail;
        knownName = profile.name || "";
      } catch {}
      if (!knownEmail || !user.password_hash)
        return json({ error: "credentials" }, 401);
      return sendSignupVerification(
        { email: knownEmail, name: knownName, hash: user.password_hash, uid: user.id },
        data.lang,
        req.nextUrl.origin,
      );
    }
    id = user.id;
    expectedPassword = user.password_hash;
  }
  const result = await issue(req, json({ ok: true, profilePending }), id, expectedPassword, undefined,
    register ? undefined : () => json({ error: "account_restricted", appealOnly: true }, 403));
  if (viaOtp) result.cookies.set(signupCookie, "", { ...flags, maxAge: 0 });
  return result;
}
