import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {guardianRetry,readGuardianCoverage} from "../db/guardian-retry.ts";
const db=new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql","utf8"));
const sql=(q:string,...params:(string|number|null)[])=>({
 async first(){return db.prepare(q).get(...params)??null;},
 async run(){return {results:db.prepare(q).all(...params)};},
});
db.exec(`INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES('fixture','github','key','unused',1);
 INSERT INTO works(id,uid,kind,title,tech,source,price,live,updated)
 VALUES('retry-paid','fixture','product','Public title','Web','DO NOT READ PAID CODE',49,1,42),
 ('retry-draft','fixture','snippet','Private title','JS','DO NOT READ DRAFT',0,0,42);
 INSERT INTO interactions(id,uid,target,kind,message,stamp) VALUES('reply','fixture','retry-paid','comment','public reply',100);
 INSERT INTO comment_reviews VALUES('held','fixture','retry-paid','','DO NOT READ HELD',100,'pending');`);
const paid={kind:"work" as const,item:"retry-paid",comment:"",updated:42};
const reply={kind:"comment" as const,item:"retry-paid",comment:"reply",updated:0};
const put=(target:typeof paid|typeof reply)=>guardianRetry(sql,{op:"guardianRetryPut",target,delay:30});
assert.ok(await put(paid));assert.equal(await put(paid),null);
assert.equal(await put({...paid,item:"retry-draft"}),null);
assert.equal(await put({...reply,comment:"held"}),null);
assert.ok(await put(reply));
const claim=()=>guardianRetry(sql,{op:"guardianRetryClaim",lease:"local-test"});
assert.equal(await claim(),null);
db.exec("UPDATE guardian_retry SET due=unixepoch()-1 WHERE kind='work'");
const work=await claim() as {text:string};
assert.match(work.text,/Public title/);assert.doesNotMatch(work.text,/PAID CODE/);
assert.deepEqual(await guardianRetry(sql,{op:"guardianRetryFinish",lease:"local-test",delay:180}),{retry:true});
assert.equal(await claim(),null);
db.exec("UPDATE works SET updated=43 WHERE id='retry-paid';UPDATE guardian_retry SET due=unixepoch()-1 WHERE kind='work'");
assert.equal((await claim() as {text?:string}).text,undefined);
await guardianRetry(sql,{op:"guardianRetryFinish",lease:"local-test"});
db.exec("UPDATE guardian_retry SET due=unixepoch()-1 WHERE kind='comment'");
assert.match((await claim() as {text:string}).text,/public reply/);
await guardianRetry(sql,{op:"guardianRetryFinish",lease:"local-test"});
await guardianRetry(sql,{op:"guardianCoverage",kind:"chat",metric:"missed"});
await guardianRetry(sql,{op:"guardianCoverage",kind:"chat",metric:"limited"});
const counts=await readGuardianCoverage(sql,"WITH actor AS(SELECT 1)",[],Math.floor(Date.now()/3600000));
assert.deepEqual(counts.rows.map(row=>({...row as object})),[{kind:"chat",checked:0,retrying:0,missed:1,limited:1}]);
assert.equal(counts.backlog,0);
console.log("PASS Guardian retry lease, bounded public references, paid/draft/pending privacy, revision invalidation and aggregate chat counters");
