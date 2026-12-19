import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {setTimeout as pause} from "node:timers/promises";

const base=process.env.ARAB_TEST_BASE||"http://localhost:3329";
const mail=process.env.ARAB_TEST_EMAIL_OUT!;
const email="recoverable-fixture@example.invalid", oldPassword="Old-Fixture-Password-2026!",newPassword="New-Fixture-Password-2026!";
const options=(cookie="")=>({Origin:base,"Content-Type":"application/json",cookie});
const get=(path:string,cookie="")=>fetch(base+path,{headers:options(cookie),redirect:"manual"});
const send=(name:string,data:object,cookie="")=>fetch(base+"/api/auth/"+name,{method:"POST",headers:options(cookie),body:JSON.stringify(data)});
const session=(r:Response)=>r.headers.getSetCookie().find(line=>line.startsWith("__Host-arab-session="))?.split(";")[0];

async function delivery(email:string,kind:"link"|"code"){
  for(let i=0;i<90;i++){
    try{
      const msg=JSON.parse(readFileSync(mail,"utf8"));
      if(msg.to[0]===email&&((kind==="link"&&/\/activate#/.test(msg.text))||(kind==="code"&&/^\d{8}$/m.test(msg.text))))return msg;
    }catch{}
    await pause(50);
  }
  throw Error("No test mail was captured");
}
async function register(address:string,username:string){
  const started=await send("register",{email:address,username,password:oldPassword,lang:"en"});
  assert.equal(started.status,202);
  const proof=await delivery(address,"link");
  assert.equal(proof.from,"Arab Code <accounts@mail.arabcode.bmg-inc.web.id>");
  const activated=await send("activate",{token:new URL(proof.text.match(/https?:\/\/[^\s]+\/activate#[A-Za-z0-9_-]+/)[0]).hash.slice(1),password:oldPassword});
  assert.equal(activated.status,200);
  const cookie=session(activated);assert.ok(cookie);return cookie;
}

const device1=await register(email,"recoverfixture");
const device2=session(await send("login",{email,password:oldPassword}));assert.ok(device2);
assert.notEqual(device1,device2);
assert.match(await (await get("/en/login")).text(),/Forgot password/);
assert.equal((await get("/ar/reset-password")).status,200);
const unknown=await send("reset-request",{email:"missing-fixture@example.invalid",lang:"en"});
const wanted=await send("reset-request",{email,lang:"en"});
assert.equal(wanted.status,202);
assert.equal(unknown.status,202);
assert.deepEqual(await unknown.json(),await wanted.json());
assert.equal(wanted.headers.get("set-cookie"),null);
assert.match(wanted.headers.get("cache-control")||"",/no-store/);
const msg=await delivery(email,"code");
assert.deepEqual(msg.to,[email]);
assert.equal(msg.from,"Arab Code <accounts@mail.arabcode.bmg-inc.web.id>");
const code=msg.text.match(/^\d{8}$/m)[0];
assert.ok(!msg.subject.includes(code));
assert.equal((await send("reset-password",{email,code:code==="00000000"?"11111111":"00000000",password:newPassword})).status,400);
assert.equal((await send("reset-password",{email:"missing-fixture@example.invalid",code,password:newPassword})).status,400);
const once=await Promise.all([send("reset-password",{email,code,password:newPassword}),send("reset-password",{email,code,password:newPassword})]);
assert.deepEqual(once.map(x=>x.status).sort(),[200,400]);
assert.ok(once.every(r=>!r.headers.getSetCookie().some(line=>line.startsWith("__Host-arab-session="))));
assert.equal((await get("/en/account",device1)).status,307);
assert.equal((await get("/en/account",device2)).status,307);
assert.equal((await send("login",{email,password:oldPassword})).status,401);
assert.equal((await send("login",{email,password:newPassword})).status,200);

const another="attempts-fixture@example.invalid";
await register(another,"attemptfixture");
assert.equal((await send("reset-request",{email:another,lang:"ar"})).status,202);
const second=await delivery(another,"code");
const otherCode=second.text.match(/^\d{8}$/m)[0];
const wrong=otherCode==="00000000"?"11111111":"00000000";
for(let i=0;i<5;i++)assert.equal((await send("reset-password",{email:another,code:wrong,password:newPassword})).status,400);
assert.equal((await send("reset-password",{email:another,code:otherCode,password:newPassword})).status,400);
assert.equal((await send("login",{email:another,password:oldPassword})).status,200);
assert.deepEqual(JSON.parse(readFileSync(mail,"utf8")).to,[another]);
console.log("PASS account sender, unchanged activation link, generic reset request, single-use concurrent consumption, attempt ceiling and all-device revocation");
