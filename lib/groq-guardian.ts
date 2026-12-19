import "server-only";
import { randomUUID } from "node:crypto";
import type {CoverageMetric,PublicTarget} from "../db/guardian-retry";
import { index } from "./auth/crypto";
import { store } from "./auth/store";
import { kinds } from "./hub";
import { securityEvent } from "./security-log";

import { groqClassify } from "./groq-guardian-protocol";

type Target = {kind:"chat";uid:string} |
  {kind:"work";uid:string;item:string;updated:number} |
  {kind:"comment";uid:string;item:string;comment:string;variant:"live"|"pending"};
const bounded = (text:string,n:number) => text.length<=n ? text : text.slice(0,n-300)+"\n[excerpt]\n"+text.slice(-290);

function scrub(text:string) {
  return text.normalize("NFKC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g,"")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,"[private key removed]")
    .replace(/(?:\bBearer\s+|\bBasic\s+)[a-zA-Z0-9+/_.=-]{10,}/gi,"[credential removed]")
    .replace(/\b(?:gsk_|sk-|ghp_|github_pat_|AIza)[a-zA-Z0-9_-]{12,}\b/g,"[credential removed]")
    .replace(/(\b(?:api[_ -]?key|secret|password|access[_ -]?token)\s*[:=]\s*)(?:"[^"\r\n]+"|'[^'\r\n]+'|\S+)/gi,"$1[credential removed]")
    .replace(/[^\s@<>"]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,"[email]")
    .replace(/(?:\+|00)\d[\d .()-]{7,20}\d/g,"[phone]");
}
async function count(kind:Target["kind"],metric:CoverageMetric){
  await store({op:"guardianCoverage",kind,metric}).catch(()=>{});
}
type Outcome={result:"checked"|"missed"|"duplicate"}|{result:"retry";delay:number;limited?:boolean};
async function check(target:Target,raw:string,retry=false):Promise<Outcome> {
 const key=process.env.GROQ_API_KEY?.trim();
 if(!key||!raw.trim())return {result:"missed"};
 try {
  const text=bounded(scrub(raw),target.kind==="chat"?12_000:target.kind==="comment"?800:7200);
  if(!text.trim())return {result:"missed"};
  const identity=target.kind==="chat" ? [target.kind,target.uid,raw] :
    target.kind==="work" ? [target.kind,target.item,target.updated] :
      [target.kind,target.item,target.comment];
  // Keep existing keyed dedupe without retaining any chat content.
  const fingerprint=Buffer.from(index("guardian/report",JSON.stringify(identity)),"base64url").toString("hex");
  if(!retry){
    const event=await store<{hits:number}>({op:"limit",bucket:index("guardian/event",fingerprint),seconds:600});
    if(!event?.hits)return {result:"retry",delay:60};
    if(event.hits!==1)return {result:"duplicate"};
  }
  const now=new Date().toISOString();
  const [minute,day]=await Promise.all([
    store<{hits:number}>({op:"limit",bucket:index("guardian/minute",now.slice(0,16)),seconds:120}),
    store<{hits:number}>({op:"limit",bucket:index("guardian/day",now.slice(0,10)),seconds:172800}),
  ]);
  if(!(minute?.hits<=24)||!(day?.hits<=1200)){
    if(minute?.hits===25||day?.hits===1201)securityEvent("groq_guardian_budget",{scope:target.kind});
    return {result:"retry",delay:day?.hits>1200?21600:60,limited:true};
  }
  const {status,category,retryAfter}=await groqClassify(target.kind,text,key);
  if(status===429){
    securityEvent("groq_guardian_provider_limit",{scope:target.kind,status});
    return {result:"retry",delay:retryAfter??120,limited:true};
  }
  if(status!==200){
    securityEvent("groq_guardian_unavailable",{scope:target.kind,status});
    return status>=500||status===408?{result:"retry",delay:retryAfter??60}:{result:"missed"};
  }
  if(!category){
    securityEvent("groq_guardian_invalid_output",{scope:target.kind});
    return {result:"retry",delay:120};
  }
  if(category!=="none")await store({op:"guardianReport",...target,fingerprint,category});
  return {result:"checked"};
 }catch{
  securityEvent("groq_guardian_unavailable",{scope:target.kind});
  return {result:"retry",delay:60};
 }
}

async function observe(target:Target,raw:string){
 const status=await check(target,raw);
 if(status.result!=="duplicate"){
  if(status.result==="retry"&&status.limited)await count(target.kind,"limited");
  if(status.result==="retry"&&target.kind!=="chat"){
    const ref:PublicTarget=target.kind==="work"?{kind:"work",item:target.item,comment:"",updated:target.updated}:
      {kind:"comment",item:target.item,comment:target.comment,updated:0};
    // SQL accepts only still-public targets. Pending work/comments and chat
    // are never retained for retry. Check their original submissions once.
    const saved=await store({op:"guardianRetryPut",target:ref,delay:status.delay}).catch(()=>null);
    await count(target.kind,saved?"retrying":"missed");
  }else await count(target.kind,status.result==="checked"?"checked":"missed");
 }
 if(target.kind!=="chat")await drainGuardianRetries(false);
}

type Job=PublicTarget&{attempts:number;uid?:string;text?:string};
export async function drainGuardianRetries(scheduled:boolean){
 if(!process.env.GROQ_API_KEY?.trim())return;
 try{
  if(!scheduled){
    const gate=await store<{hits:number}>({op:"limit",bucket:index("guardian/job","opportunistic"),seconds:60});
    if(gate?.hits!==1)return;
  }
  for(let i=0;i<(scheduled?16:2);i++){
    const lease=randomUUID();
    const job=await store<Job|null>({op:"guardianRetryClaim",lease});
    if(!job)break;
    if(!job.uid||!job.text){
      await store({op:"guardianRetryFinish",lease});
      await count(job.kind,"missed");
      continue;
    }
    const target:Target=job.kind==="work"?{kind:"work",uid:job.uid,item:job.item,updated:job.updated}:
      {kind:"comment",uid:job.uid,item:job.item,comment:job.comment,variant:"live"};
    const status=await check(target,job.text,true);
    if(status.result==="retry"){
      if(status.limited)await count(job.kind,"limited");
      const end=await store<{retry:boolean}|null>({op:"guardianRetryFinish",lease,
        delay:Math.max(status.delay,60*2**Math.max(0,job.attempts-1))});
      await count(job.kind,end?.retry?"retrying":"missed");
      if(status.limited)break;
    }else{
      await store({op:"guardianRetryFinish",lease});
      await count(job.kind,status.result==="checked"?"checked":"missed");
    }
  }
 }catch{/* Durable lease/expiry controls resume on the next authorized run. */}
}

export function guardNewChatMessage(uid:string,text:string) {
 return observe({kind:"chat",uid},text);
}
export function guardNewComment(uid:string,item:string,comment:string,message:string,pending:boolean) {
 return observe({kind:"comment",uid,item,comment,variant:pending?"pending":"live"},message);
}
export function guardSubmittedWork(uid:string,item:string,updated:number,input:Record<string,unknown>) {
 const {kind,title,summary,tech,files}=input;
 if(!kinds.includes(kind as (typeof kinds)[number])||!Number.isSafeInteger(updated))return;
 const meta=[kind,title,summary,tech].filter(x=>typeof x==="string").join("\n");
 // A product's listing is public; its paid download files are not.
 const filesText=kind!=="product"&&kind!=="post"&&Array.isArray(files) ? files.slice(0,30)
  .filter(f=>f&&typeof f.name==="string"&&typeof f.code==="string")
  .map(f=>f.name+"\n"+bounded(f.code,1500)).join("\n"):"";
 return observe({kind:"work",uid,item,updated},meta+"\n"+bounded(filesText,5500));
}
