import assert from "node:assert/strict";

const base=process.env.ARAB_TEST_BASE || "http://localhost:3311";
const headers=(cookie="")=>({Origin:base,Cookie:cookie,"Content-Type":"application/json"});
const post=(path:string,body:object,cookie="")=>fetch(base+path,{method:"POST",headers:headers(cookie),body:JSON.stringify(body)});
const account=await post("/api/auth/register",{email:"nav-dock@example.invalid",username:"testdock",password:"Synthetic-Only-Test-Password!"});
assert.equal(account.status,200);
const cookie=account.headers.getSetCookie().find(c=>c.startsWith("__Host-arab-session="))?.split(";")[0];
assert.ok(cookie);
assert.equal((await post("/api/hub",{type:"profile",handle:"testdock",bio:""},cookie)).status,200);

async function page(path:string,dock:boolean){
  const r=await fetch(base+path,{headers:headers(cookie),redirect:"manual"});
  assert.equal(r.status,200,path);
  const body=await r.text();
  assert.ok(body.includes('class="ac-top"'),path+" keeps the top bar");
  assert.equal(body.includes('class="ac-dock"'),dock,path+" dock visibility");
  if(dock) assert.equal((body.match(/class="ac-dock"/g)||[]).length,1);
}

for(const locale of ["ar","en"]){
  for(const section of ["home","explore","community","workspace","saved"]) await page("/"+locale+"/"+section,true);
  for(const section of ["create","developers","notifications","marketplace","settings","edit-profile","u/testdock"]) await page("/"+locale+"/"+section,false);
}
for(const kind of ["project","web","snippet","component","post","product"]){
  await page("/ar/studio/"+kind,false);
  const data=await post("/api/hub",{type:"write",kind,revision:0,live:true,title:"Dock test "+kind,tech:"JS",
    summary:"Synthetic work used to verify navigation.",price:kind==="product"?5:0,
    files:[{name:kind==="web"?"index.html":"index.js",code:kind==="web"?"<p>synthetic</p>":"export const value = 1;"}]},cookie);
  assert.equal(data.status,200,kind);
  const {id}=await data.json();
  await page("/ar/work/"+id,false);
}
console.log("PASS dock allowlist across five home sections, secondary pages, all six creation/details routes; top bar intact.");
