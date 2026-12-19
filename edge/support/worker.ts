import PostalMime from "postal-mime";
import { supportAddress } from "../../lib/support-mail";

type Inbound = {
  from:string;to:string;raw:ReadableStream<Uint8Array>;rawSize:number;
  setReject(reason:string):void;
};
const ingress="https://arabcode.bmg-inc.web.id/api/internal/support-ingress";
const limit=1_048_576;
const encoder=new TextEncoder();
function safe64(value:ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(value))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
async function bytes(data:ReadableStream<Uint8Array>) {
  const chunks:Uint8Array[]=[];
  const reader=data.getReader();
  let size=0;
  for(;;) {
    const part=await reader.read();
    if(part.done)break;
    size+=part.value.length;
    if(size>limit){await reader.cancel();return null;}
    chunks.push(part.value);
  }
  const raw=new Uint8Array(size);
  let cursor=0;
  for(const part of chunks){raw.set(part,cursor);cursor+=part.length;}
  return raw;
}
export default {
  async email(message:Inbound,env:{SUPPORT_INGRESS_KEY:string}){
    const to=message.to.trim().toLowerCase();
    if(to!==supportAddress){message.setReject("Recipient not supported");return;}
    if(message.rawSize>limit){message.setReject("Message too large. Send text without large attachments.");return;}
    if(!/^[A-Za-z0-9_-]{43}$/.test(env.SUPPORT_INGRESS_KEY))throw new Error("Support delivery unavailable");
    const raw=await bytes(message.raw);
    if(!raw){message.setReject("Message too large");return;}
    const email=await PostalMime.parse(raw,{maxNestingDepth:30,maxHeadersSize:64_000});
    const id=safe64(await crypto.subtle.digest("SHA-256",raw));
    const text=(email.text??"").trim(),html=text?"":(email.html??"");
    const truncated=text.length>12_000||html.length>24_000;
    const body=JSON.stringify({id,from:message.from.slice(0,512),to,subject:(email.subject??"").slice(0,1000),
      text:text.slice(0,12_000),html:html.slice(0,24_000),truncated});
    const time=Date.now().toString();
    const key=await crypto.subtle.importKey("raw",encoder.encode(env.SUPPORT_INGRESS_KEY),
      {name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const signature=safe64(await crypto.subtle.sign("HMAC",key,encoder.encode(time+"."+body)));
    const r=await fetch(ingress,{method:"POST",redirect:"error",signal:AbortSignal.timeout(10_000),
      headers:{"content-type":"application/json","x-support-time":time,"x-support-signature":signature},body});
    if(!r.ok)throw new Error("Support delivery unavailable");
    await r.body?.cancel().catch(()=>{});
  }
};
