import assert from "node:assert/strict";
import { createHmac,randomBytes } from "node:crypto";
const base=process.env.ARAB_TEST_BASE??"http://localhost:3321";
const key=process.env.SUPPORT_INGRESS_KEY??"";
assert.match(base,/^http:\/\/localhost:\d+$/);
assert.match(key,/^[A-Za-z0-9_-]{43}$/);
const api="/api/admin/support",ingress="/api/internal/support-ingress";
function headers(cookie=""){return {Origin:base,"Content-Type":"application/json",cookie};}
const get=(path:string,cookie="")=>fetch(base+path,{headers:headers(cookie),redirect:"manual"});
const send=(path:string,p:unknown,cookie="",method="POST")=>fetch(base+path,{method,headers:headers(cookie),body:JSON.stringify(p),redirect:"manual"});
function cookie(r:Response,name="session") {
 return r.headers.getSetCookie().find(x=>x.startsWith("__Host-arab-"+name+"="))?.split(";")[0]??"";
}
async function check(r:Response,status:number){
 const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;
}
async function oauth(provider:"google"|"github"){
 const first=await send("/api/auth/start/"+provider,{lang:"en"});
 const q=new URL((await check(first,200)).url).searchParams;
 const code=q.get("code_challenge")+"."+(q.get("nonce")??"");
 const result=await get("/api/auth/callback/"+provider+"?"+new URLSearchParams({code,state:q.get("state")!}),cookie(first,"oauth"));
 assert.equal(result.status,303);
 return cookie(result);
}
const owner=await oauth("google"),mod=await oauth("github");
await check(await send("/api/hub",{type:"profile",handle:"mailstaff",displayName:"Mail fixture moderator",bio:""},mod),200);
await check(await send("/api/admin/users",{handle:"mailstaff",role:"moderator"},owner,"PATCH"),200);
const id=randomBytes(32).toString("base64url");
const sample={id,to:"support@mail.arabcode.bmg-inc.web.id",from:"fixture-sender@example.invalid",subject:"Fixture issue",
  text:"",html:"<p>Testing the inbox.</p><p>Second line.</p>",truncated:false};
const post=(mail:unknown,valid=true)=>{
 const body=JSON.stringify(mail), time=Date.now().toString();
 const sig=createHmac("sha256",key).update(time+"."+body).digest("base64url");
 return fetch(base+ingress,{method:"POST",headers:{"content-type":"application/json","x-support-time":time,
  "x-support-signature":valid?sig:"A".repeat(43)},body});
};
await check(await post(sample,false),403);
await check(await post({...sample,to:"accounts@mail.arabcode.bmg-inc.web.id"}),400);
await check(await post(sample),202);
await check(await post({...sample,subject:"Retry should not overwrite"}),202);
await check(await get(api),403);
await check(await get(api,mod),200);
const mail=(await check(await get(api,owner),200)).tickets;
assert.equal(mail.length,1);assert.equal(mail[0].subject,sample.subject);assert.equal(mail[0].status,"new");
assert.equal(mail[0].from,sample.from);assert.ok(!("message" in mail[0]));
const full=(await check(await get(api+"?id="+id,owner),200)).ticket;
assert.match(full.message,/Testing the inbox.\s+Second line./);
assert.ok(!full.message.includes("<p>"));
const people=(await check(await get(api+"?team=1",owner),200)).members;
assert.ok(people.some((r:{handle:string;enabled:number})=>r.handle==="mailstaff"&&!r.enabled));
await check(await send(api,{staffHandle:"mailstaff",enabled:true},owner,"PATCH"),200);
await check(await get(api+"?access=1",mod),200);
await check(await get(api+"?team=1",mod),403);
await check(await send(api,{id,status:"resolved"},mod,"PATCH"),200);
assert.equal((await check(await get(api+"?id="+id,owner),200)).ticket.status,"resolved");
await check(await send(api,{staffHandle:"mailstaff",enabled:false},owner,"PATCH"),200);
await check(await get(api+"?id="+id,mod),200);
await check(await send(api,{id,status:"read"},mod,"PATCH"),200);
await check(await send(api,{staffHandle:"mailstaff",enabled:true},owner,"PATCH"),200);
await check(await send("/api/admin/users",{handle:"mailstaff",role:"member"},owner,"PATCH"),200);
await check(await get(api+"?access=1",mod),403);
await check(await send("/api/admin/users",{handle:"mailstaff",role:"moderator"},owner,"PATCH"),200);
await check(await get(api+"?access=1",mod),200);
console.log("PASS signed ingest, address filter, dedupe, message visibility, role-based access, legacy grant/revoke isolation, and demotion revocation");
