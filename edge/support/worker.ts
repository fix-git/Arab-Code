import PostalMime from "postal-mime";
import { supportAddress,supportId } from "../../lib/support-mail";
import { openQueue,sealQueue,stringifySupportMessage,type QueueEnvelope } from "./queue-envelope";
type Environment = {
  SUPPORT_INGRESS_KEY:string;
  SUPPORT_QUEUE?: {send(body:QueueEnvelope,opts:{contentType:"json"}):Promise<void>};
  // Test fixture only. Do not configure a production Worker with this flag.
  SUPPORT_LOCAL_DIRECT_FIXTURE?:"1";
  // Optional private, tightly expiring diagnostic binding. Never log it.
  SUPPORT_QUEUE_PROBE?:string;
};
type Queued = {body:unknown;attempts:number;ack():void;retry(options:{delaySeconds:number}):void};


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
type TransportKind="timeout"|"redirect"|"dns"|"tls"|"policy"|"request-context"|"unsupported"|"connection"|"other";
type TransportCheck={target:"canonical"|"alternate";kind:TransportKind;ms:number};
// Inspect a bounded exception only to derive the fixed category. Never log it,
// even if the provider embeds a URL, header or arbitrary message content.
function failureKind(error:unknown,timedOut:boolean):TransportKind {
  if(timedOut)return "timeout";
  const name=error instanceof Error ? error.name : "";
  const message=error instanceof Error ? error.message.slice(0,512) : "";
  if(name==="AbortError"||name==="TimeoutError"||/timed? ?out|deadline/i.test(message))return "timeout";
  if(/redirect/i.test(message))return "redirect";
  if(/\bdns\b|ENOTFOUND|name resolution/i.test(message))return "dns";
  if(/\btls\b|\bssl\b|certificate/i.test(message))return "tls";
  if(/subrequest|not permitted|forbidden|disallowed|\b1042\b|loop limit/i.test(message))return "policy";
  if(/active request|outside.*request|IoContext|request context/i.test(message))return "request-context";
  if(/not a function|unsupported|invalid signal/i.test(message))return "unsupported";
  if(/connection|\bconnect\b|socket|ECONN|network/i.test(message))return "connection";
  return "other";
}
function deliveryFailure(stage:string,status?:number,transport?:TransportCheck[]): never {
  // Deliberately never log sender, subject, message ID, headers, or the body.
  console.warn(JSON.stringify({event:"support_ingress_failed",stage,...(status===undefined?{}:{status}),...(transport?.length?{transport}:{})}));
  throw new Error("Support delivery unavailable");
}

async function invalidProbeResponse(response:Response){
  if(response.status!==400||!response.headers.get("content-type")?.startsWith("application/json"))return false;
  const reader=response.body?.getReader();
  if(!reader)return false;
  try{
    const chunks:Uint8Array[]=[];
    let size=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>1024)return false;
      chunks.push(value);
    }
    const all=new Uint8Array(size);let offset=0;
    for(const c of chunks){all.set(c,offset);offset+=c.byteLength;}
    const result=JSON.parse(new TextDecoder().decode(all));
    return result?.error==="invalid"&&Object.keys(result).length===1;
  }catch{return false;}
  finally{await reader.cancel().catch(()=>{});}
}
async function deliver(body:string, secret:string, probe=false) {
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),
    {name:"HMAC",hash:"SHA-256"},false,["sign"]);
  let target=ingress;
  const transport:TransportCheck[]=[];
  for(let attempt=0;attempt<2;attempt++){
    const time=Date.now().toString();
    const signature=safe64(await crypto.subtle.sign("HMAC",key,encoder.encode(time+"."+body)));
    const started=Date.now();
    let response:Response;
    let timer:ReturnType<typeof setTimeout>|undefined;
    let timedOut=false;
    try {
      const controller=new AbortController();
      timer=setTimeout(()=>{timedOut=true;controller.abort();},attempt===0?4500:6500);
      response=await fetch(target,{method:"POST",redirect:"error",signal:controller.signal,
        headers:{"content-type":"application/json","x-support-time":time,"x-support-signature":signature},body});
    } catch(error) {
      transport.push({target:target===ingress?"canonical":"alternate",kind:failureKind(error,timedOut),
        ms:Math.max(0,Math.min(Date.now()-started,15000))});
      if(attempt===1)deliveryFailure("network",undefined,transport);
      target=alternateIngress;
      continue;
    } finally {
      if(timer!==undefined)clearTimeout(timer);
    }
    const status=response.status;
    if(probe&&await invalidProbeResponse(response))return;
    await response.body?.cancel().catch(()=>{});
    if(!probe&&status===202)return;
    if(attempt===1||(status!==429&&status<500))deliveryFailure("http",status,transport);
  }
}

