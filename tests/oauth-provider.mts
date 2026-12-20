import assert from "node:assert/strict";
import sharp from "sharp";
import { createHash,randomBytes } from "node:crypto";
const base=process.env.ARAB_TEST_BASE??"http://localhost:3376";
assert.match(base,/^http:\/\/localhost:\d+$/);
const cookie=(r:Response,name="session")=>r.headers.getSetCookie().find(v=>v.startsWith("__Host-arab-"+name+"="))?.split(";")[0]??"";
const http=(path:string,init:RequestInit={})=>fetch(base+path,{redirect:"manual",...init});
const jsonPost=(path:string,c:string,data:object)=>http(path,{method:"POST",headers:{Origin:base,Cookie:c,"Content-Type":"application/json"},body:JSON.stringify(data)});
async function expect(r:Response,status:number){const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
async function account(provider:string,authorization?:string){
 const start=await jsonPost("/api/auth/start/"+provider,"",{lang:"en",authorization});
 const q=new URL((await expect(start,200)).url).searchParams;
 const r=await http("/api/auth/callback/"+provider+"?"+new URLSearchParams({code:q.get("code_challenge")+"."+(q.get("nonce")??""),state:q.get("state")!}),{headers:{Cookie:cookie(start,"oauth")}});
 const next=new URL(r.headers.get("location")!);
 assert.equal(next.pathname,authorization?"/en/oauth/authorize":"/en/home");
 if(authorization)assert.equal(next.searchParams.toString(),authorization);
 assert.ok(cookie(r));return cookie(r);
}
const develop=await account("google"), member=await account("github");
const apps="/api/oauth/apps", redirect="https://client.example.invalid/callback";
await expect(await http(apps),403);
await expect(await jsonPost(apps,develop,{action:"create",name:"Sample fixture",redirect:"http://client.example.invalid/callback"}),400);
const make=()=>jsonPost(apps,develop,{action:"create",name:"Sample fixture",redirect});
const created=await Promise.all([make(),make()]);
assert.deepEqual(created.map(r=>r.status).sort(),[201,409]);
const first=await expect(created.find(r=>r.status===201)!,201);
const duplicate=await expect(created.find(r=>r.status===409)!,409);
assert.deepEqual(duplicate,{error:"duplicate_app"});
assert.deepEqual(await expect(await jsonPost(apps,develop,{action:"create",name:"SAMPLE fixture",redirect}),409),duplicate);
const otherOwner=await expect(await jsonPost(apps,member,{action:"create",name:"Sample fixture",redirect}),201);
assert.notEqual(otherOwner.id,first.id);
await expect(await jsonPost(apps,member,{action:"delete",id:otherOwner.id}),200);
const second=await expect(await jsonPost(apps,develop,{action:"create",name:"Second app",redirect}),201);
const third=await expect(await jsonPost(apps,develop,{action:"create",name:"Third app",redirect}),201);
const over=await expect(await jsonPost(apps,develop,{action:"create",name:"Fourth app",redirect}),409);
assert.equal(over.error,"limit_or_forbidden");
await expect(await jsonPost(apps,develop,{action:"delete",id:third.id}),200);
const listed=await expect(await http(apps,{headers:{Cookie:develop}}),200);
assert.equal(listed.own.length,2);assert.ok(!JSON.stringify(listed).includes(first.secret));
await expect(await jsonPost(apps,member,{action:"delete",id:first.id}),404);
function query(app:{id:string}) {
 const verifier=randomBytes(32).toString("base64url"),state=randomBytes(32).toString("base64url");
 const q=new URLSearchParams({client_id:app.id,redirect_uri:redirect,response_type:"code",scope:"profile",state,
  code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256"});
 return {q,verifier,state};
}
async function consent(q:URLSearchParams,decision="allow",from=base){
 return http("/api/oauth/authorize",{method:"POST",headers:{Origin:from,Cookie:member,"Content-Type":"application/x-www-form-urlencoded"},
 body:new URLSearchParams([...q,["decision",decision]])});
}
async function review(q:URLSearchParams) {
 const page=await http("/en/oauth/authorize?"+q,{headers:{Cookie:member}});
 assert.equal(page.status,200);
 const html=await page.text();
 const approval=html.match(/name="approval" value="([\w-]{43})"/)?.[1];
 assert.ok(approval,"Expected a signed approval form");
 return {approval,html};
}
async function issue(app=first,picture=false,scope="profile") {
 const {q,verifier,state}=query(app);
 q.set("scope",scope);
 q.set("approval",(await review(q)).approval);
 if(picture)q.set("picture","share");
 const res=await consent(q);
 assert.equal(res.status,303,await res.text());
 const loc=new URL(res.headers.get("location")!);
 assert.equal(loc.origin,new URL(redirect).origin);assert.equal(loc.searchParams.get("state"),state);
 assert.ok(loc.searchParams.get("code"));return {verifier,code:loc.searchParams.get("code")!};
}
function redeem(app:{id:string;secret:string},ticket:{code:string;verifier:string},basic=false,scope?:string){
 const payload=new URLSearchParams({grant_type:"authorization_code",redirect_uri:redirect,code:ticket.code,code_verifier:ticket.verifier});
 const h:Record<string,string>={"Content-Type":"application/x-www-form-urlencoded"};
 if(scope)payload.set("scope",scope);
 if(basic)h.Authorization="Basic "+Buffer.from(app.id+":"+app.secret).toString("base64");
 else{payload.set("client_id",app.id);payload.set("client_secret",app.secret);}
 return http("/api/oauth/token",{method:"POST",headers:h,body:payload});
}
const logoRoute=`/api/oauth/apps/${first.id}/logo`;
const imagePath=(id:string)=>`/api/oauth/logo/${id}`;
const png=await sharp({create:{width:300,height:100,channels:3,background:"#b47a55"}}).png().toBuffer();
const upload=(c:string,bytes:Buffer=png,mime="image/png",from=base,color?:string)=>http(logoRoute,{method:"PUT",headers:{Origin:from,Cookie:c,"Content-Type":mime,...(color?{"X-OAuth-Logo-Color":color}:{})},body:new Uint8Array(bytes)});
const remove=()=>http(logoRoute,{method:"DELETE",headers:{Origin:base,Cookie:develop}});
let storedLogo:string;
if(process.env.ARAB_TEST_SUPABASE){
 await expect(await upload("",png),403);
 await expect(await upload(member,png),404);
 await expect(await upload(develop,png,"image/png","https://elsewhere.invalid"),403);
 await expect(await upload(develop,Buffer.from("<svg></svg>")),415);
 await expect(await upload(develop,Buffer.alloc(1024*1024+1)),413);
 await expect(await upload(develop,png,"image/png",base,"red"),400);
 const added=await expect(await upload(develop,png,"image/png",base,"#F0E3DD"),200);
 assert.equal(added.logoColor,"#f0e3dd");
 const original=added.logo;
 await expect(await jsonPost(apps,member,{action:"logo_color",id:first.id,color:"#252525"}),404);
 await expect(await jsonPost(apps,develop,{action:"logo_color",id:first.id,color:"bad"}),400);
 await expect(await jsonPost(apps,develop,{action:"logo_color",id:first.id,color:"#a35840"}),200);
 const image=await http(imagePath(original));
 assert.equal(image.status,200);
 assert.equal(image.headers.get("content-type"),"image/webp");
 const meta=await sharp(Buffer.from(await image.arrayBuffer())).metadata();
 assert.deepEqual([meta.width,meta.height],[256,256]);
 const replacement=await expect(await upload(develop),200);
 assert.equal(replacement.logoColor,"#a35840");
 const replaced=replacement.logo;
 assert.notEqual(replaced,original);
 await expect(await http(imagePath(original)),404);
 await expect(await remove(),200);
 await expect(await http(imagePath(replaced)),404);
 storedLogo=(await expect(await upload(develop),200)).logo;
 const list=await expect(await http(apps,{headers:{Cookie:develop}}),200);
 assert.equal(list.own.find((x:{id:string})=>x.id===first.id)?.logo,storedLogo);
}
// The new edit operations must remain owner-only and preserve credentials.
const changed={action:"update",id:first.id,name:"Renamed fixture",redirect,homepage:"https://studio.example.invalid",description:"A mock application."};
await expect(await jsonPost(apps,member,changed),404);
await expect(await jsonPost(apps,develop,{...changed,name:"Second app"}),409);
await expect(await jsonPost(apps,develop,{...changed,homepage:"http://studio.example.invalid"}),400);
await expect(await jsonPost(apps,develop,changed),200);
const details=(await expect(await http(apps,{headers:{Cookie:develop}}),200)).own.find((v:{id:string})=>v.id===first.id);
assert.equal(details.name,"Renamed fixture");assert.equal(details.description,changed.description);
assert.equal(details.homepage,"https://studio.example.invalid/");
const visible=await http("/en/oauth/authorize?"+query(first).q,{headers:{Cookie:member}});
assert.match(await visible.text(),/A mock application/);
await expect(await jsonPost(apps,member,{action:"presentation",id:first.id,show:false}),404);
await expect(await jsonPost(apps,develop,{action:"presentation",id:first.id,show:false}),200);
const hidden=await http("/en/oauth/authorize?"+query(first).q,{headers:{Cookie:member}});
assert.ok(!(await hidden.text()).includes("A mock application."));
// Editing the callback retires pending codes, even if it is then changed back.
const oldCallbackCode=await issue();
await expect(await jsonPost(apps,develop,{...changed,redirect:redirect+"/new"}),200);
await expect(await jsonPost(apps,develop,changed),200);
await expect(await redeem(first,oldCallbackCode),400);
const invalid = await http("/ar/oauth/authorize?client_id=bad");
const invalidHtml = await invalid.text();
assert.match(invalidHtml,/data-status="400"/);
assert.doesNotMatch(invalidHtml,/name="decision"|name="approval"/);
for (const lang of ["ar","en"]) {
  const missing = await http("/"+lang+"/unknown-page");
  assert.equal(missing.status,404);
}
const draft=query(first);
const guest=await http("/en/oauth/authorize?"+draft.q+"&picture=share");
const login=await guest.text();
assert.match(login,/id="login-form"/);assert.match(login,/Renamed fixture/);
assert.doesNotMatch(login,/name="decision"|name="picture"|Demo Member/);
assert.ok(!login.includes(first.secret));
if(process.env.ARAB_TEST_SUPABASE)assert.ok(login.includes(imagePath(storedLogo!)));
for (const provider of ["google","github"]) await account(provider,draft.q.toString());
await expect(await jsonPost("/api/auth/start/github","",{authorization:redirect}),400);
const page=await http("/en/oauth/authorize?"+draft.q,{headers:{Cookie:member}});
assert.equal(page.status,200);const html=await page.text();assert.match(html,/client\.example\.invalid/);
assert.match(html,/Demo Member/);assert.match(html,/member-demo/);assert.match(html,/\/api\/profile\/photo\/a{32}/);
assert.match(html,/About this external app/);
assert.match(html,/Your Arab Code account/);
assert.match(html,/Allow sign-in/);
assert.match(html,/studio-demo/);assert.match(html,/Fewer than 10 Arab Code users/);
assert.match(html,/Created less than a day ago/);assert.match(html,/Personal user data/);
assert.doesNotMatch(html,/Email address/);
assert.match(html,/name="picture"/);assert.doesNotMatch(html,/id="login-form"|qa@example.invalid/);
if(process.env.ARAB_TEST_SUPABASE)assert.ok(html.includes(imagePath(storedLogo!)) && html.includes("/arab-code-email-mark.png") && html.includes("#a35840"));
await expect(await consent(draft.q,"allow","https://unrelated.example.invalid"),403);
const wrong=new URLSearchParams(draft.q);wrong.set("redirect_uri",redirect+"/different");
await expect(await consent(wrong),400);
const denied=await consent(draft.q,"deny");assert.equal(denied.status,303);
assert.equal(new URL(denied.headers.get("location")!).searchParams.get("error"),"access_denied");
const ticket=await issue();
await expect(await http("/api/oauth/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"authorization_code",redirect_uri:redirect,code:ticket.code,code_verifier:ticket.verifier,client_id:first.id})}),401);
await expect(await redeem({...first,secret:randomBytes(32).toString("base64url")},ticket),401);
const creds=await expect(await redeem(first,ticket,true),200);
assert.equal(creds.scope,"profile");assert.equal(creds.refresh_token,undefined);
const raceTicket=await issue();
const raced=await Promise.all([redeem(first,raceTicket),redeem(first,raceTicket)]);
assert.deepEqual(raced.map(x=>x.status).sort(),[200,400]);
await expect(await redeem(first,ticket),400);
const info=(token:string)=>http("/api/oauth/userinfo",{headers:{Authorization:`Bearer ${token}`}});
const who=await expect(await info(creds.access_token),200);assert.match(who.id,/^[\w-]{43}$/);
assert.deepEqual(Object.keys(who).sort(),["id","name","username"]);
const shared=await expect(await redeem(first,await issue(first,true)),200);
assert.deepEqual(await expect(await info(shared.access_token),200),{...who,picture:"https://arabcode.bmg-inc.web.id/api/profile/photo/"+"a".repeat(32)});
assert.deepEqual(await expect(await info(creds.access_token),200),who);
// Scopes are reviewed on this account and follow only the approved code and token.
const emails=(token:string)=>http("/api/oauth/user/emails",{headers:{Authorization:"Bearer "+token}});
await expect(await emails(creds.access_token),403);
const combined=query(first).q;
combined.set("scope","read:user user:email");
const form=await review(combined);
assert.match(form.html,/Email address/);assert.match(form.html,/profile picture/);
assert.doesNotMatch(form.html,/qa@example.invalid|name="picture"/);
assert.ok(form.html.indexOf('value="allow"')<form.html.indexOf("You’ll be redirected to"));
await account("github",combined.toString());
const changedScope=new URLSearchParams(draft.q);
changedScope.set("approval",(await review(changedScope)).approval);
changedScope.set("scope","profile user:email");
await expect(await consent(changedScope),400);
const unsupported=new URLSearchParams(combined);
unsupported.set("scope","read:user write:user");
await expect(await consent(unsupported),400);
const canceled=await consent(combined,"deny");
assert.equal(new URL(canceled.headers.get("location")!).searchParams.get("error"),"access_denied");
const limited=await issue(first,false,"read:user");
await expect(await redeem(first,limited,false,"user:email"),400);
const publicOnly=await expect(await redeem(first,limited),200);
assert.equal(publicOnly.scope,"read:user");
assert.deepEqual(await expect(await info(publicOnly.access_token),200),await expect(await info(shared.access_token),200));
await expect(await emails(publicOnly.access_token),403);
const full=await expect(await redeem(first,await issue(first,false,"user:email read:user")),200);
assert.equal(full.scope,"read:user user:email");
const contact={email:"qa@example.invalid",email_verified:true};
assert.deepEqual(await expect(await info(full.access_token),200),{...who,...contact,picture:"https://arabcode.bmg-inc.web.id/api/profile/photo/"+"a".repeat(32)});
assert.deepEqual(await expect(await emails(full.access_token),200),[{email:contact.email,primary:true,verified:true}]);
const mailOnly=await expect(await redeem(first,await issue(first,false,"user:email")),200);
assert.deepEqual(await expect(await info(mailOnly.access_token),200),{id:who.id,...contact});
const legacyMail=await expect(await redeem(first,await issue(first,false,"profile user:email")),200);
assert.deepEqual(await expect(await info(legacyMail.access_token),200),{...who,...contact});
assert.deepEqual(await expect(await info(creds.access_token),200),who);
await expect(await emails(shared.access_token),403);
const other=await expect(await redeem(second,await issue(second)),200);
const whoElse=await expect(await info(other.access_token),200);assert.notEqual(who.id,whoElse.id);
const pending=await issue();
await expect(await jsonPost(apps,member,{action:"revoke",id:first.id}),200);
await expect(await info(creds.access_token),401);
await expect(await info(shared.access_token),401);
await expect(await info(full.access_token),401);
await expect(await emails(full.access_token),401);
await expect(await redeem(first,pending),400);
const revised=await expect(await redeem(first,await issue(first)),200);
assert.equal((await expect(await info(revised.access_token),200)).id,who.id);
await expect(await info(creds.access_token),401);
await expect(await jsonPost(apps,develop,{action:"delete",id:first.id}),200);
if(process.env.ARAB_TEST_SUPABASE)await expect(await http(imagePath(storedLogo!)),404);
await expect(await info(revised.access_token),401);
await expect(await info(other.access_token),200);
console.log("Verified client registration, approval, callback checks, S256 exchange, one-time codes, per-app IDs, read:user and user:email consent, revocation and deletion.");
