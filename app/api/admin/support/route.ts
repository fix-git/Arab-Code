import type { NextRequest } from "next/server";
import { adminGate } from "../../../../lib/auth/admin";
import { open } from "../../../../lib/auth/crypto";
import { json, origin } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import { supportBody } from "../../../../lib/auth/support-mail";
import { supportHandle,supportId,supportStatuses,type SupportHeader,type SupportStatus } from "../../../../lib/support-mail";

type Stored = Omit<SupportHeader,"from"|"subject"> & {summaryBox:string;seq?:number;messageBox?:string};
function unpack(r:Stored):SupportHeader {
  const {from,subject}=open<{from:string;subject:string}>("support-summary:"+r.id,r.summaryBox);
  return {id:r.id,from,subject,status:r.status,received:r.received};
}
export async function GET(req:NextRequest) {
  try {
    const {ctx:auth,limited}=await adminGate(req);
    if(limited)return json({error:"limit"},429);
    if(!auth)return json({error:"forbidden"},403);
    const query=req.nextUrl.searchParams;
    if(query.get("access")==="1") {
      const access=await store({op:"supportInbox",mode:"access",...auth});
      return access?json({ok:true}):json({error:"forbidden"},403);
    }
    if(query.get("team")==="1") {
      const members=await store<{results:unknown[]}|null>({op:"supportInbox",mode:"team",...auth});
      return members?json({members:members.results}):json({error:"forbidden"},403);
    }
    const id=query.get("id");
    if(id!==null) {
      if(!supportId.test(id))return json({error:"invalid"},400);
      const r=await store<Stored|null>({op:"supportInbox",mode:"detail",id,...auth});
      if(!r?.messageBox) {
        const can=await store({op:"supportInbox",mode:"access",...auth});
        return can?json({error:"missing"},404):json({error:"forbidden"},403);
      }
      const data=open<{message:string;truncated:boolean}>("support-message:"+r.id,r.messageBox);
      return json({ticket:{...unpack(r),...data}});
    }
    const after=query.get("after");
    if(after!==null&&(!/^[1-9]\d{0,15}$/.test(after)||!Number.isSafeInteger(Number(after))))return json({error:"invalid"},400);
    const page=await store<{results:Stored[]}|null>({op:"supportInbox",mode:"list",...auth,...(after?{after:Number(after)}:{})});
    if(!page)return json({error:"forbidden"},403);
    const rows=page.results.slice(0,25);
    return json({tickets:rows.map(unpack),next:page.results.length>25?String(rows.at(-1)!.seq):null});
  } catch {return json({error:"service"},503);}
}
export async function PATCH(req:NextRequest) {
  if(req.headers.get("origin")!==(process.env.VERCEL?origin:req.nextUrl.origin)||
    (req.headers.has("sec-fetch-site")&&req.headers.get("sec-fetch-site")!=="same-origin"))return json({error:"origin"},403);
  try {
    const {ctx:auth,limited}=await adminGate(req,"admin-write");
    if(limited)return json({error:"limit"},429);
    if(!auth)return json({error:"forbidden"},403);
    const raw=await supportBody(req,2048);
    if(!raw)return json({error:"invalid"},400);
    const x=JSON.parse(raw.toString());
    if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).length!==2)return json({error:"invalid"},400);
    const args=typeof x.staffHandle==="string"&&supportHandle.test(x.staffHandle)&&typeof x.enabled==="boolean"
      ? {mode:"grant" as const,staffHandle:x.staffHandle,enabled:x.enabled}
      : typeof x.id==="string"&&supportId.test(x.id)&&supportStatuses.includes(x.status as SupportStatus)
      ? {mode:"status" as const,id:x.id,status:x.status as SupportStatus}:null;
    if(!args)return json({error:"invalid"},400);
    const done=await store({op:"supportInbox",...args,...auth});
    if(done)return json({ok:true});
    const allowed=await store({op:"supportInbox",mode:args.mode==="grant"?"team":"access",...auth});
    return allowed?json({error:"conflict"},409):json({error:"forbidden"},403);
  } catch(error){return error instanceof SyntaxError?json({error:"invalid"},400):json({error:"service"},503);}
}
