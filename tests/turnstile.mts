import assert from "node:assert/strict";
const base=process.env.ARAB_TEST_BASE??"http://localhost:3281";
assert.match(base,/^http:\/\/localhost:\d+$/);
const send=(action:string,data:object)=>fetch(base+"/api/auth/"+action,{
 method:"POST",headers:{origin:base,"content-type":"application/json"},body:JSON.stringify(data)
});
const account={email:"turnstile-fixture@example.invalid",username:"turnstilefixture",password:"Example-Fixture-Password-845!"};
const unauthenticated=await send("register",account);
assert.equal(unauthenticated.status,400);
assert.equal((await unauthenticated.json()).error,"captcha");
const otherSurface=await send("register",{...account,turnstileToken:"fixture-recovery-proof"});
assert.equal(otherSurface.status,400);
assert.equal((await otherSurface.json()).error,"captcha");
const ok=await send("register",{...account,turnstileToken:"fixture-registration-proof"});
assert.equal(ok.status,200);
assert.ok(ok.headers.getSetCookie().some(x=>x.startsWith("__Host-arab-session=")));
const missing=await send("reset-request",{email:"missing-fixture@example.invalid"});
assert.equal(missing.status,400);
assert.equal((await missing.json()).error,"captcha");
for(const email of [account.email,"missing-fixture@example.invalid"]){
 const r=await send("reset-request",{email,turnstileToken:"fixture-recovery-proof"});
 assert.equal(r.status,202); assert.deepEqual(await r.json(),{ok:true});
}
console.log("PASS verified signup and reset, expected action separation and opaque results for valid recovery requests");
