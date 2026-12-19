import assert from "node:assert/strict";

const base=process.env.ARAB_TEST_BASE||"http://localhost:3327";
const db="/api/admin/database";
const options=(cookie="")=>({Origin:base,"Content-Type":"application/json",cookie});
const get=(path:string,cookie="")=>fetch(base+path,{headers:options(cookie),redirect:"manual"});
const mutate=(path:string,body:unknown,cookie="",method="POST")=>fetch(base+path,{method,headers:options(cookie),body:JSON.stringify(body)});
const session=(r:Response,purpose="session")=>r.headers.getSetCookie().find(c=>c.startsWith("__Host-arab-"+purpose+"="))?.split(";")[0];
async function login(provider:string){
 const begin=await mutate("/api/auth/start/"+provider,{lang:"en"});
 assert.equal(begin.status,200);
 const q=new URL((await begin.json()).url).searchParams;
 const r=await get("/api/auth/callback/"+provider+"?"+new URLSearchParams({
   code:q.get("code_challenge")+"."+(q.get("nonce")||""),state:q.get("state")!,
 }),session(begin,"oauth"));
 assert.equal(r.status,303);
 const c=session(r);assert.ok(c);
 return c;
}
assert.equal((await get(db)).status,403);
const owner=await login("google");
const moderator=await login("github");
assert.equal((await mutate("/api/hub",{type:"profile",handle:"dbmod",displayName:"Fixture observer",bio:""},moderator)).status,200);
assert.equal((await mutate("/api/admin/users",{handle:"dbmod",role:"moderator"},owner,"PATCH")).status,200);
assert.equal((await get("/api/admin/moderation",moderator)).status,200);
assert.equal((await get(db,moderator)).status,200);
assert.equal((await mutate(db,{},owner)).status,405);
const ok=await get(db,owner);
assert.equal(ok.status,200);
assert.match(ok.headers.get("cache-control")||"",/private.+no-store/);
const status=await ok.json();
assert.deepEqual(Object.keys(status).sort(),["available","checkedAt","migrations","responseMs","tables"]);
assert.equal(status.available,true);
assert.ok(Number.isInteger(status.responseMs)&&status.responseMs>=0);
assert.ok(Math.abs(Date.now()-status.checkedAt)<15000);
assert.ok(status.tables.length>=12&&status.tables.every((row:{state:string})=>row.state==="ready"));
assert.ok(status.migrations.length>=7&&status.migrations.every((row:{state:string})=>row.state==="ready"));
assert.ok(status.tables.some((row:{name:string})=>row.name==="works"));
assert.ok(status.migrations.some((row:{key:string})=>row.key==="moderation_review"));
const second=await get(db+"?table=arbitrary_fixture_table&sql=SELECT%201",owner);
assert.equal(second.status,200);
assert.deepEqual((await second.json()).tables,status.tables);
assert.equal((await mutate("/api/auth/logout",{},owner)).status,200);
assert.equal((await get(db,owner)).status,403);
console.log("PASS signed database status: staff-only, revoked denied, fixed allowlisted schema signals, no cache or mutation.");
