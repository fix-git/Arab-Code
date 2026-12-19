import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { adminContext } from "../../../../lib/auth/admin";
import { index, open, seal } from "../../../../lib/auth/crypto";
import { decodeUser, json, origin, throttle, type Row } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";

import { supportAddress } from "../../../../lib/support-mail";

export const maxDuration = 45;
const knownSenderDomain = "mail.arabcode.bmg-inc.web.id";
const batchLimit = 100;
const purpose = "admin-service-mail-v2";
const alertsFooter = `هذا العنوان لا يستقبل الردود. للمساعدة، أرسل رسالة جديدة إلى ${supportAddress}.\nThis address does not accept replies. For support, send a new email to ${supportAddress}.`;
const handle = /^[a-z][a-z0-9_-]{2,23}$/;
const address = /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u;
type Sender = {id:string; label:string; from:string; noReply?:boolean};
type Filters = {scope:"selected"|"all"; handles:string[]};
type Draft = Filters & { sender: string; senderFrom:string; subject:string; message:string; expires:number; id:string; session:string; audience:string };
type AdminContext = NonNullable<Awaited<ReturnType<typeof adminContext>>>;

function senders(): Sender[] {
  const builtin: Sender = {id:"arab-code",label:"Arab Code Alerts",from:"alerts@" + knownSenderDomain,noReply:true};
  try {
    const list: unknown = JSON.parse(process.env.ARAB_ADMIN_MAIL_SENDERS || "[]");
    return [builtin, ...(Array.isArray(list) ? list.filter((x): x is Sender =>
      !!x && /^[a-z0-9-]{1,32}$/.test(x.id) && x.id !== builtin.id &&
      typeof x.label === "string" && /^[\p{L}\p{N} ._-]{1,40}$/u.test(x.label) &&
      typeof x.from === "string" && /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]+$/i.test(x.from) &&
      ![builtin.from, "no-reply@" + knownSenderDomain].includes(x.from.toLowerCase()))
      .map(({id,label,from})=>({id,label,from})) : [])];
  } catch { return [builtin]; }
}

async function staff() {
  const ctx = await adminContext();
  if (!ctx) return null;
  const actor = await store<{role:string}|null>({ op:"adminAccess", ...ctx });
  return actor?.role === "owner" || actor?.role === "moderator" ? ctx : null;
}

async function recipients(ctx: AdminContext, f: Filters) {
  const page = await store<{rows:Row[]}|null>({op:"adminMailRecipients",...ctx,scope:f.scope,handles:f.handles});
  if (!page) return null;
  if (page.rows.length > 200) return {emails:[], tooMany:true};
  const set = new Set<string>();
  for (const row of page.rows) {
    try {
      const value = decodeUser(row)?.email?.trim().toLowerCase();
      if (value && value.length <= 254 && address.test(value) && row.email_verified === 1) set.add(value);
    } catch { /* Skip unreadable legacy records without exposing them. */ }
  }
  return {emails:[...set].sort(), tooMany:set.size > batchLimit};
}
const signature = (emails: string[]) => index("admin-mail-recipient-set", JSON.stringify(emails));

export async function GET(req: NextRequest) {
  try {
    const ctx = await staff();
    if (!ctx) return json({error:"forbidden"},403);
    if (await throttle(req, "admin-mail", 30, ctx.hash)) return json({error:"limit"},429);
    return json({senders:senders()});
  } catch { return json({error:"service"},503); }
}

export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== (process.env.VERCEL ? origin : req.nextUrl.origin) ||
      !/^application\/json(?:;|$)/i.test(req.headers.get("content-type") || "") ||
      (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin"))
    return json({error:"origin"},403);
  try {
    const ctx = await staff();
    if (!ctx) return json({error:"forbidden"},403);
    if (await throttle(req, "admin-mail", 30, ctx.hash)) return json({error:"limit"},429);
    const reader = req.body?.getReader();
    if (!reader || Number(req.headers.get("content-length")) > 27000) return json({error:"size"},413);
    let size=0;
    const parts:Uint8Array[]=[];
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 27000) { await reader.cancel(); return json({error:"size"},413); }
      parts.push(value);
    }
    const input = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (!input || typeof input !== "object" || Array.isArray(input)) return json({error:"invalid"},400);
    if (input.action === "preview") {
      if (await throttle(req,"admin-mail-preview",30,ctx.hash)) return json({error:"limit"},429);
      const sender = senders().find(x=>x.id===input.sender);
      const list:unknown = input.handles;
      const subject = typeof input.subject === "string" ? input.subject.trim() : "";
      const message = typeof input.message === "string" ? input.message.trim() : "";
      if (!sender || !subject || subject.length > 120 || /\p{Cc}/u.test(subject) || !message ||
          message.length > 4000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message) ||
          (input.scope!=="all" && input.scope!=="selected") || !Array.isArray(list) || list.length>100 ||
          list.some(s=>typeof s!=="string"||!handle.test(s)) ||
          (input.scope==="selected" && !list.length)) return json({error:"invalid"},400);
      const f:Filters = {scope:input.scope,handles:input.scope==="all"?[]:[...new Set(list as string[])]};
      const result = await recipients(ctx,f);
      if (!result) return json({error:"forbidden"},403);
      if (result.tooMany) return json({error:"audience_too_large",limit:batchLimit},422);
      const finalMessage = sender.noReply ? message + "\n\n" + alertsFooter : message;
      const token = seal(purpose,{...f,sender:sender.id,senderFrom:sender.label+" <"+sender.from+">",subject,message:finalMessage,expires:Date.now()+15*60_000,
        id:randomUUID(),session:ctx.hash,audience:signature(result.emails)} satisfies Draft);
      return json({token,sender,subject,message:finalMessage,count:result.emails.length,eligible:result.emails.length});
    }
    if (input.action !== "send" || typeof input.token !== "string" ||
        !/^[A-Za-z0-9_-]{60,24000}$/.test(input.token)) return json({error:"invalid"},400);
    let draft:Draft;
    try { draft=open<Draft>(purpose,input.token); }
    catch { return json({error:"stale"},409); }
    if (draft.session !== ctx.hash || Date.now() > draft.expires) return json({error:"stale"},409);
    const sender = senders().find(x=>x.id===draft.sender);
    const audience = await recipients(ctx,draft);
    if (!audience) return json({error:"forbidden"},403);
    if (!audience.emails.length || audience.tooMany || !sender || draft.senderFrom!==sender.label+" <"+sender.from+">" || draft.audience!==signature(audience.emails))
      return json({error:"stale"},409);
    if (await throttle(req,"admin-mail-send",7,ctx.hash)) return json({error:"limit"},429);
    const key = process.env.ARAB_RESEND_API_KEY;
    if (!key) return json({error:"not_configured"},503);
    const rsp=await fetch("https://api.resend.com/emails/batch",{
      method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(17000),
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"arab-admin/"+draft.id},
      body:JSON.stringify(audience.emails.map(to=>({from:draft.senderFrom,to:[to],subject:draft.subject,text:draft.message}))),
    });
    if (rsp.status===429) return json({error:"provider_limit"},429);
    const data=await rsp.json().catch(()=>null);
    if (!rsp.ok || !Array.isArray(data?.data)) return json({error:"provider"},503);
    const sent=data.data.filter((x:unknown)=>!!x && typeof x === "object" && "id" in x && typeof x.id==="string").length;
    return json({sent,failed:Math.max(0,audience.emails.length-sent)});
  } catch(e) { return e instanceof SyntaxError ? json({error:"invalid"},400) : json({error:"service"},503); }
}
