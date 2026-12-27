import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {execute} from '../db/engagement.mjs';
const d=new DatabaseSync(':memory:');
d.exec(readFileSync('db/schema.sql','utf8'));d.exec(readFileSync('db/engagement.sql','utf8'));
d.exec("INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES('a','google','abc','test',1),('b','google','def','test',1);INSERT INTO creators(uid,handle) VALUES('a','ali'),('b','bas'); UPDATE safety_config SET premoderation=0;INSERT INTO works(id,kind,title,tech,live,uid) VALUES('p','post','title','',1,'a'),('draft','post','secret','',0,'b');")
const db={prepare:q=>({bind:(...params)=>({all:()=>({results:d.prepare(q).all(...params)})})}),batch:stmts=>stmts.map(x=>x.all())};
const call=(op,on,uid='b',profile='')=>execute(db,{op,on,uid,profile,ids:op==='repost'?['p']:['p','draft']})
assert.equal((await call('view')).length,1)
assert.equal((await call('view'))[0].views,1)
assert.equal((await call('view',false,'a'))[0].views,2)
await call('repost',true)
assert.equal((await call('repost',true))[0].reposts,1)
assert.equal((await call('list',false,'a','bas'))[0].via,'bas')
assert.equal((await call('list',false,'a','ali')).length,0)
assert.equal((await call('repost',false))[0].reposts,0)
d.exec("INSERT INTO account_bans(uid,until_ms) VALUES('b',0)")
assert.equal((await call('repost',true))[0].reposts,0)
d.exec("DELETE FROM works WHERE id='p'")
assert.equal(d.prepare('select count(*) n from post_views').get().n,0)
console.log("ok")
