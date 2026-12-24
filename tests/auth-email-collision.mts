import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const base = "http://localhost:3281";
const post = (route: string, data: object, cookie = "") =>
  fetch(base + "/api/auth/" + route, {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Origin: base, "Content-Type": "application/json", cookie },
    redirect: "manual",
  });
const get = (route: string, cookie = "") =>
  fetch(base + route, { redirect: "manual", headers: { cookie } });
function session(res: Response, name = "session") {
  const value = res.headers.getSetCookie()
    .find((item) => item.startsWith("__Host-arab-" + name + "="));
  assert(value && /HttpOnly/i.test(value) && /Secure/i.test(value) && /SameSite=lax/i.test(value));
  return value.split(";")[0];
}

const signup = await post("register", {
  email: "qa@example.invalid",
  username: "qa_collision",
  password: randomBytes(20).toString("hex"),
});
assert.equal(signup.status, 200);
assert.ok(session(signup));

for (const provider of ["github", "google", "discord", "vercel", "vanitasx"]) {
  const start = await post("start/" + provider, { lang: "en" });
  assert.equal(start.status, 200, provider);
  const params = new URL((await start.json()).url).searchParams;
  assert.equal(params.get("redirect_uri"),
    "https://arabcode.bmg-inc.web.id/api/auth/callback/" + provider);
  const code = params.get("code_challenge") + "." + (params.get("nonce") || "");
  const callback = await get(
    "/api/auth/callback/" + provider + "?code=" + encodeURIComponent(code) +
      "&state=" + encodeURIComponent(params.get("state") || ""),
    session(start, "oauth"),
  );
  assert.equal(callback.status, 303, provider);
  const expected = provider === "vanitasx"
    ? "https://arabcode.bmg-inc.web.id/en/login?error=existing&link=vanitasx"
    : "https://arabcode.bmg-inc.web.id/en/login?error=existing";
  assert.equal(callback.headers.get("location"), expected, provider);
  assert.equal(callback.headers.getSetCookie().some((item) =>
    item.startsWith("__Host-arab-session=")), false, provider);
  console.log("PASS duplicate mailbox rejected for " + provider);
}
console.log("PASS one email account cannot be duplicated by any supported OAuth provider");
