import assert from "node:assert/strict";
import {createHmac,randomBytes} from "node:crypto";
import {pathToFileURL} from "node:url";
const bundle=process.env.ARAB_TEST_SUPPORT_WORKER;
assert.ok(bundle?.startsWith("/tmp/"));
const {default:worker}=await import(pathToFileURL(bundle).href);
const key=randomBytes(32).toString("base64url"), token=randomBytes(32).toString("base64url");
const env={SUPPORT_INGRESS_KEY:key,SUPPORT_QUEUE_PROBE:JSON.stringify({token,expires:Date.now()+300000})};
const q=(body)=>({body,attempts:1,acked:false,ack(){this.acked=true;},retry(){throw Error("probe must not retry");}});
const saved=globalThis.fetch,savedInfo=console.info,savedWarn=console.warn,logs=[];
console.info=line=>logs.push(JSON.parse(line));console.warn=console.info;
let calls=0, answer={error:"invalid"};
globalThis.fetch=async(url,r)=>{
  ++calls;
  assert.equal(url,"https://arabcode.bmg-inc.web.id/api/internal/support-ingress");
  assert.equal(r.redirect,"manual");
  assert.equal(r.body,"{}");
  assert.equal(r.headers["x-support-signature"],createHmac("sha256",key).update(r.headers["x-support-time"]+"."+r.body).digest("base64url"));
  return Response.json(answer,{status:400});
};
try{
  const wrong=q({diagnostic:randomBytes(32).toString("base64url")}),good=q({diagnostic:token});
  await worker.queue({messages:[wrong]},env);assert.ok(wrong.acked);assert.equal(calls,0);
  const expired=q({diagnostic:token});
  await worker.queue({messages:[expired]},{...env,SUPPORT_QUEUE_PROBE:JSON.stringify({token,expires:Date.now()-1})});
  assert.ok(expired.acked);assert.equal(calls,0);
  await worker.queue({messages:[good]},env);assert.ok(good.acked);assert.equal(calls,1);
  assert.deepEqual(logs,[{event:"support_queue_probe",status:400,verified:true}]);
  answer={error:"something-else"};
  await worker.queue({messages:[q({diagnostic:token})]},env);
  assert.ok(!logs.at(-1).verified);
  assert.ok(!JSON.stringify(logs).includes(token));
}finally{globalThis.fetch=saved;console.info=savedInfo;console.warn=savedWarn;}
console.log("PASS queue-only expiring signed no-write probe; wrong/expired tokens cause zero requests; exact response verification");
