import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const base = process.env.ARAB_TEST_BASE || "http://localhost:3321";
assert.match(base,/^http:\/\/localhost:\d+$/);
const bundle = process.env.ARAB_TEST_SUPPORT_WORKER;
assert.ok(bundle?.startsWith("/tmp/"));
const {default:worker}=await import(pathToFileURL(bundle).href);
const fetchLocal=globalThis.fetch;
const expected="https://arabcode.bmg-inc.web.id/api/internal/support-ingress";
const address="support@mail.arabcode.bmg-inc.web.id";
const key=process.env.SUPPORT_INGRESS_KEY!;
assert.match(key,/^[A-Za-z0-9_-]{43}$/);
let posts=0;
globalThis.fetch=async(input,init)=>{
 assert.equal(input,expected,"Email Worker may send only to the configured app");
 const result=await fetchLocal(base+"/api/internal/support-ingress",init);
 assert.equal(result.status,202);
 if(++posts===1) {
   await result.body?.cancel();
   return new Response(null,{status:503}); // upstream committed, acknowledgement lost
 }
 return result;
};
const msg=[
 "From: Fixture <sender-raw@example.invalid>",
 "To: "+address,
 "Subject: Raw fixture help",
 "MIME-Version: 1.0",
 "Content-Type: multipart/mixed; boundary=fixture",
 "",
 "--fixture",
 "Content-Type: text/plain; charset=UTF-8",
 "",
 "Hello from MIME.",
 "--fixture",
 "Content-Type: application/octet-stream",
 "Content-Disposition: attachment; filename=ignored.txt",
 "Content-Transfer-Encoding: base64",
 "",
 "QXR0YWNobWVudCBtdXN0IG5vdCBhcHBlYXIu",
 "--fixture--",
 "",
].join("\r\n");
async function handle() {
 const raw=new TextEncoder().encode(msg);
 return worker.email({from:"sender-raw@example.invalid",to:address,rawSize:raw.length,
  raw:new Response(raw).body,setReject(reason:string){throw Error(reason);}}, {SUPPORT_INGRESS_KEY:key,SUPPORT_LOCAL_DIRECT_FIXTURE:"1"});
}
try {await handle();await handle();} finally{globalThis.fetch=fetchLocal;}
assert.equal(posts,3,"first delivery retries once; duplicate still acknowledges");
const start=await fetch(base+"/api/auth/start/google",{method:"POST",headers:{Origin:base,"Content-Type":"application/json"},body:'{"lang":"en"}'});
const q=new URL((await start.json()).url).searchParams;
const getCookie=(r:Response,n:string)=>r.headers.getSetCookie().find(s=>s.startsWith("__Host-arab-"+n+"="))?.split(";")[0]??"";
const finish=await fetch(base+"/api/auth/callback/google?"+new URLSearchParams({
 code:q.get("code_challenge")+"."+q.get("nonce"),state:q.get("state")!,
}),{redirect:"manual",headers:{cookie:getCookie(start,"oauth")}});
const headers={cookie:getCookie(finish,"session")};
const r=await fetch(base+"/api/admin/support",{headers});
assert.equal(r.status,200);
const rows=(await r.json()).tickets;
assert.equal(rows.length,1);assert.equal(rows[0].subject,"Raw fixture help");
const detail=await fetch(base+"/api/admin/support?id="+rows[0].id,{headers});
assert.equal(detail.status,200);
assert.equal((await detail.json()).ticket.message,"Hello from MIME.");
console.log("PASS MIME email Worker through signed HTTPS ingress to the owner inbox; retries deduped and attachment ignored");