function diagnosticToken(body:unknown):string|null {
  if(!body||typeof body!=="object"||Array.isArray(body)||!Object.hasOwn(body,"diagnostic"))return null;
  const value=(body as Record<string,unknown>).diagnostic;
  return Object.keys(body).length===1&&typeof value==="string"&&supportId.test(value)?value:"";
}
function authorizedProbe(token:string,config?:string){
  if(!token||!config||config.length>256)return false;
  try{
    const now=Date.now();
    const pair=JSON.parse(config);
    return token===pair.token&&Number.isSafeInteger(pair.expires)&&pair.expires>now&&pair.expires<=now+600000;
  }catch{return false;}
}

export default {
  async email(message:Inbound,env:Environment){
    const to=message.to.trim().toLowerCase();
    if(to!==supportAddress){message.setReject("Recipient not supported");return;}
    if(message.rawSize>limit){message.setReject("Message too large. Send text without large attachments.");return;}
    if(!supportId.test(env.SUPPORT_INGRESS_KEY))deliveryFailure("configuration");
    if(!env.SUPPORT_QUEUE&&env.SUPPORT_LOCAL_DIRECT_FIXTURE!=="1")deliveryFailure("queue_configuration");
    const raw=await bytes(message.raw).catch(()=>deliveryFailure("read"));
    if(!raw){message.setReject("Message too large");return;}
    const email=await PostalMime.parse(raw,{maxNestingDepth:30,maxHeadersSize:64_000}).catch(()=>deliveryFailure("mime"));
    // Keep the ID stable across retries; the receiving store deduplicates it.
    const id=safe64(await crypto.subtle.digest("SHA-256",raw));
    const text=(email.text??"").trim(),html=text?"":(email.html??"");
    const truncated=text.length>12_000||html.length>24_000;
    let body:string;
    try{
      body=stringifySupportMessage({id,from:message.from.slice(0,512),to,subject:(email.subject??"").slice(0,1000),
        text:text.slice(0,12_000),html:html.slice(0,24_000),truncated});
    }catch{deliveryFailure("queue_payload");}
    if(!env.SUPPORT_QUEUE){await deliver(body,env.SUPPORT_INGRESS_KEY);return;}
    try{
      await env.SUPPORT_QUEUE.send(await sealQueue(body,env.SUPPORT_INGRESS_KEY),{contentType:"json"});
    }catch{deliveryFailure("queue_enqueue");}
  },
  async queue(batch:{messages:Queued[]},env:Environment){
    // A wrong/missing key is an operational fault, not a successful delivery.
    if(!supportId.test(env.SUPPORT_INGRESS_KEY))deliveryFailure("queue_configuration");
    for(const message of batch.messages){
      const token=diagnosticToken(message.body);
      if(token!==null){
        if(authorizedProbe(token,env.SUPPORT_QUEUE_PROBE)){
          try{
            // This is signed, but cannot pass the ingress data validator or
            // create a ticket. No user data is involved or inspected.
            await deliver("{}",env.SUPPORT_INGRESS_KEY,true);
            console.info(JSON.stringify({event:"support_queue_probe",status:400,verified:true}));
          }catch{console.warn(JSON.stringify({event:"support_queue_probe",verified:false}));}
        }
        message.ack();
        continue;
      }
      let body:string;
      try {body=await openQueue(message.body,env.SUPPORT_INGRESS_KEY);}
      catch {
        // Tamper/corruption fails closed. Framework retries keep it available
        // to the DLQ, including temporarily mismatched key deployments.
        console.warn(JSON.stringify({event:"support_ingress_failed",stage:"queue_envelope"}));
        message.retry({delaySeconds:300});
        continue;
      }
      try {
        await deliver(body,env.SUPPORT_INGRESS_KEY);
        message.ack();
      }catch {
        const exponent=Math.max(0,Math.min(5,Math.floor(message.attempts||1)-1));
        message.retry({delaySeconds:Math.min(1800,60*2**exponent)});
      }
    }
  },
};
