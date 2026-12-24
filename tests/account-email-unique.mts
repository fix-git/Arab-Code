import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createAccount, accountEmailRegistry } from "../db/account-email-unique.ts";

const db = new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql","utf8"));
const sql = (q:string,...args:(string|number|null)[]) => ({
  async first() { return db.prepare(q).get(...args) ?? null; },
  async run() { return {results:db.prepare(q).all(...args)}; },
});
const first = "a".repeat(43), second = "b".repeat(43), third = "c".repeat(43), fourth = "d".repeat(43), fifth = "e".repeat(43);
const request = (provider:"email"|"google"|"github"|"vercel",key:string,id:string) => ({
  provider,id,subject:provider==="email"?key:provider+":"+id,
  username:provider==="email"?id:null,profile:"opaque",
  password:provider==="email"?"test-fixture":null,verified:1,emailKey:key,
});

// A historic OAuth row with no indexed mailbox must never claim a mailbox
// already owned by a password account. Backfill skips the collision and
// registration remains fail-closed until the legacy ambiguity is resolved.
db.prepare("INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES('legacy-g','google','google:legacy-g','old-box',1)").run();
db.prepare("INSERT INTO users(id,provider,subject_key,username_key,profile_box,password_hash,email_verified) VALUES('legacy-e','email',?,'legacy-e','old-email-box','test',1)").run(first);
assert.deepEqual(await createAccount(sql,request("github",second,"pending")),{reason:"index_pending"});
assert.ok(await accountEmailRegistry(sql,{op:"accountEmailBackfillSet",rows:[{id:"legacy-g",profile:"changed-box",key:first}]}));
assert.equal(db.prepare("SELECT account_email_key FROM users WHERE id='legacy-g'").get()?.account_email_key,null);
assert.ok(await accountEmailRegistry(sql,{op:"accountEmailBackfillSet",rows:[{id:"legacy-g",profile:"old-box",key:first}]}));
assert.equal(db.prepare("SELECT account_email_key FROM users WHERE id='legacy-g'").get()?.account_email_key,null);
assert.deepEqual(await createAccount(sql,request("google",first,"legacy-g")),{reason:"email_taken"});
assert.deepEqual(await createAccount(sql,request("github",second,"still-pending")),{reason:"index_pending"});
db.prepare("DELETE FROM users WHERE id='legacy-g'").run();

// With the ambiguity removed, the global index rejects every cross-provider
// duplicate and allows exactly one winner when registrations race.
db.prepare("INSERT INTO users(id,provider,subject_key,profile_box,email_verified,account_email_key) VALUES('legacy-existing','google','google:legacy-existing','old-box',1,?)").run(fifth);
assert.equal((await createAccount(sql,request("github",first,"blocked-github")) as {reason:string}).reason,"email_taken");
assert.equal((await createAccount(sql,request("email",first,"blocked-email")) as {reason:string}).reason,"email_taken");
assert.equal((await createAccount(sql,request("github",second,"new-github")) as {id:string}).id,"new-github");
assert.equal((await createAccount(sql,request("google",second,"blocked-google")) as {reason:string}).reason,"email_taken");
assert.equal((await createAccount(sql,request("email",second,"blocked-email-2")) as {reason:string}).reason,"email_taken");
const results=await Promise.all([createAccount(sql,request("google",third,"race-g")),createAccount(sql,request("email",third,"race-e"))]);
assert.equal(results.filter(x=>x && "id" in (x as object)).length,1);
assert.equal(results.filter(x=>x && "reason" in (x as object)).length,1);
assert.equal(await createAccount(sql,{...request("email",second,"legacy-caller"),emailKey:undefined}),null);
assert.equal((await createAccount(sql,{...request("google",fifth,"legacy-existing"),emailKey:undefined}) as {id:string}).id,"legacy-existing");
assert.equal((await createAccount(sql,request("vercel",second,"blocked-vercel")) as {reason:string}).reason,"email_taken");
assert.equal((await createAccount(sql,request("vercel",fourth,"new-vercel")) as {id:string}).id,"new-vercel");
assert.equal((await createAccount(sql,{...request("vercel",fourth,"new-vercel"),profile:"updated-box"}) as {id:string}).id,"new-vercel");
assert.equal(db.prepare("SELECT profile_box FROM users WHERE id='new-vercel'").get()?.profile_box,"updated-box");
assert.equal((await createAccount(sql,request("vercel",first,"new-vercel")) as {reason:string}).reason,"email_taken");
assert.equal(db.prepare("SELECT account_email_key FROM users WHERE id='new-vercel'").get()?.account_email_key,fourth);
assert.equal((await createAccount(sql,request("github",fourth,"blocked-github-2")) as {reason:string}).reason,"email_taken");
db.close();
console.log("PASS legacy backfill collision safety, global cross-provider uniqueness, concurrent signup and established sign-in");
