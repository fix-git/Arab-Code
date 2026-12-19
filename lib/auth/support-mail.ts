import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { parseFragment } from "parse5";
import { supportAddress, supportId, supportIngressBytes, supportMaxMessage } from "../support-mail";

const blocked = new Set(["script","style","head","template","iframe","object","svg","img","link"]);
const block = new Set(["p","div","br","hr","li","tr","td","blockquote","section","h1","h2","h3","h4","h5","h6"]);
type HTMLNode = {nodeName:string;value?:string;childNodes?:HTMLNode[]};
export function htmlToSupportText(html:string) {
  const root=parseFragment(html) as HTMLNode;
  const stack:(HTMLNode|string)[]=[root];
  const chunks:string[]=[];
  while(stack.length) {
    const node=stack.pop()!;
    if(typeof node==="string"){chunks.push(node);continue;}
    if(blocked.has(node.nodeName))continue;
    if(node.nodeName==="#text"){chunks.push(node.value??"");continue;}
    if(block.has(node.nodeName)){chunks.push("\n");stack.push("\n");}
    for(let i=(node.childNodes?.length??0)-1;i>=0;i--)stack.push(node.childNodes![i]);
  }
  return chunks.join("").replace(/ +\n/g,"\n").replace(/\n{3,}/g,"\n\n");
}
export async function supportBody(req:Request,limit=supportIngressBytes) {
  if(req.headers.get("content-type")?.split(";")[0]!=="application/json"||
     Number(req.headers.get("content-length"))>limit||!req.body)return null;
  const reader=req.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  for(;;) {
    const result=await reader.read();
    if(result.done)break;
    size+=result.value.length;
    if(size>limit){await reader.cancel();return null;}
    chunks.push(result.value);
  }
  return Buffer.concat(chunks);
}
export function validIngressSignature(req:Request,body:Buffer,key:string) {
  const stamp=req.headers.get("x-support-time")??"", signature=req.headers.get("x-support-signature")??"";
  if(!/^\d{13}$/.test(stamp)||Math.abs(Date.now()-Number(stamp))>120_000||!supportId.test(signature))return false;
  const expected=createHmac("sha256",key).update(stamp+".").update(body).digest();
  const received=Buffer.from(signature,"base64url");
  return received.length===expected.length&&timingSafeEqual(expected,received);
}
function singleLine(input:string,limit:number) {
  return input.replace(/[\p{Cc}\p{Bidi_Control}]/gu," ").trim().slice(0,limit);
}
export function parseSupportMessage(raw:Buffer) {
  const data=JSON.parse(raw.toString("utf8"));
  if(!data||typeof data!=="object"||Array.isArray(data)||data.to!==supportAddress||
     typeof data.id!=="string"||!supportId.test(data.id)||
     typeof data.from!=="string"||!data.from.trim()||data.from.length>512||
     typeof data.subject!=="string"||data.subject.length>1000||
     typeof data.text!=="string"||typeof data.html!=="string"||
     typeof data.truncated!=="boolean")return null;
  const from=singleLine(data.from,320),subject=singleLine(data.subject,280);
  if(!from)return null;
  const text=(data.text.trim()||htmlToSupportText(data.html))
    .replace(/[^\P{Cc}\n\t]/gu,"").replace(/\p{Bidi_Control}/gu,"").trim();
  return {id:data.id,from,subject,message:text.slice(0,supportMaxMessage),truncated:data.truncated||text.length>supportMaxMessage};
}
