import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import sharp from "sharp";

// Test the one-time D1 upgrade independently of the fixture's fresh schema.
const legacy = new DatabaseSync(":memory:");
legacy.exec(`
  CREATE TABLE creators(uid TEXT PRIMARY KEY);
  INSERT INTO creators VALUES ('one');
  CREATE TABLE profile_images (uid TEXT, slot TEXT, url TEXT UNIQUE, delete_box TEXT NOT NULL, PRIMARY KEY(uid,slot));
  CREATE TABLE profile_removals (box TEXT PRIMARY KEY);
  INSERT INTO profile_images VALUES('one','avatar','https://i.ibb.co/old/photo.webp','old-sealed-link');
`);
legacy.exec(readFileSync("db/supabase-profile-media.sql", "utf8"));
assert.deepEqual(legacy.prepare("PRAGMA table_info(profile_images)").all().map(r => r.name), ["uid","slot","url","delete_box"]);
legacy.exec(`INSERT INTO profile_media_ops VALUES('one','avatar','lock',0,'https://i.ibb.co/old/photo.webp','old-sealed-link','/api/profile/photo/opaque','removing');
  UPDATE profile_media_ops SET state='committed';
`);
assert.equal(legacy.prepare("SELECT url FROM profile_images").get()?.url, "/api/profile/photo/opaque");
assert.equal(legacy.prepare("SELECT count(*) n FROM profile_removals").get()?.n, 0);
assert.equal(legacy.prepare("SELECT count(*) n FROM profile_media_ops").get()?.n, 0);
legacy.close();

// Run against a local signed Worker + in-memory Storage fixture. Never use a live account.
const base = process.env.ARAB_TEST_BASE || "http://localhost:3310";
const image = "/api/profile/image";
const pass = "Synthetic-Profile-Photo-Key-1234";
async function member(name: string) {
  const r = await fetch(base + "/api/auth/register", { method: "POST",
    headers: { Origin: base, "Content-Type": "application/json" },
    body: JSON.stringify({ email: name + "@example.invalid", username: name, password: pass }),
  });
  assert.equal(r.status, 200);
  const cookie = r.headers.getSetCookie().find(x => x.startsWith("__Host-arab-session="))!.split(";")[0];
  const u = await fetch(base + "/api/hub", { method: "POST",
    headers: { Origin: base, "Content-Type": "application/json", cookie },
    body: JSON.stringify({ type: "profile", handle: name, displayName: name, bio: "" }),
  });
  assert.equal(u.status, 200);
  return cookie;
}
async function set(method: "POST" | "DELETE", cookie: string, slot: "avatar" | "cover",
    previous = "", body?: Uint8Array) {
  return fetch(base + image + "?slot=" + slot, { method, headers: {
    Origin: base, cookie, "Content-Type": "image/png", "x-previous-image": previous,
  }, ...(body ? { body: new Uint8Array(body) } : {}) });
}
const owner = await member("photo_owner");
const other = await member("photo_other");
const initial = await sharp({ create: { width: 520, height: 520, channels: 3, background: "#ffffff" } }).png().toBuffer();
const replacement = await sharp({ create: { width: 520, height: 520, channels: 3, background: "#010101" } }).png().toBuffer();
const endpoint = /^\/api\/profile\/photo\/[A-Za-z0-9_-]{32}$/;
assert.equal((await set("POST", "", "avatar", "", initial)).status, 401);
assert.equal((await set("POST", owner, "avatar", "", new Uint8Array([1,2,3]))).status, 415);
const old = await set("POST", owner, "avatar", "", initial);
assert.equal(old.status, 200, await old.clone().text());
const { url } = await old.json();
assert.match(url, endpoint);
const publicPhoto = await fetch(base + url);
assert.equal(publicPhoto.status, 200, await publicPhoto.clone().text());
assert.equal(publicPhoto.headers.get("content-type"), "image/webp");
assert.match(publicPhoto.headers.get("cache-control") ?? "", /no-store/);
assert.equal((await sharp(Buffer.from(await publicPhoto.arrayBuffer())).metadata()).width, 512);
assert.equal((await set("POST", other, "avatar", url, replacement)).status, 409);
assert.equal((await set("POST", owner, "avatar", "", replacement)).status, 409);
assert.equal((await fetch(base + url)).status, 200);
const requests = await Promise.all([
  set("POST", owner, "avatar", url, replacement),
  set("POST", owner, "avatar", url, replacement),
]);
assert.deepEqual(requests.map(r => r.status).sort(), [200,409]);
const changed = (await requests.find(r => r.ok)!.json()).url;
assert.match(changed, endpoint);
assert.notEqual(changed, url);
assert.equal((await fetch(base + url)).status, 404);
assert.equal((await set("DELETE", owner, "avatar", url)).status, 409);
assert.equal((await fetch(base + changed)).status, 200);
assert.equal((await set("DELETE", owner, "avatar", changed)).status, 200);
assert.equal((await fetch(base + changed)).status, 404);
assert.equal((await fetch(base + "/api/profile/photo/" + randomBytes(24).toString("base64url"))).status, 404);

// The fixture refuses the third Storage deletion. No write acknowledges a
// replacement, no second request bypasses, and the old profile remains valid.
const another = await set("POST", owner, "avatar", "", initial);
assert.equal(another.status, 200);
const keep = (await another.json()).url;
assert.equal((await set("POST", owner, "avatar", keep, replacement)).status, 503);
assert.equal((await set("DELETE", owner, "avatar", keep)).status, 409);
assert.equal((await fetch(base + keep)).status, 200);
console.log("PASS Supabase image storage and verification, one winner, authenticated deletion, stale/cross-owner checks, failure preserved old image, D1 ref-only migration");
