import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { publicExplorePage } from "../db/explore.ts";
import { kinds } from "../lib/hub.ts";
const db=new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql","utf8"));
db.exec("INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES('fixture','google','fixture','fixture',1); INSERT INTO creators(uid,handle,display_name) VALUES('fixture','fixture','مطور تجريبي');");
const token="a".repeat(43);
db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,'fixture',unixepoch()+600)").run(token);
const insert=db.prepare("INSERT INTO works(id,uid,kind,title,tech,source,live,updated) VALUES(?,'fixture',?,?,'CSS','private fixture source',?,?)");
for(let n=0;n<130;n++)insert.run("launch-"+n,kinds[n%kinds.length],`Launch fixture ${n}${n===0?" مرجعقديم":""}`,1,n+100);
insert.run("launch-draft","web","Launch fixture draft",0,500);
insert.run("launch-hidden","web","Launch fixture moderated",1,500);
db.exec("INSERT INTO work_reviews(item,state) VALUES('launch-hidden','hidden'); INSERT INTO interactions(id,uid,target,kind,stamp) VALUES('popular-fixture','fixture','launch-0','like',200);");
const sql=(query:string,...args:(null|number|string)[])=>({
 async first(){return db.prepare(query).get(...args)??null},
 async run(){return{results:db.prepare(query).all(...args)}},
});
const args={op:"publicExplorePage" as const,hash:token,q:"Launch fixture",kind:"all" as const,sort:"new" as const,after:""};
const call=(query:typeof args|Parameters<typeof publicExplorePage>[1])=>publicExplorePage(sql,query,"'none'","'none'");
const all=new Set<string>();
let after="";
for(let i=0;i<12;i++){
 const page=await call({...args,after});assert.ok(page);
 assert.ok(page.items.length<=12);
 for(const item of page.items){
  assert.ok(!all.has(item.id)); all.add(item.id);
  assert.equal("source" in item,false);
 }
 after=page.next??"";
 if(!after)break;
}
assert.equal(after,"");assert.equal(all.size,130);
assert.equal(all.has("launch-draft"),false);assert.equal(all.has("launch-hidden"),false);
const ar=await call({...args,q:"مرجعقديم"});assert.equal(ar?.items[0]?.id,"launch-0");
const top=await call({...args,sort:"top"});assert.equal(top?.items[0]?.id,"launch-0");
assert.equal(await call({...args,hash:"b".repeat(43)}),null);
db.close();
console.log("PASS full 130-work Explore pagination, older search and ranking, authorized access and public-only projection");
