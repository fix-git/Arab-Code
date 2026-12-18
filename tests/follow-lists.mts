import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

const legacy = new DatabaseSync(":memory:");
legacy.exec("CREATE TABLE users(id TEXT PRIMARY KEY);");
legacy.exec(readFileSync("db/member-settings.sql", "utf8"));
legacy.exec("INSERT INTO users VALUES ('old'); INSERT INTO member_settings(uid,comment_policy) VALUES('old','followers');");
legacy.exec(readFileSync("db/following-visibility.sql", "utf8"));
const migrated = legacy.prepare("SELECT following_visibility,comment_policy FROM member_settings").get();
assert.equal(migrated?.following_visibility, "everyone");
assert.equal(migrated?.comment_policy, "followers");
assert.throws(() => legacy.exec("UPDATE member_settings SET following_visibility='followers'"));
legacy.close();

const port = process.env.ARAB_TEST_FOLLOWS_PORT || "3299";
const base = "http://localhost:" + port;
const log: string[] = [];
const server = spawn(process.execPath, ["--import", "./tests/fixtures.mts", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", port], { stdio: ["ignore", "pipe", "pipe"] });
for (const out of [server.stdout, server.stderr]) out.on("data", chunk => {
  log.push(String(chunk)); if (log.length > 30) log.shift();
});
const hub = "/api/hub";
const prefs = "/api/settings/preferences";
const pass = "Synthetic-Not-A-Real-Password-123";
const send = (path: string, body: object, cookie = "", method = "POST", origin = base) =>
  fetch(base + path, { method, headers: { cookie, Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function check(r: Response, status: number) {
  const data = await r.json();
  assert.equal(r.status, status, JSON.stringify(data));
  return data;
}
async function user(handle: string, displayName: string) {
  const r = await send("/api/auth/register", { email: handle + "@example.invalid", username: handle, password: pass });
  const cookie = r.headers.getSetCookie().find(c => c.startsWith("__Host-arab-session="))?.split(";")[0];
  assert.ok(cookie, r.status + ": " + await r.text());
  await check(await send(hub, { type: "profile", handle, displayName, bio: "Public demo bio" }, cookie), 200);
  return cookie;
}
const follow = (handle: string, cookie: string, on = true) => send(hub, { type: "follow", handle, on }, cookie);
async function list(handle: string, kind = "following", cookie = "", params = {}, status = 200) {
  const r = await fetch(base + hub + "/follows?" + new URLSearchParams({ handle, kind, ...params }), { headers: { cookie, Accept: "application/json" } });
  assert.match(r.headers.get("cache-control") ?? "", /private, no-store/);
  return check(r, status);
}
const handles = (page: { people: {handle: string}[] }) => page.people.map(p => p.handle);
try {
  let ready = false;
  for (let i = 0; i < 80 && server.exitCode === null; i++) {
    if (log.join("").includes("Ready in")) { ready = true; break; }
    await wait(100);
  }
  assert.ok(ready, "Run npm run build first and free port " + port);
  const owner = await user("ownertest", "حدائق البرمجة");
  const a = await user("alpha", "مطوّر الواجهات");
  const b = await user("beta", "Beta Web");
  await check(await follow("alpha", owner), 200);
  await check(await follow("beta", owner), 200);
  await check(await follow("arabcode", owner), 200);
  await check(await follow("ownertest", a), 200);
  await check(await follow("ownertest", b), 200);
  assert.equal((await check(await fetch(base + prefs, { headers: { cookie: owner } }), 200)).followingVisibility, "everyone");
  assert.deepEqual(handles(await list("ownertest")), ["alpha", "arabcode", "beta"]);
  assert.deepEqual(handles(await list("ownertest", "followers")), ["alpha", "beta"]);
  const page = await list("ownertest", "following", a, { limit: "1" });
  assert.deepEqual(handles(page), ["alpha"]);
  assert.equal(typeof page.nextCursor, "string");
  assert.equal(page.people[0].following, false);
  const followed = await list("ownertest", "following", owner);
  assert.ok(followed.people.every(p => p.following === true));
  const publicPage = await list("ownertest");
  assert.ok(publicPage.people.every(p => !("following" in p)));

  assert.deepEqual(Object.keys(page.people[0]).sort(), ["avatar", "following", "handle", "name"]);
  assert.deepEqual(handles(await list("ownertest", "following", "", { limit: "2", cursor: page.nextCursor })), ["arabcode", "beta"]);
  assert.equal((await list("ownertest", "following", "", { limit: "2", cursor: page.nextCursor })).nextCursor, null);
  assert.deepEqual(handles(await list("ownertest", "following", "", { q: "@BETA" })), ["beta"]);
  assert.deepEqual(handles(await list("ownertest", "following", "", { q: "واجهات" })), ["alpha"]);
  assert.deepEqual(handles(await list("ownertest", "following", "", { q: "%" })), []);
  assert.deepEqual(handles(await list("arabcode", "followers")), ["ownertest"]);
  assert.deepEqual(handles(await list("arabcode")), []);
  assert.deepEqual(await list("absent-profile", "following", "", {}, 404), { error: "profile_not_found" });
  await list("ownertest", "following", "", { limit: "100" }, 400);
  await list("ownertest", "following", "", { cursor: "%%%+" }, 400);
  await list("ownertest", "wrongkind", "", {}, 400);
  await check(await send(prefs, { followingVisibility: "followers" }, owner, "PATCH"), 400);
  await check(await send(prefs, { followingVisibility: "only_me" }, owner, "PATCH", "https://other.invalid"), 403);
  await check(await send(prefs, { followingVisibility: "only_me" }, "", "PATCH"), 401);
  await check(await send(prefs, { followingVisibility: "only_me" }, owner, "PATCH"), 200);
  assert.deepEqual(await list("ownertest", "following", a, { cursor: page.nextCursor }, 403), { error: "private_following" });
  assert.deepEqual(await list("ownertest", "following", "", { q: "beta" }, 403), { error: "private_following" });
  assert.deepEqual(await list("ownertest", "following", owner + "!", {}, 403), { error: "private_following" });
  assert.deepEqual(handles(await list("ownertest", "following", owner)), ["alpha", "arabcode", "beta"]);
  assert.deepEqual(handles(await list("ownertest", "followers")), ["alpha", "beta"]);
  assert.deepEqual(handles(await list("alpha", "followers", b)), []);
  assert.deepEqual(handles(await list("alpha", "followers", a)), ["ownertest"]);
  assert.deepEqual(handles(await list("alpha", "followers", owner)), ["ownertest"]);
  assert.deepEqual(handles(await list("arabcode", "followers")), []);
  const html = await fetch(base + "/en/u/ownertest", { headers: { cookie: owner } }).then(r => r.text());
  assert.match(html, /followingCount/);
  await check(await send(prefs, { notifyFollows: false }, owner, "PATCH"), 200);
  assert.deepEqual(await list("ownertest", "following", a, {}, 403), { error: "private_following" });
  await check(await send(prefs, { followingVisibility: "everyone" }, owner, "PATCH"), 200);
  await check(await follow("beta", owner, false), 200);
  assert.deepEqual(handles(await list("ownertest")), ["alpha", "arabcode"]);
  console.log("PASS follow lists: pagination, handle/Arabic name search, public fields, cache policy, guest/member/owner privacy, reverse edges, team and migration");
} catch (error) {
  console.error(log.join(""));
  throw error;
} finally {
  if (server.exitCode === null) { server.kill(); await once(server, "exit"); }
}
