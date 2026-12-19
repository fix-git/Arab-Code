import PostalMime from "postal-mime";
import { supportAddress } from "../../lib/support-mail";

type Inbound = {
  from:string;to:string;raw:ReadableStream<Uint8Array>;rawSize:number;
  setReject(reason:string):void;
};
const ingress="https://arabcode.bmg-inc.web.id/api/internal/support-ingress";
// This public production app alias is fixed and serves the same signed route.
// Do not use a preview hostname or follow redirects with a signed payload.
const alternateIngress="https://arab-code-beta.vercel.app/api/internal/support-ingress";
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
function deliveryFailure(stage:string,status?:number): never {
  // Deliberately never log sender, subject, message ID, headers, or the body.
  console.warn(JSON.stringify({event:"support_ingress_failed",stage,...(status===undefined?{}:{status})}));
  throw new Error("Support delivery unavailable");
}

async function deliver(body:string, secret:string) {
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),
    {name:"HMAC",hash:"SHA-256"},false,["sign"]);
  let target=ingress;
  for(let attempt=0;attempt<2;attempt++){
    const time=Date.now().toString();
    const signature=safe64(await crypto.subtle.sign("HMAC",key,encoder.encode(time+"."+body)));
    let response:Response;
    try {
      response=await fetch(target,{method:"POST",redirect:"error",signal:AbortSignal.timeout(attempt===0?4500:6500),
        headers:{"content-type":"application/json","x-support-time":time,"x-support-signature":signature},body});
    } catch {
      if(attempt===1)deliveryFailure("network");
      target=alternateIngress;
      continue;
    }
    const status=response.status;
    await response.body?.cancel().catch(()=>{});
    if(status===202)return;
    if(attempt===1||(status!==429&&status<500))deliveryFailure("http",status);
  }
}

export default {
  async email(message:Inbound,env:{SUPPORT_INGRESS_KEY:string}){
    const to=message.to.trim().toLowerCase();
    if(to!==supportAddress){message.setReject("Recipient not supported");return;}
    if(message.rawSize>limit){message.setReject("Message too large. Send text without large attachments.");return;}
    if(!/^[A-Za-z0-9_-]{43}$/.test(env.SUPPORT_INGRESS_KEY))deliveryFailure("configuration");
    const raw=await bytes(message.raw).catch(()=>deliveryFailure("read"));
    if(!raw){message.setReject("Message too large");return;}
    const email=await PostalMime.parse(raw,{maxNestingDepth:30,maxHeadersSize:64_000}).catch(()=>deliveryFailure("mime"));
    // Keep the ID stable across retries; the receiving store deduplicates it.
    const id=safe64(await crypto.subtle.digest("SHA-256",raw));
    const text=(email.text??"").trim(),html=text?"":(email.html??"");
    const truncated=text.length>12_000||html.length>24_000;
    const body=JSON.stringify({id,from:message.from.slice(0,512),to,subject:(email.subject??"").slice(0,1000),
      text:text.slice(0,12_000),html:html.slice(0,24_000),truncated});
    await deliver(body,env.SUPPORT_INGRESS_KEY);
  }
};
