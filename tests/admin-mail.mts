import assert from "node:assert/strict";
const base=process.env.ARAB_TEST_BASE||"http://localhost:3312";
const root="/api/admin/mail";
const opt=(cookie="")=>({Origin:base,Cookie:cookie,"Content-Type":"application/json"});
const post=(path:string,data:object,cookie="",headers=opt(cookie))=>fetch(base+path,{method:"POST",headers,body:JSON.stringify(data)});
const ck=(r:Response,name="session")=>r.headers.getSetCookie().find(s=>s.startsWith("__Host-arab-"+name+"="))?.split(";")[0];
async function oauth(provider:string){
  const start=await post("/api/auth/start/"+provider,{lang:"en"});
  const {searchParams:q}=new URL((await start.json()).url);
  const code=q.get("code_challenge")+"."+(q.get("nonce")??"");
  const end=await fetch(base+"/api/auth/callback/"+provider+"?code="+code+"&state="+q.get("state"),{headers:opt(ck(start,"oauth")),redirect:"manual"});
  const cookie=ck(end); assert.ok(cookie); return cookie;
}
const owner=await oauth("google");
const configured=await fetch(base+root,{headers:opt(owner)});
assert.deepEqual((await configured.json()).senders,[
  {id:"arab-code",label:"Arab Code Alerts",from:"alerts@mail.arabcode.bmg-inc.web.id",noReply:true},
  {id:"second",label:"Second",from:"operator@example.invalid"},
]);
const ordinary=await oauth("github");
const member=await post("/api/auth/register",{email:"unverified@example.invalid",username:"unverified_mail",password:"Synthetic-Password-Multiple-2026"});
const mem=ck(member);assert.ok(mem);
assert.equal((await post("/api/hub",{type:"profile",handle:"unverified_mail",bio:""},mem)).status,200);
const msg={action:"preview",sender:"arab-code",scope:"all",handles:[],subject:"Synthetic notice",message:"Testing verified delivery."};
assert.equal((await post(root,msg)).status,403);
assert.equal((await post(root,msg,ordinary)).status,403);
assert.equal((await post(root,msg,owner,{...opt(owner),Origin:"https://external.invalid"})).status,403);
const selected=await (await post(root,{...msg,scope:"selected",handles:["unverified_mail"]},owner)).json();
assert.equal(selected.count,0);
const pre=await post(root,msg,owner);
assert.equal(pre.status,200);
assert.match(pre.headers.get("cache-control")||"",/no-store/);
const json=await pre.json();assert.equal(json.count,1);
assert.equal(json.sender.from,"alerts@mail.arabcode.bmg-inc.web.id");
assert.equal(json.sender.noReply,true);
assert.match(json.message,/send a new email to support@mail\.arabcode\.bmg-inc\.web\.id/);
assert.ok(!JSON.stringify(json).includes("qa@example.invalid"));
assert.equal((await post(root,{action:"send",token:json.token},ordinary)).status,403);
assert.equal((await post(root,{action:"send",token:"z".repeat(60)},owner)).status,409);
const out=await post(root,{action:"send",token:json.token},owner);
assert.equal(out.status,200);
assert.deepEqual(await out.json(),{sent:1,failed:0});
console.log("PASS owner-only mail, private verified recipient selection, explicit preview token, mocked batch send.");
