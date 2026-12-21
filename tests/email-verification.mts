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
const signup = await registration.json();
assert.equal(signup.verifyEmail, true);
assert.ok(signup.receipt && !signup.receipt.includes(user.email));
const waiting = await fetch(base+"/ar/check-email");
assert.equal(waiting.status,200);
assert.match(await waiting.text(),/راجع بريدك الإلكتروني/);
const checkStatus = async (receipt: string, cookie = "") => {
  const response = await fetch(base+"/api/auth/signup-status", {
    method:"POST", headers: {Origin:base,"Content-Type":"application/json",cookie},
    body:JSON.stringify({receipt}),
  });
  assert.equal(response.status,200);
  assert.equal(response.headers.get("set-cookie"),null);
  assert.match(response.headers.get("cache-control")||"",/no-store/);
  return response.json();
};
assert.deepEqual(await checkStatus(signup.receipt),{activated:false});
assert.equal((await post("login", user)).status, 401);
const mail = JSON.parse(readFileSync(process.env.ARAB_TEST_EMAIL_OUT!, "utf8"));
assert.deepEqual(mail.to, [user.email]);
const url = new URL(mail.text.match(/https?:\/\/[^\s]+\/activate#[A-Za-z0-9_-]+/)[0]);
assert.match(mail.html,/#cc785c/i);
assert.match(mail.html,/تأكيد البريد الإلكتروني/);
assert.ok(mail.html.includes(url.href));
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
assert.deepEqual(await checkStatus(signup.receipt),{activated:false});
const confirmation = await post("activate", { token, password: user.password });
assert.equal(confirmation.status, 200);
const cookie = confirmation.headers.getSetCookie().find((s) => s.startsWith("__Host-arab-session="))!.split(";")[0];
assert.deepEqual(await checkStatus(signup.receipt),{activated:true,signedIn:false});
assert.deepEqual(await checkStatus(signup.receipt,cookie),{activated:true,signedIn:true});
const duplicate = await post("register",{...user, username:"other_fixture_member"});
assert.equal(duplicate.status,202);
const other = await duplicate.json();
assert.deepEqual(Object.keys(other).sort(),Object.keys(signup).sort());
assert.equal(other.receipt.length,signup.receipt.length);
assert.deepEqual(await checkStatus(other.receipt),{activated:false});
console.log("PASS waiting page and signup-specific confirmation across tabs and devices");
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

async function providerSignIn(provider: "google" | "github") {
  const start = await post("start/" + provider, { lang:"en" });
  assert.equal(start.status,200);
  const fields = new URL((await start.json()).url).searchParams;
  const proof = fields.get("code_challenge") + "." + (fields.get("nonce") || "");
  return fetch(base + "/api/auth/callback/" + provider + "?" + new URLSearchParams({
    code:proof, state:fields.get("state")!,
  }),{ redirect:"manual",headers:{cookie:start.headers.getSetCookie().find(s=>s.startsWith("__Host-arab-oauth="))!.split(";")[0]} });
}
const google = await providerSignIn("google");
assert.match(google.headers.get("location") ?? "", /\/en\/home$/);
const previousMail = readFileSync(process.env.ARAB_TEST_EMAIL_OUT!,"utf8");
const takenGoogle = await post("register",{...user,email:" QA@EXAMPLE.INVALID ",username:"different_google_name"});
assert.equal(takenGoogle.status,202);
assert.deepEqual(Object.keys(await takenGoogle.json()).sort(),Object.keys(signup).sort());
assert.equal(readFileSync(process.env.ARAB_TEST_EMAIL_OUT!,"utf8"),previousMail);
const github = await providerSignIn("github");
assert.match(github.headers.get("location") ?? "", /\/en\/login\?error=existing$/);
assert.ok(!github.headers.getSetCookie().some(s=>s.startsWith("__Host-arab-session=")));
assert.match((await providerSignIn("google")).headers.get("location") ?? "", /\/en\/home$/);
console.log("PASS cross-provider duplicate blocked, no activation mail, and original Google login still works");
