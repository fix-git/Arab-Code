import assert from "node:assert/strict";
// Start the fixture server with ARAB_ADMIN_OWNER_EMAIL=qa@example.invalid.
const base = process.env.ARAB_TEST_BASE || "http://localhost:3305";
const endpoint = "/api/admin/users";
const opts = (cookie = "") => ({ Origin: base, cookie, "Content-Type": "application/json" });
const send = (url: string, body: object, cookie = "", method = "POST", headers = opts(cookie)) =>
  fetch(base + url, { method, headers, body: JSON.stringify(body) });
const get = (url: string, cookie = "") => fetch(base + url, { headers: opts(cookie), redirect: "manual" });
const cookie = (r: Response, name = "session") => r.headers.getSetCookie().find(c => c.startsWith("__Host-arab-" + name + "="))?.split(";")[0];
async function oauth(provider: string) {
  const r = await send("/api/auth/start/" + provider, { lang: "en" });
  assert.equal(r.status, 200);
  const { searchParams: p } = new URL((await r.json()).url);
  const code = p.get("code_challenge") + "." + (p.get("nonce") || "");
  const cb = await get("/api/auth/callback/" + provider + "?code=" + code + "&state=" + p.get("state"), cookie(r, "oauth"));
  assert.equal(cb.status, 303);
  const value = cookie(cb);
  assert.ok(value, cb.headers.get("location") || "");
  return value;
}
const patch = (data: object, who = "", headers = opts(who)) => send(endpoint, data, who, "PATCH", headers);
const owner = await oauth("google");
const moderator = await oauth("github");
const memberResponse = await send("/api/auth/register", { email: "qa@example.invalid", username: "same_email_unverified", password: "Fixture-Password-Long-2025!" });
assert.equal(memberResponse.status, 200);
const sameUnverifiedMail = cookie(memberResponse)!;
for (const [who, handle, displayName] of [[owner, "ownerflow", "Owner flow"], [moderator, "staffflow", "Staff flow"], [sameUnverifiedMail, "memberflow", "عضو تجريبي"]]) {
  assert.equal((await send("/api/hub", { type: "profile", handle, displayName, bio: "" }, who)).status, 200);
}
for (const who of ["", moderator, sameUnverifiedMail]) {
  assert.equal((await get(endpoint + "?q=ownerflow", who)).status, 403);
  assert.equal((await patch({ handle: "memberflow", verification: "pro" }, who)).status, 403);
}
const own = await get(endpoint + "?q=ownerflow", owner);
assert.match(own.headers.get("cache-control") || "", /private, no-store/);
assert.deepEqual(await own.json(), { role: "owner", people: [{ handle: "ownerflow", displayName: "Owner flow", avatar: null, verification: "none", role: "owner" }] });
assert.deepEqual(await (await get(endpoint + "?q=qa%40example.invalid", owner)).json(), { role: "owner", people: [] });
const unverified = await patch({ handle: "memberflow", role: "moderator" }, owner);
assert.equal(unverified.status, 409);
assert.deepEqual(await unverified.json(), {error:"target_email_unverified"});
assert.equal((await patch({ handle: "staffflow", role: "moderator" }, owner, { ...opts(owner), Origin: "https://wrong.invalid" })).status, 403);
assert.equal((await patch({ handle: "staffflow", role: "moderator" }, owner)).status, 200);
assert.equal((await patch({ handle: "memberflow", role: "moderator" }, moderator)).status, 403);
assert.equal((await patch({ handle: "staffflow", verification: "pro" }, moderator)).status, 200);
assert.equal((await patch({ handle: "ownerflow", verification: "pro" }, moderator)).status, 403);
assert.equal((await patch({ handle: "ownerflow", role: "member" }, owner)).status, 403);
assert.equal((await patch({ handle: "ownerflow", verification: "standard" }, owner)).status, 200);
assert.equal((await patch({ handle: "memberflow", verification: "pro" }, moderator)).status, 200);
const search = await get("/api/profile/search?q=memberflow", owner);
const [member] = await search.json();
assert.deepEqual(member, { handle: "memberflow", displayName: "عضو تجريبي", avatar: null, verification: "pro" });
const profile = await get("/en/u/memberflow");
assert.match(await profile.text(), /"verification"[^a-z]+pro|verification\\?"[^a-z]+pro/);
for (const query of ["arabcode", "Arab code", "عرب كود", "@arabcode"]) {
  const officialRes = await get(endpoint + "?q=" + encodeURIComponent(query), moderator);
  assert.equal(officialRes.status, 200);
  assert.deepEqual((await officialRes.json()).people[0], {
    handle: "arabcode", displayName: "Arab code", avatar: null, verification: "none", role: "official",
  });
}
assert.equal((await patch({ handle: "arabcode", verification: "pro" })).status, 403);
assert.equal((await patch({ handle: "arabcode", verification: "pro" }, moderator)).status, 200);
assert.equal((await patch({ handle: "arabcode", role: "moderator" }, owner)).status, 403);
assert.equal((await patch({ handle: "arabcode", verification: "pro" }, owner)).status, 200);
const officialPage = await get("/en/u/arabcode");
assert.equal(officialPage.status, 200);
assert.match((await officialPage.text()).replaceAll('\\"', '"'), /"handle":"arabcode","displayName":"Arab code","verification":"pro"/);
assert.equal((await send("/api/hub", { type: "follow", handle: "arabcode", on: true }, owner)).status, 200);
const teamConnection = await (await get("/api/hub/follows?handle=ownerflow&kind=following", owner)).json();
assert.equal(teamConnection.people.find((row: {handle: string}) => row.handle === "arabcode")?.verification, "pro");
for (const verification of ["standard", "none"]) {
  assert.equal((await patch({ handle: "arabcode", verification }, owner)).status, 200);
  assert.equal((await (await get(endpoint + "?q=arabcode", owner)).json()).people[0].verification, verification);
}
const moderation="/api/admin/moderation";
for (const path of ["/api/admin/mail","/api/admin/support?access=1","/api/admin/database","/api/admin/health"]) {
  assert.equal((await get(path,moderator)).status,200,path);
  assert.equal((await get(path,sameUnverifiedMail)).status,403,path);
}
assert.equal((await send(moderation,{type:"premoderation",enabled:true},moderator,"PATCH")).status,200);
assert.equal((await send(moderation,{type:"premoderation",enabled:false},moderator,"PATCH")).status,200);
assert.equal((await send(moderation,{type:"work",id:"dunes",action:"hide"},moderator,"PATCH")).status,200);
assert.equal((await get("/en/work/dunes")).status,404);
assert.equal((await send(moderation,{type:"work",id:"dunes",action:"restore"},moderator,"PATCH")).status,200);
assert.equal((await send(moderation,{type:"ban",handle:"ownerflow",until:0},moderator,"PATCH")).status,403);
assert.equal((await patch({handle:"staffflow",role:"member"},moderator)).status,403);
assert.equal((await patch({ handle: "staffflow", role: "member" }, owner)).status, 200);
assert.equal((await get(endpoint, moderator)).status, 403);
const fresh = await oauth("google");
assert.equal((await get(endpoint, owner)).status, 403);
assert.equal((await get(endpoint, fresh)).status, 200);
console.log("PASS private admin, exact-email provider isolation, fresh Google binding, moderator permissions public badge and official profile management and staff parity");
