import assert from "node:assert/strict";
const base=process.env.ARAB_TEST_BASE??"http://localhost:3349", api="/api/admin/moderation",hub="/api/hub";
assert.match(base,/^http:\/\/localhost:\d+$/);
const headers=(cookie="")=>({Origin:base,"Content-Type":"application/json",cookie});
const req=(path:string,cookie="",data?:object,method="POST")=>fetch(base+path,{headers:headers(cookie),...(data?{method,body:JSON.stringify(data)}:{}),redirect:"manual"});
const cookie=(r:Response,name="session")=>r.headers.getSetCookie().find(v=>v.startsWith("__Host-arab-"+name+"="))?.split(";")[0]??"";
async function read(r:Response,status=200){const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
const start=await req("/api/auth/start/google","",{lang:"en"}), q=new URL((await read(start)).url).searchParams;
const owner=cookie(await req("/api/auth/callback/google?"+new URLSearchParams({code:q.get("code_challenge")+"."+q.get("nonce"),state:q.get("state")!}),cookie(start,"oauth")));
assert.ok(owner);
async function fixture(handle:string){
 const r=await req("/api/auth/register","",{email:handle+"@example.invalid",username:handle,password:"Fixture-Long-Comment-Test!"});
 const auth=cookie(r);await read(r);assert.ok(auth);
 await read(await req(hub,auth,{type:"profile",handle,displayName:handle,bio:""}));
 return auth;
}
const beginMod=await req("/api/auth/start/github","",{lang:"en"});
const github=new URL((await read(beginMod)).url).searchParams;
const moderator=cookie(await req("/api/auth/callback/github?"+new URLSearchParams({
 code:github.get("code_challenge")+"."+(github.get("nonce")||""),state:github.get("state")!,
}),cookie(beginMod,"oauth")));
assert.ok(moderator);
await read(await req(hub,moderator,{type:"profile",handle:"commentmod",displayName:"Comment mod",bio:""}));
const member=await fixture("commentmember"), other=await fixture("commentother");
await read(await req("/api/admin/users",owner,{handle:"commentmod",role:"moderator"},"PATCH"));
const patch=(who:string,body:object)=>req(api,who,body,"PATCH");
const add=(who:string,item:string,message:string,parent="")=>req(hub,who,{type:"mark",item,kind:"comment",on:true,message,parent}).then(r=>read(r));
const get=(who:string,view:string)=>req(api+"?view="+view,who).then(r=>read(r));
const work=await read(await req(hub,member,{type:"write",kind:"snippet",title:"Fixture comment moderation",tech:"JS",summary:"Fixture",files:[{name:"sample.js",code:"const n=1"}],revision:0,live:true}));
const root=await add(member,work.id,"synthetic-flag-marker root comment");
const child=await add(other,work.id,"fixture visible reply",root.id);
const live=await get(moderator,"live-comments&q=commentmember");
assert.equal(live.role,"moderator");
assert.ok(live["live-comments"].some((r:any)=>r.id===root.id&&r.canWarn===1));
await read(await req(api+"?view=live-comments",other),403);
let report:any;
for(let i=0;i<50;i++){
 report=(await get(moderator,"reports")).reports.find((r:any)=>r.comment===root.id);
 if(report)break;
 await new Promise(r=>setTimeout(r,100));
}
assert.ok(report&&report.canWarn===1&&report.targetState==="live");
const warning={type:"comment",id:root.id,item:work.id,action:"warn",message:"Fixture private warning from moderator"};
await read(await patch(other,warning),403);
await read(await patch(moderator,{...warning,item:"wrong"}),403);
await read(await patch(moderator,{...warning,message:"   "}),400);
await read(await patch(moderator,warning));
const notices=(who:string)=>req("/api/moderation/notices",who).then(r=>read(r)).then(d=>d.notices);
assert.equal((await notices(member)).filter((r:any)=>r.message===warning.message).length,1);
assert.deepEqual(await notices(other),[]);
assert.equal((await req(hub+"?item="+work.id+"&focus="+root.id)).status,200);
const mine=await add(moderator,work.id,"Staff fixture");
await read(await patch(moderator,{...warning,id:mine.id}),403);
await read(await patch(owner,{type:"premoderation",enabled:true}));
const pending=await add(other,work.id,"Fixture queued reply",root.id);
assert.ok(pending.pending);
await read(await patch(owner,{...warning,id:pending.id,message:"Owner private fixture warning"}));
assert.ok((await notices(other)).some((r:any)=>r.message==="Owner private fixture warning"));
const deletion={type:"comment",id:root.id,item:work.id,action:"delete-live"};
await read(await patch(member,deletion),403);
await read(await patch(moderator,deletion));
await read(await patch(moderator,deletion),403);
await read(await patch(owner,{type:"comment",id:pending.id,action:"approve"}));
for(const [id,status] of [[root.id,404],[child.id,200],[pending.id,200]] as const)
 assert.equal((await req(hub+"?item="+work.id+"&focus="+id)).status,status);
const rereport=(await get(owner,"reports")).reports.find((r:any)=>r.id===report.id);
assert.ok(rereport&&rereport.state==="open"&&rereport.commentText==null);
await read(await patch(owner,{...deletion,id:child.id}));
const audit=(await get(owner,"audit")).audit;
assert.equal(audit.filter((r:any)=>r.action==="comment:delete-live").length,2);
assert.equal(audit.filter((r:any)=>r.action==="comment:warn").length,2);
assert.ok(!JSON.stringify(audit).includes(warning.message));
console.log("PASS owner/moderator comment deletion, private targeted warnings, permissions, preserved replies and audit");
