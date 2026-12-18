// One-off production integration check. Only exercise a new, expiring synthetic image.
import sharp from "sharp";
import {randomBytes} from "node:crypto";
const log=(...args:unknown[])=>console.log("ImageProbe",...args);
async function test(){
if(process.env.VERCEL_ENV!=="production" || !process.env.IMGBB_API_KEY)return;
const f=new FormData()
f.set("key",process.env.IMGBB_API_KEY)
f.set("expiration","600")
const buf=await sharp(randomBytes(32*32*3),{raw:{width:32,height:32,channels:3}}).webp().toBuffer()
f.set("image",new Blob([new Uint8Array(buf)],{type:"image/webp"}),"arab-code-check.webp")
const r=await fetch("https://api.imgbb.com/1/upload",{method:"POST",body:f,redirect:"error",signal:AbortSignal.timeout(12000)})
log("upload",r.status)
const d=(await r.json()).data
if(!d)return
log("host",new URL(d.url).hostname,"delete",!!d.delete_url,"expiry",d.expiration)
if(!/^https:\/\/ibb\.co\/[\w-]+\/[a-f0-9]{32}$/i.test(d.delete_url))return
log("confirmed",await removeHosted(d.delete_url))
}
export async function removeHosted(link:string){
const parts=/^https:\/\/ibb\.co\/([\w-]+)\/([a-f0-9]{32})$/i.exec(link);
if(!parts)return false;
const [,id,hash]=parts;
const page=await fetch(link,{signal:AbortSignal.timeout(6000),redirect:"error",cache:"no-store"});
if(page.status===404||page.status===410)return true;
if(!page.ok)return false;
const html=await page.text();
const token=html.match(/\bauth_token["']?\s*[:=]\s*["']([a-z0-9_-]+)["']/i)?.[1];
const body=new URLSearchParams({action:"delete",delete:"image",from:"resource",pathname:"/"+id+"/"+hash,
"deleting[id]":id,"deleting[hash]":hash,"deleting[privacy]":"public","deleting[type]":"image",auth_token:token||""});
const answer=await fetch("https://ibb.co/json",{body,method:"POST",headers:{accept:"application/json","x-requested-with":"XMLHttpRequest",origin:"https://ibb.co"},signal:AbortSignal.timeout(6000),redirect:"error",cache:"no-store"});
const out=await answer.json().catch(()=>null);
log("post",answer.status,!!token,Number(out?.status_code),Object.keys(out||{}).filter(x=>/^\w{1,15}$/.test(x)).join(","),Number(out?.error?.code));
const check=await fetch("https://ibb.co/"+id,{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(6000)});
log("viewer",check.status);
return answer.ok&&out?.status_code===200;
}
try{await test()}catch{log("unavailable")}
