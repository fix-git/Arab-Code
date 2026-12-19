import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = "http://localhost:3281";
const post = (action: string, body: object) =>
  fetch(base + "/api/auth/" + action, {
    method: "POST",
    headers: { Origin: base, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const user = {
  email: "pending@example.invalid",
  username: "pending_member",
  password: "fixture-password-very-long",
  lang: "ar",
};
const registration = await post("register", user);
assert.equal(registration.status, 202);
assert.equal(registration.headers.get("set-cookie"), null);
assert.equal((await registration.json()).verifyEmail, true);
assert.equal((await post("login", user)).status, 401);
const mail = JSON.parse(readFileSync(process.env.ARAB_TEST_EMAIL_OUT!, "utf8"));
assert.deepEqual(mail.to, [user.email]);
const url = new URL(mail.text.match(/https?:\/\/[^\s]+\/activate#[A-Za-z0-9_-]+/)[0]);
assert.equal(url.origin, base);
assert.equal(url.pathname, "/ar/activate");
assert.equal(url.search, "");
const token = url.hash.slice(1);
assert.ok(token.length > 100);
const page = await fetch(url);
assert.equal(page.status, 200);
assert.ok(!page.headers.getSetCookie().some((s) => s.startsWith("__Host-arab-session=")));
assert.equal((await post("login", user)).status, 401);
assert.equal((await post("activate", { token, password: "other-password" })).status, 401);
const confirmation = await post("activate", { token, password: user.password });
assert.equal(confirmation.status, 200);
const cookie = confirmation.headers.getSetCookie().find((s) => s.startsWith("__Host-arab-session="))!.split(";")[0];
const settings = await fetch(base + "/en/settings", { headers: { cookie } });
const html = await settings.text();
assert.match(html, /Verified/);
assert.doesNotMatch(html, /Email not verified/);
const replay = await post("activate", { token, password: user.password });
assert.equal(replay.status, 409);
assert.equal((await replay.json()).error, "already_registered");
const duplicateName = await post("register", { ...user, email: "new@example.invalid" });
assert.equal(duplicateName.status, 409);
assert.equal((await duplicateName.json()).error, "username_taken");
assert.equal((await post("login", user)).status, 200);
console.log("PASS signup waits for email ownership, confirmation requires original password, and replay cannot create another account.");
