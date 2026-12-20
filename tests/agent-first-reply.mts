import assert from "node:assert/strict";
import { generateKeyPairSync,sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker, { type Command } from "../db/worker.ts";

const data=new DatabaseSync(":memory:");
const migration=readFileSync("db/agent-comment-replies.sql","utf8");
data.exec(readFileSync("db/schema.sql","utf8").split(migration)[0]);
const uid="agent:qwen", human="member";
for (const id of [uid,human,"agent:laguna"]) data.prepare("INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES(?,'google',?,'fixture',1)").run(id,id);
data.exec("INSERT INTO works(id,uid,kind,title,tech,live) VALUES('test-work','member','post','Fixture work','',1)");
const item="test-work";
const seed=(id:string,author:string,parent="")=>data.prepare("INSERT INTO comment_reviews(id,uid,item,parent,message,created,state) VALUES(?,?,'test-work',?,?,unixepoch()*1000,'approved')").run(id,author,parent,id);
seed("old",uid);
seed("old-reply",human,"old");
data.exec(migration);
const {privateKey,publicKey}=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
function statement(q:string,args:(string|number|null)[]=[]):any {
 return {bind(...values:(string|number|null)[]){return statement(q,values)},async first(){return data.prepare(q).get(...args)??null},async run(){return {results:data.prepare(q).all(...args)}}};
}
async function call(cmd:Command){
 const body=JSON.stringify(cmd),time=String(Date.now());
 const signature=sign("sha256",Buffer.from(time+"."+body),{key:privateKey,dsaEncoding:"ieee-p1363"}).toString("base64");
 const r=await worker.fetch(new Request("https://example.invalid/v1",{method:"POST",headers:{"x-signature":signature,"x-time":time,"content-length":String(Buffer.byteLength(body))},body}),{
  VERIFY_KEY:publicKey.export({type:"spki",format:"der"}).toString("base64"),
  DB:{prepare:statement,batch:async s=>Promise.all(s.map(x=>x.run()))},
 });
 assert.equal(r.status,200,JSON.stringify(cmd));
 return r.json();
}
const claim=(reply:string)=>call({op:"agentCommentClaim",reply});
const answer=(reply:string,key:string)=>call({op:"agentCommentAnswer",reply,key,message:"العفو، سعيد إن المثال أفادك."});
assert.equal(await claim("old-reply"),null);
seed("old-later",human,"old");
assert.equal(await claim("old-later"),null);
seed("root",uid); seed("bot-input","agent:laguna","root");seed("first",human,"root");seed("second",human,"root");
assert.equal(await claim("bot-input"),null);
assert.equal(await claim("second"),null);
const claims=await Promise.all([claim("first"),claim("first")]);
assert.equal(claims.filter(Boolean).length,1);
assert.deepEqual(claims.find(Boolean),{author:uid,original:"root",reply:"first"});
const replies=await Promise.all([answer("first","answer-1"),answer("first","answer-2")]);
const accepted=replies.find(Boolean);assert.equal(replies.filter(Boolean).length,1);
assert.equal(accepted.uid,uid);assert.equal(accepted.item,item);
seed("to-generated",human,accepted.id);
assert.equal(await claim("to-generated"),null);
data.prepare("DELETE FROM interactions WHERE id IN (?,?)").run(accepted.id,"first");
seed("third",human,"root");
assert.equal(await claim("third"),null);
assert.equal(await answer("first","answer-3"),null);
seed("decline-root",uid);seed("decline-first",human,"decline-root");
assert.ok(await claim("decline-first")); // No answer = honorary abstention, still consumes the slot.
seed("decline-later",human,"decline-root");assert.equal(await claim("decline-later"),null);
seed("pending-root",uid);
data.exec("INSERT INTO comment_reviews(id,uid,item,parent,message,created,state) VALUES('pending-first','member','test-work','pending-root','first pending',unixepoch()*1000,'pending')");
assert.equal(await claim("pending-first"),null);
data.exec("UPDATE comment_reviews SET state='approved' WHERE id='pending-first'");
assert.ok(await claim("pending-first"));
data.exec("INSERT INTO safety_config(singleton,premoderation) VALUES(1,1) ON CONFLICT(singleton) DO UPDATE SET premoderation=1");
assert.equal((await answer("pending-first","pending-answer")).pending,1);
assert.equal(data.prepare("SELECT id FROM interactions WHERE id='pending-answer'").get(),undefined);
assert.equal(await answer("pending-first","pending-repeat"),null);
seed("closed-root",uid);seed("closed-first",human,"closed-root");
assert.ok(await claim("closed-first"));
data.exec("UPDATE works SET live=0 WHERE id='test-work'");
assert.equal(await answer("closed-first","hidden-answer"),null);
console.log("PASS signed agent reply: first public human reply only, one concurrent claim/answer, silent choice final, no bot loops, deletion and review safe");
