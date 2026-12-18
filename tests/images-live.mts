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
const g=await fetch(d.delete_url,{redirect:"manual",signal:AbortSignal.timeout(7000)})
const h=await g.text()
log("deletePage",g.status,"redirect",!!g.headers.get("location"),"cookies",g.headers.getSetCookie().length)
for(const [x] of h.matchAll(/<(?:form|input|button)\b[^>]*>/gi)){
const attrs=[...x.matchAll(/\b(name|type|method|data-action|data-confirm|id)=["']([\w-]{1,23})["']/gi)].map(m=>m[1]+":"+m[2])
if(attrs.length)log(x.split(/[\s>]/)[0],attrs.join(","))
}
log("tokens",h.includes('auth_token'),"confirm",h.includes("confirm"),"deletion",/image (?:has been )?deleted/i.test(h))
}
try{await test()}catch{log("unavailable")}
