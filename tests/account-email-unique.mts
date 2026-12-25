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
const first = "a".repeat(43), second = "b".repeat(43), third = "c".repeat(43), fourth = "d".repeat(43);
const request = (provider:"email"|"google"|"github"|"discord"|"vanitasx"|"vercel",key:string,id:string) => ({
  provider,id,subject:provider==="email"?key:provider+":"+id,
  username:provider==="email"?id:null,profile:"opaque",
  password:provider==="email"?"test-fixture":null,verified:1,emailKey:key,
});
// Historic Google + email duplicates remain separate. An unindexed historic
// OAuth record prevents new creation even if the submitted mailbox looks fresh.
db.prepare("INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES('legacy-g','google','google:legacy-g','old-box',1)").run();
db.prepare("INSERT INTO users(id,provider,subject_key,username_key,profile_box,password_hash,email_verified) VALUES('legacy-e','email',?,'legacy-e','old-email-box','test',1)").run(first);
assert.deepEqual(await createAccount(sql,request("github",second,"pending")),{reason:"index_pending"});
assert.ok(await accountEmailRegistry(sql,{op:"accountEmailBackfillSet",rows:[{id:"legacy-g",profile:"changed-box",key:first}]}));
assert.equal(db.prepare("SELECT account_email_key FROM users WHERE id='legacy-g'").get()?.account_email_key,null);
assert.ok(await accountEmailRegistry(sql,{op:"accountEmailBackfillSet",rows:[{id:"legacy-g",profile:"old-box",key:first}]}));
assert.equal((await createAccount(sql,request("google",first,"legacy-g")) as {id:string}).id,"legacy-g");
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM users").get()?.n,2);
assert.deepEqual(await createAccount(sql,request("github",first,"blocked-github")),{reason:"email_taken"});
assert.deepEqual(await createAccount(sql,request("email",first,"blocked-email")),{reason:"email_taken"});
assert.equal((await createAccount(sql,request("github",second,"new-github")) as {id:string}).id,"new-github");
assert.deepEqual(await createAccount(sql,request("google",second,"blocked-google")),{reason:"email_taken"});
assert.deepEqual(await createAccount(sql,request("email",second,"blocked-email-2")),{reason:"email_taken"});
const results=await Promise.all([createAccount(sql,request("google",third,"race-g")),createAccount(sql,request("email",third,"race-e"))]);
assert.equal(results.filter(x=>x && "id" in (x as object)).length,1);
assert.equal(results.filter(x=>x && "reason" in (x as object)).length,1);
assert.equal(await createAccount(sql,{...request("email",second,"legacy-caller"),emailKey:undefined}),null);
assert.equal((await createAccount(sql,{...request("google",first,"legacy-g"),emailKey:undefined}) as {id:string}).id,"legacy-g");
assert.deepEqual(await createAccount(sql,request("vercel",second,"blocked-vercel")),{reason:"email_taken"});
assert.equal((await createAccount(sql,request("vercel",fourth,"new-vercel")) as {id:string}).id,"new-vercel");
const vercelRow=db.prepare("SELECT provider,provider_hint FROM users WHERE id='new-vercel'").get();
assert.equal(vercelRow?.provider,"github");
assert.equal(vercelRow?.provider_hint,"vercel");
assert.equal((await createAccount(sql,{...request("vercel",fourth,"new-vercel"),profile:"updated-box"}) as {id:string}).id,"new-vercel");
assert.equal(db.prepare("SELECT profile_box FROM users WHERE id='new-vercel'").get()?.profile_box,"updated-box");
assert.deepEqual(await createAccount(sql,request("github",fourth,"blocked-github-2")),{reason:"email_taken"});
for (const provider of ["discord","vanitasx"] as const) {
  const id="new-"+provider;
  assert.equal((await createAccount(sql,request(provider,provider==="discord"? "e".repeat(43):"f".repeat(43),id)) as {id:string}).id,id);
  const row=db.prepare("SELECT provider,provider_hint FROM users WHERE id=?").get(id);
  assert.equal(row?.provider,"github");
  assert.equal(row?.provider_hint,provider);
}
db.close();
console.log("PASS legacy backfill, cross-provider collisions, atomic same-email creation, established sign-ins");
