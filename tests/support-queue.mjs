import assert from "node:assert/strict";
import { randomBytes,createHmac } from "node:crypto";
import { pathToFileURL } from "node:url";

const bundle=process.env.ARAB_TEST_SUPPORT_WORKER;
assert.ok(bundle?.startsWith("/tmp/"));
const {default:worker}=await import(pathToFileURL(bundle).href);
const base=process.env.ARAB_TEST_BASE;
if(base)assert.match(base,/^http:\/\/localhost:\d+$/);
const key=process.env.SUPPORT_INGRESS_KEY||randomBytes(32).toString("base64url");
assert.match(key,/^[A-Za-z0-9_-]{43}$/);
const from="queue-fixture@example.invalid",to="support@mail.arabcode.bmg-inc.web.id";
const canonical="https://arabcode.bmg-inc.web.id/api/internal/support-ingress";
const alternate="https://arab-code-beta.vercel.app/api/internal/support-ingress";
const raw=new TextEncoder().encode("From: "+from+"\r\nTo: "+to+"\r\nSubject: synthetic encrypted queue\r\n\r\nDurable local MIME fixture");
const incoming=()=>({from,to,rawSize:raw.length,raw:new Response(raw).body,setReject(reason){throw Error(reason);}});
const sealed=[];
const env={SUPPORT_INGRESS_KEY:key,SUPPORT_QUEUE:{async send(message,opts){
  assert.deepEqual(opts,{contentType:"json"});
  assert.deepEqual(Object.keys(message).sort(),["data","nonce","v"]);
  assert.ok(!JSON.stringify(message).includes(from));
  assert.ok(!JSON.stringify(message).includes("synthetic encrypted queue"));
  sealed.push(message);
}}};
const real=globalThis.fetch, warn=console.warn;
const logs=[];
console.warn=line=>logs.push(JSON.parse(line));
const accepted=new Set(),delivered=[];
const calls=[];
let mode="normal";
globalThis.fetch=async(url,req)=>{
  assert.ok([canonical,alternate].includes(url));
  assert.equal(req.redirect,"manual");
  assert.equal(req.headers["x-support-signature"],
    createHmac("sha256",key).update(req.headers["x-support-time"]+"."+req.body).digest("base64url"));
  calls.push(url);
  const payload=JSON.parse(req.body);delivered.push(payload.id);
  assert.equal(payload.from,from);assert.equal(payload.to,to);
  if(mode==="offline")throw new TypeError("DNS synthetic private marker@example.invalid");
  if(mode==="canonical-unreachable"&&url===canonical)throw new TypeError("DNS failure");
  if(mode==="reject")return new Response(null,{status:403});
  const r=base?await real(base+"/api/internal/support-ingress",req):new Response(null,{status:202});
  if(r.status===202)accepted.add(payload.id);
  return r;
};
function queueMessage(body,attempts=1){
 const q={body,attempts,acks:0,retries:[],ack(){q.acks++;},retry(x){q.retries.push(x.delaySeconds);}};
 return q;
}
try{
 await assert.rejects(worker.email(incoming(),{SUPPORT_INGRESS_KEY:key}),/Support delivery unavailable/);
 assert.equal(calls.length,0);
 await worker.email(incoming(),env);
 await worker.email(incoming(),env);
 assert.equal(calls.length,0,"email producer must never fetch");
 assert.equal(sealed.length,2);
 assert.notEqual(sealed[0].nonce,sealed[1].nonce);
 const tampered=queueMessage({...sealed[0],data:(sealed[0].data[0]==="A"?"B":"A")+sealed[0].data.slice(1)});
 await worker.queue({messages:[tampered]},env);
 assert.equal(calls.length,0);assert.equal(tampered.acks,0);assert.deepEqual(tampered.retries,[300]);
 const wrongKey=queueMessage(sealed[0]);
 await worker.queue({messages:[wrongKey]},{...env,SUPPORT_INGRESS_KEY:randomBytes(32).toString("base64url")});
 assert.equal(calls.length,0);assert.deepEqual(wrongKey.retries,[300]);
 mode="offline";
 const unavailable=queueMessage(sealed[0],3);
 await worker.queue({messages:[unavailable]},env);
 assert.deepEqual(calls.splice(0),[canonical,alternate]);
 assert.deepEqual(unavailable.retries,[240]);assert.equal(unavailable.acks,0);
 assert.ok(!JSON.stringify(logs).includes("example.invalid"));
 mode="reject";
 const rejected=queueMessage(sealed[0],1);
 await worker.queue({messages:[rejected]},env);
 assert.deepEqual(calls.splice(0),[canonical],"HTTP response does not trigger alternate");assert.deepEqual(rejected.retries,[60]);
 mode="canonical-unreachable";
 const recovered=queueMessage(sealed[0]);
 await worker.queue({messages:[recovered]},env);
 assert.deepEqual(calls.splice(0),[canonical,alternate]);assert.equal(recovered.acks,1);
 mode="normal";
 const duplicate=queueMessage(sealed[1]);
 await worker.queue({messages:[duplicate]},env);
 assert.equal(duplicate.acks,1);assert.equal(accepted.size,1);assert.equal(new Set(delivered).size,1);
}finally{globalThis.fetch=real;console.warn=warn;}
if(base){
 const method={method:"POST",headers:{Origin:base,"Content-Type":"application/json"},body:'{"lang":"en"}'};
 const start=await fetch(base+"/api/auth/start/google",method);
 const nonce=new URL((await start.json()).url).searchParams;
 const cookie=(r,name)=>r.headers.getSetCookie().find(s=>s.startsWith("__Host-arab-"+name+"="))?.split(";")[0];
 const state={code:nonce.get("code_challenge")+"."+nonce.get("nonce"),state:nonce.get("state")};
 const auth=await fetch(base+"/api/auth/callback/google?"+new URLSearchParams(state),{redirect:"manual",headers:{cookie:cookie(start,"oauth")}});
 const headers={cookie:cookie(auth,"session")};
 const list=await fetch(base+"/api/admin/support",{headers});
 assert.equal(list.status,200);
 const rows=(await list.json()).tickets;
 assert.equal(rows.length,1);assert.equal(rows[0].subject,"synthetic encrypted queue");
 const detail=await fetch(base+"/api/admin/support?id="+rows[0].id,{headers});
 assert.equal((await detail.json()).ticket.message,"Durable local MIME fixture");
}
console.log("PASS encrypted enqueue; no email-event fetch; tamper/key mismatch rejected; retry/fallback; stable ID"+(base?" and actual D1 dedupe":""));
