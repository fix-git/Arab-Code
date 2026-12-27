import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import "./fixtures.mts";
registerHooks({
  resolve(id, ctx, next) {
    if (id === "server-only")
      return { shortCircuit: true, url: "data:text/javascript,export {}" };
    return next(id, ctx);
  },
});
const { store } = await import("../lib/auth/store.ts");
import type { Command } from "../db/worker.ts";
type A = Extract<Command, { op: "hub" }>["action"];
for (const id of ["alex", "kira"])
  await store({
    op: "create",
    provider: "google",
    subject: id,
    emailKey: randomBytes(32).toString("base64url"),
    profile: "fixture",
    verified: 1,
    password: null,
    username: null,
    id,
  });
const send = (uid: string, action: A) =>
  store<any>({ op: "hub", uid, action, alias: uid });
const list = (uid: string, item = "") =>
  send(uid, { type: "list", item, person: "" });
assert.equal((await list("alex")).works.length, 6);
const item = randomUUID(),
  write = {
    type: "write",
    kind: "project",
    title: "alpha",
    summary: "demo",
    tech: "HTML",
    item,
    source: "internal",
    price: 0,
    live: 0,
    revision: 0,
  } as const;
const first = await send("alex", write);
assert.equal((await list("alex", item)).source, "internal");
assert.equal((await list("kira", item)).source, undefined);
assert.equal((await list("kira", item)).works.length, 6);
assert.equal(await send("kira", { ...write, revision: first.updated }), null);
assert.equal(await send("kira", { type: "delete", item }), null);
const second = await send("alex", {
  ...write,
  live: 1,
  price: 50,
  kind: "product",
  revision: first.updated,
});
assert.equal((await list("kira", item)).source, undefined);
assert.equal((await list("kira")).works.length, 7);
await send("alex", { ...write, live: 1, revision: second.updated });
assert.equal((await list("kira", item)).source, "internal");
const item2 = randomUUID();
await send("alex", { ...write, item: item2, title: "beta", live: 1, revision: 0 });
assert.equal((await list("kira")).works[0].id, item2);
assert.equal(await send("kira", { type: "pin", item, on: true }), null);
const pinned = await send("alex", { type: "pin", item, on: true });
assert.equal(pinned.id, item);
assert.ok(pinned.pinned > 0);
assert.equal((await list("kira")).works[0].id, item);
assert.ok((await list("kira")).works[0].pinned > 0);
await send("alex", { type: "pin", item, on: false });
assert.equal((await list("kira")).works[0].id, item2);
// Restore the pinned-first state the assertions below expect, and remove
// the extra work so later counts see the original fixture state.
await send("alex", { type: "pin", item, on: true });
assert.equal((await list("kira")).works[0].id, item);
await send("alex", { type: "delete", item: item2 });
console.log("PASS author pinning orders pinned works first and rejects non-owners");
for (const kind of ["like", "save", "comment"] as const)
  await send("kira", {
    type: "mark",
    kind,
    item,
    key: randomUUID(),
    message: kind === "comment" ? "hello" : "",
    on: true,
  });
await send("kira", { type: "follow", on: true, handle: "alex" });
const a = await list("alex", item),
  b = await list("kira", item);
assert.equal(a.events.length, 3);
assert.equal(b.events.length, 0);
assert.equal(a.comments[0].message, "hello");
assert.equal(a.works[0].saved, 0);
assert.equal(b.works[0].saved, 1);
assert.equal(a.people[0].followers, 1);
assert.equal(
  await send("alex", { type: "profile", handle: "kira", bio: "" }),
  null,
);
const hash = randomUUID();
const view = () => store<any>({ op: "view", hash, item, person: "" });
assert.equal(await view(), null);
await store({ op: "issue", hash, id: "kira", previous: "" });
assert.equal((await view()).data.works[0].saved, 1);
await store({ op: "revoke", hash });
assert.equal(await view(), null);
const bucket = randomUUID();
const mark = () =>
  store<any>({
    op: "limitedMark",
    uid: "kira",
    bucket,
    action: {
      type: "mark",
      item,
      key: randomUUID(),
      on: true,
      kind: "comment",
      message: "test",
    },
  });
assert.ok((await mark()).id);
for (let i = 1; i < 45; i++) await store({ op: "limit", bucket, seconds: 900 });
assert.equal((await mark()).limited, true);
await send("alex", { type: "delete", item });
assert.equal((await list("kira", item)).comments.length, 0);
assert.equal((await list("", item)).works.length, 6);
console.log(
  "PASS signed worker / drafts, product privacy, editing, bookmarks, comments, follows and notifications",
);

await send("alex", {
  type: "profile",
  handle: "alex",
  bio: "**Developer**",
  displayName: "Alex Dev",
});
const media = {
  op: "media",
  uid: "alex",
  slot: "avatar",
  url: "url1",
  box: "encrypted1",
  previous: "",
} as const;
assert.ok(await store(media));
assert.equal(
  await store({ ...media, previous: "stale", url: "invalid" }),
  null,
);
assert.equal(
  await store({ ...media, uid: "kira", previous: "url1", url: "" }),
  null,
);
assert.ok(
  await store({
    ...media,
    slot: "cover",
    url: "cover",
    box: "encrypted-cover",
  }),
);
const guest = await list("");
assert.ok(guest.people.some((p: any) => p.handle === "kira")); // no works
const alex = guest.people.find((p: any) => p.handle === "alex");
assert.equal(alex.avatar, "url1");
assert.equal(alex.cover, "cover");
assert.equal(alex.bio, "**Developer**");
assert.equal(alex.displayName, "Alex Dev");
assert.equal(JSON.stringify(guest).includes("encrypted"), false);
assert.deepEqual(await store({ op: "directory", term: "dev" }), [
  { handle: "alex", displayName: "Alex Dev", avatar: "url1", verification: "none" },
]);
assert.ok(
  await store({ ...media, previous: "url1", box: "encrypted2", url: "url2" }),
);
assert.deepEqual(await store({ op: "cleanup" }), [{ box: "encrypted1" }]);
assert.deepEqual(await store({ op: "cleanup" }), []);
await store({ op: "cleanup", box: "encrypted1" });
await store({ ...media, previous: "url2", box: "", url: "" });
assert.deepEqual(await store({ op: "cleanup" }), [{ box: "encrypted2" }]);
assert.equal((await list("alex")).me.cover, "cover");
assert.equal((await list("alex")).me.avatar, null);
console.log(
  "PASS public profiles / privacy, name search, separate photo slots, stale writes and cleanup leases",
);

const teamFollow = { type: "follow", handle: "arabcode", on: true } as const;
await send("alex", teamFollow);
await send("alex", teamFollow);
assert.equal((await list("alex")).team.following, 1);
assert.equal((await list("kira")).team.following, 0);
assert.equal((await list("")).team.followers, 1);
await send("kira", teamFollow);
await send("alex", { ...teamFollow, on: false });
assert.equal((await list("alex")).team.following, 0);
assert.equal((await list("kira")).team.following, 1);
assert.equal((await list("")).team.followers, 1);
console.log("PASS independent, persistent and idempotent team follows");
