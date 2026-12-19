import assert from "node:assert/strict";
const origin = process.env.ARAB_TEST_BASE ?? "http://localhost:3340";
assert.match(origin,/^http:\/\/localhost:\d+$/);
const headers=(cookie="")=>({Origin:origin,"Content-Type":"application/json",cookie});
const get=(path:string,cookie="")=>fetch(origin+path,{headers:headers(cookie),redirect:"manual"});
const send=(path:string,data:unknown,cookie="",method="POST")=>fetch(origin+path,{method,headers:headers(cookie),body:JSON.stringify(data)});
const cookie=(r:Response,t="session")=>r.headers.getSetCookie().find(v=>v.startsWith("__Host-arab-"+t+"="))?.split(";")[0]??"";
async function read(r:Response, status=200) {const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
const start=await send("/api/auth/start/google",{lang:"en"});
const q=new URL((await read(start)).url).searchParams;
const cb=await get("/api/auth/callback/google?"+new URLSearchParams({code:q.get("code_challenge")+"."+q.get("nonce"),state:q.get("state")!}),cookie(start,"oauth"));
assert.equal(cb.status,303);
const owner=cookie(cb);
const reg=await send("/api/auth/register",{email:"guardian-member@example.invalid",username:"guardianmember",password:"Fixture-GroQ-Long-Password!"});
await read(reg);
const member=cookie(reg);
assert.ok(member);
await read(await send("/api/hub",{type:"profile",handle:"guardianmember",displayName:"Guardian fixture",bio:""},member));
const reports=()=>get("/api/admin/moderation?view=reports",owner).then(r=>read(r)).then(x=>x.reports);
async function until<T>(fn:()=>Promise<T>, found:(v:T)=>boolean){
 for(let i=0;i<80;i++){const v=await fn();if(found(v))return v;await new Promise(r=>setTimeout(r,125));}
 throw Error("Expected report not found");
}
const expected=new Set<string>();
for(const kind of ["project","web","snippet","component","post","product"]){
 const saved=await read(await send("/api/hub",{type:"write",kind,title:"Fixture "+kind,tech:"JS",summary:"synthetic-flag-marker",
   files:[{name:"index.js",code:kind==="product"?"GUARD_TEST_PROTECTED_PRIVATE_CODE":"const n = 1;"}],
   price:kind==="product"?100:0,revision:0,live:true},member));
 expected.add(saved.id);
}
const six=await until(reports,rows=>rows.filter((r:any)=>r.kind==="work"&&expected.has(r.item)).length===6);
assert.ok(six.filter((r:any)=>expected.has(r.item)).every((r:any)=>r.source==="guardian"&&r.category==="abuse"&&r.state==="open"));
const item=[...expected][0];
const c=await read(await send("/api/hub",{type:"mark",kind:"comment",item,on:true,message:"synthetic-flag-marker guard-hidden@example.invalid"},member));
await until(reports,rows=>rows.some((r:any)=>r.kind==="comment"&&r.item===item&&r.comment===c.id));
const profanity=await read(await send("/api/hub",{type:"mark",kind:"comment",item,on:true,message:"هو إيه المنيكة دي؟"},member));
const savedProfanity=await until(reports,rows=>rows.some((r:any)=>r.kind==="comment"&&r.comment===profanity.id&&r.category==="abuse"));
assert.ok(savedProfanity.some((r:any)=>r.comment===profanity.id&&r.source==="guardian"&&r.targetState==="live"));
const draft=await read(await send("/api/hub",{type:"write",kind:"snippet",title:"Private draft",summary:"synthetic-flag-marker",tech:"JS",live:false,
 files:[{name:"x.js",code:"GUARD_TEST_PROTECTED_PRIVATE_CODE"}],revision:0},member));
for(const message of ["synthetic-guardian-provider-503","synthetic-guardian-provider-429","synthetic-guardian-invalid-output","My ordinary question","المشروع ده سيئ جدًا ومش قابل للاستخدام","حد قال كلمة «منيكة»؛ إزاي أبلغ؟"]) {
 const c=await read(await send("/api/hub",{type:"mark",kind:"comment",item,on:true,message},member));
 assert.ok(c.id,"The guardian must not block publishing");
}
const chat=await send("/api/chat",{model:"qwen",mode:"off",guardianNotice:1,messages:[
 {role:"user",content:"PRIOR-TURN-NEVER-SCREEN"}, {role:"assistant",content:"Previous answer"},
 {role:"user",content:"synthetic-flag-marker guard-hidden@example.invalid"}]},member);
assert.equal(chat.status,200);
await chat.text();
const rows=await until(reports,rows=>rows.some((r:any)=>r.source==="guardian"&&r.kind==="chat"));
const chatReport=rows.find((r:any)=>r.kind==="chat");
assert.equal(chatReport.item,"");
assert.equal(chatReport.handle,"guardianmember");
assert.ok(!JSON.stringify(chatReport).includes("synthetic-flag-marker"));
assert.ok(!JSON.stringify(chatReport).includes("guard-hidden@"));
assert.ok(!rows.some((r:any)=>r.item===draft.id));
assert.equal(rows.filter((r:any)=>r.kind==="comment").length,2);
assert.equal((await get("/api/admin/moderation?view=reports",member)).status,403);
const toggle=(action:string)=>send("/api/admin/moderation",{type:"report",id:chatReport.id,action},owner,"PATCH").then(r=>read(r));
await toggle("close");
assert.ok((await reports()).some((r:any)=>r.id===chatReport.id&&r.state==="closed"));
await toggle("reopen");
assert.ok((await reports()).some((r:any)=>r.id===chatReport.id&&r.state==="open"));
console.log("PASS Groq fixture for six publish types, comments, latest chat only, no chats in reports, fail-open and no private draft/download scan");
