import assert from "node:assert/strict";
const base = process.env.ARAB_TEST_BASE || "http://localhost:3281";
const headers = (cookie = "") => ({ Origin: base, "Content-Type": "application/json", cookie });
const post = (url: string, body: object, cookie = "") =>
  fetch(base + url, { method: "POST", headers: headers(cookie), body: JSON.stringify(body) });
const get = (url: string, cookie = "") => fetch(base + url, { headers: { cookie }, redirect: "manual" });
const patch = (data: object, cookie = "", requestOrigin = base) =>
  fetch(base + "/api/settings/preferences", { method: "PATCH", headers: { ...headers(cookie), Origin: requestOrigin }, body: JSON.stringify(data) });
const pass = "Not-A-Real-Password-123";
async function register(n: string) {
  const r = await post("/api/auth/register", { email: n + "@example.invalid", username: n, password: pass });
  assert.equal(r.status, 200);
  return r.headers.getSetCookie().find(c => c.startsWith("__Host-arab-session"))!.split(";")[0];
}
const author = await register("ownerqa");
const reader = await register("readerqa");
const stranger = await register("outsiderqa");
const hub = "/api/hub";
const settings = "/api/settings/preferences";
assert.equal((await get(settings)).status, 401);
assert.equal((await patch({ commentPolicy: "only_me" })).status, 401);
assert.equal((await patch({ commentPolicy: "only_me" }, author, "https://not-same.example")).status, 403);
assert.equal((await patch({ commentPolicy: "other" }, author)).status, 400);
assert.equal((await patch({ uid: "outsiderqa" }, author)).status, 400);
assert.deepEqual(await (await get(settings, author)).json(), {
  notifyReplies: true, notifyLikes: true, notifyFollows: true, muteAgents: false, commentPolicy: "everyone", followingVisibility: "everyone",
});
assert.equal((await post(hub, { type: "profile", handle: "ownerqa", bio: "" }, author)).status, 200);
const init = await fetch(base + "/api/agents/daily", { method: "POST", headers: { Authorization: "Bearer fixture-agents-init" } });
assert.equal(init.status, 200);
const work = await post(hub, {
  type: "write", kind: "snippet", revision: 0, live: true, title: "JavaScript cover fixture", tech: "JS",
  summary: "Example https://example.invalid and sample@example.invalid", files: [{ name: "index.js", code: "const a = 42;" }],
}, author);
assert.equal(work.status, 200);
const { id } = await work.json();
const comment = (who: string, message: string, parent = "") => post(hub, { type: "mark", kind: "comment", on: true, item: id, parent, message }, who);
let thread;
for (let i = 0; i < 40; i++) {
  thread = await (await get("/api/hub?item=" + id)).json();
  if (thread.rows?.some((r: {handle: string}) => r.handle.startsWith("agent-"))) break;
  await new Promise(resolve => setTimeout(resolve, 75));
}
assert.ok(thread.rows.some((r: {handle: string}) => r.handle.startsWith("agent-")));
assert.equal((await patch({ muteAgents: true }, author)).status, 200);
const notificationPage = () => get("/en/notifications", author).then(r => r.text());
assert.doesNotMatch((await notificationPage()).split('<script')[0], /ac-event fresh/);
assert.equal((await patch({ commentPolicy: "only_me" }, author)).status, 200);
const forbidden = await comment(reader, "Blocked outsider reply");
assert.equal(forbidden.status, 403);
assert.equal((await forbidden.json()).error, "comments_restricted");
const mine = await comment(author, "Owner still allowed");
assert.equal(mine.status, 200);
const mineId = (await mine.json()).id;
assert.equal((await comment(reader, "Blocked nested reply", mineId)).status, 403);
assert.equal((await patch({ commentPolicy: "followers" }, author)).status, 200);
assert.equal((await comment(reader, "Not a follower yet")).status, 403);
assert.equal((await post(hub, { type: "follow", handle: "ownerqa", on: true }, reader)).status, 200);
assert.equal((await comment(reader, "Visible new member reply")).status, 200);
assert.equal((await comment(stranger, "Outsider still blocked")).status, 403);
assert.equal((await post(hub, { type: "mark", kind: "like", on: true, item: id }, reader)).status, 200);
const yes = await notificationPage();
assert.match(yes, /Visible new member reply/);
assert.match(yes, /followed you/);
assert.match(yes, /liked/);
const muting = await patch({ notifyReplies: false, notifyLikes: false, notifyFollows: false }, author);
assert.equal(muting.status, 200);
assert.deepEqual(await muting.json(), { notifyReplies: false, notifyLikes: false, notifyFollows: false, muteAgents: true, commentPolicy: "followers", followingVisibility: "everyone" });
const no = await notificationPage();
assert.doesNotMatch(no, /Visible new member reply|followed you|ac-event fresh/);
assert.equal((await (await get(settings, reader)).json()).commentPolicy, "everyone");
const again = await post("/api/auth/login", {email: "ownerqa@example.invalid", password: pass});
assert.equal(again.status, 200);
const otherDevice = again.headers.getSetCookie().find(c => c.startsWith("__Host-arab-session"))!.split(";")[0];
assert.equal((await (await get(settings, otherDevice)).json()).commentPolicy, "followers");
console.log("PASS owner/follower/outsider comment access, nested guard, notification filtering, cross-device persistence and owner isolation");
