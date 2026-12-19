import "server-only";
import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { index, passwordHash, seal, verifyPassword } from "./crypto";
import { issue, json, throttle } from "./session";
import { store } from "./store";
import { requiresEmailVerification, sendSignupVerification } from "./email-verification";

type EmailInput = { email?: unknown; username?: unknown; password?: unknown; lang?: unknown };
export async function emailAuth(
  req: NextRequest,
  data: EmailInput,
  register: boolean,
) {
  if (typeof data.email !== "string" || typeof data.password !== "string")
    return json({ error: "invalid" }, 400);
  const email = data.email.trim().toLowerCase(),
    password = data.password;
  if (!email || email.length > 254 || !password || password.length > 128)
    return json({ error: "invalid" }, 400);
  const lookup = index(email.includes("@") ? "email" : "username", email);
  const action = register ? "register" : "login";
  if (
    (await throttle(req, action, register ? 8 : 35)) ||
    (await throttle(req, action, register ? 4 : 10, lookup))
  )
    return json({ error: "limit" }, 429);
  let id: string;
  let expectedPassword: string | undefined;
  if (register) {
    const name = typeof data.username === "string" ? data.username.trim() : "";
    if (
      !/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u.test(email) ||
      !/^[\p{L}\p{N}_-]{3,32}$/u.test(name) ||
      Array.from(password).length < 15 ||
      !password.trim()
    )
      return json({ error: "invalid" }, 400);
    const hash = await passwordHash(password);
    if (requiresEmailVerification()) {
      const [emailTaken, nameTaken] = await Promise.all([
        store<{ id: string } | null>({ op: "lookup", key: lookup }),
        store<{ id: string } | null>({
          op: "lookup",
          key: index("username", name.toLowerCase()),
        }),
      ]);
      if (emailTaken) return json({ error: "unavailable" }, 409);
      if (nameTaken) return json({ error: "username_taken" }, 409);
      return sendSignupVerification({ email, name, hash }, data.lang, req.nextUrl.origin);
    }
    const user = await store<{ id: string } | null>({
      op: "create",
      provider: "email",
      id: randomUUID(),
      subject: lookup,
      username: index("username", name.toLowerCase()),
      password: hash,
      profile: seal("profile", { name, email }),
      verified: 0,
    });
    if (!user) return json({ error: "unavailable" }, 409);
    id = user.id;
  } else {
    const user = await store<{ id: string; password_hash: string } | null>({
      op: "lookup",
      key: lookup,
    });
    if (!(await verifyPassword(password, user?.password_hash)) || !user)
      return json({ error: "credentials" }, 401);
    id = user.id;
    expectedPassword = user.password_hash;
  }
  return issue(req, json({ ok: true }), id, expectedPassword, undefined,
    register ? undefined : () => json({ error: "account_restricted", appealOnly: true }, 403));
}
