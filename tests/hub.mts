import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
