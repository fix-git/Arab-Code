import "server-only";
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
// A narrow second check for common standalone Egyptian exclamations the
// model can miss. Quotations, sentences with context, and ambiguous words
// still go to the contextual classifier; this never hides a comment.
function explicitCommentExclamation(raw:string) {
  if(raw.length>100)return false;
  const text=raw.normalize("NFKC").replace(/[\u0640\u064B-\u065F\u0670]/g,"")
    .replace(/[أإآ]/g,"ا").replace(/\s+/g," ").trim().replace(/[!؟?.…]+$/u,"").trim();
  return /^(?:(?:ايه|هو ايه) )?(?:ال)?(?:منيكة|منيكه|خرا|خرة|خره)(?: (?:ده|دة|دا|دي|دول))?$/u.test(text);
}

async function check(target:Target, raw:string) {
 const key=process.env.GROQ_API_KEY?.trim();
 const localFlag=target.kind==="comment" && explicitCommentExclamation(raw);
 if((!key && !localFlag) || !raw.trim())return;
 try {
  const text=bounded(scrub(raw),target.kind==="chat"?12_000:target.kind==="comment"?800:7200);
  if(!text.trim())return;
  const identity=target.kind==="chat" ? [target.kind,target.uid,raw] :
    target.kind==="work" ? [target.kind,target.item,target.updated] :
      [target.kind,target.item,target.comment];
  // Key the fingerprint so logs cannot be used to guess the original chat text.
  const fingerprint=Buffer.from(index("guardian/report",JSON.stringify(identity)),"base64url").toString("hex");
  if(localFlag) {
    await store({op:"guardianReport",...target,fingerprint,category:"abuse"});
    return;
  }
  if(!key)return;
  const now=new Date().toISOString();
  const buckets=await Promise.all([
    store<{hits:number}>({op:"limit",bucket:index("guardian/event",fingerprint),seconds:600}),
    store<{hits:number}>({op:"limit",bucket:index("guardian/minute",now.slice(0,16)),seconds:120}),
    store<{hits:number}>({op:"limit",bucket:index("guardian/day",now.slice(0,10)),seconds:172800}),
  ]);
  if(buckets[0]?.hits!==1 || !(buckets[1]?.hits<=24) || !(buckets[2]?.hits<=1200)) {
    if(buckets[1]?.hits===25 || buckets[2]?.hits===1201)securityEvent("groq_guardian_budget",{scope:target.kind});
    return;
  }
  const {status,category}=await groqClassify(target.kind,text,key);
  if (status!==200) securityEvent("groq_guardian_unavailable",{scope:target.kind,status});
  else if (!category) securityEvent("groq_guardian_invalid_output",{scope:target.kind});
  else if (category!=="none") await store({op:"guardianReport",...target,fingerprint,category});
 } catch {
  securityEvent("groq_guardian_unavailable",{scope:target.kind});
 }
}

export function guardNewChatMessage(uid:string,text:string) {
 return check({kind:"chat",uid},text);
}
export function guardNewComment(uid:string,item:string,comment:string,message:string,pending:boolean) {
 return check({kind:"comment",uid,item,comment,variant:pending?"pending":"live"},message);
}
export function guardSubmittedWork(uid:string,item:string,updated:number,input:Record<string,unknown>) {
 const {kind,title,summary,tech,files}=input;
 if(!kinds.includes(kind as (typeof kinds)[number])||!Number.isSafeInteger(updated))return;
 const meta=[kind,title,summary,tech].filter(x=>typeof x==="string").join("\n");
 // A product's listing is public; its paid download files are not.
 const filesText=kind!=="product"&&kind!=="post"&&Array.isArray(files) ? files.slice(0,30)
  .filter(f=>f&&typeof f.name==="string"&&typeof f.code==="string")
  .map(f=>f.name+"\n"+bounded(f.code,1500)).join("\n"):"";
 return check({kind:"work",uid,item,updated},meta+"\n"+bounded(filesText,5500));
}
