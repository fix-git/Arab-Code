import assert from "node:assert/strict";
import {randomBytes,createHmac} from "node:crypto";
import {pathToFileURL} from "node:url";
const bundle=process.env.ARAB_TEST_SUPPORT_WORKER;
assert.ok(bundle?.startsWith("/tmp/"));
const {default:worker}=await import(pathToFileURL(bundle).href);
const canonical="https://arabcode.bmg-inc.web.id/api/internal/support-ingress";
const alternate="https://arab-code-beta.vercel.app/api/internal/support-ingress";
const to="support@mail.arabcode.bmg-inc.web.id", from="fixture@example.invalid";
const key=randomBytes(32).toString("base64url");
const raw=new TextEncoder().encode("From: "+from+"\r\nTo: "+to+"\r\nSubject: synthetic\r\n\r\nLocal test");
const sender=()=>worker.email({to,from,rawSize:raw.length,raw:new Response(raw).body,setReject(){throw Error("reject");}},
  {SUPPORT_INGRESS_KEY:key,SUPPORT_LOCAL_DIRECT_FIXTURE:"1"});
async function test(events,expected,shouldFail=false){
  const lib=globalThis.fetch;const warning=console.warn;const tries=[];const bodies=[];
  console.warn=()=>{};
  globalThis.fetch=async(url,o)=>{
    tries.push(url);bodies.push(o.body);
    assert.equal(o.redirect,"manual");
    assert.equal(createHmac("sha256",key).update(o.headers["x-support-time"]+"."+o.body).digest("base64url"),o.headers["x-support-signature"]);
    const next=events.shift();
    assert.ok(next);
    if(next instanceof Error) throw next;
    return new Response(null,{status:next});
  };
  try{
    if(shouldFail) await assert.rejects(sender(),/Support delivery unavailable/); else await sender();
  }finally{globalThis.fetch=lib;console.warn=warning;}
  assert.deepEqual(expected,tries);
  assert.equal(new Set(bodies).size,1);
}
await test([new TypeError("transport failure"),202],[canonical,alternate]);
await test([503,202],[canonical,canonical]);
await test([403],[canonical],true);
await test([307],[canonical],true);
await test([new TypeError("transport failure"),401],[canonical,alternate],true);
await test([new TypeError("transport failure"),new TypeError("transport failure")],[canonical,alternate],true);
console.log("PASS local MIME Worker: fixed beta fallback only on transport failure, no redirects, unchanged body/id, authenticated attempts, HTTP refusals fail closed");
