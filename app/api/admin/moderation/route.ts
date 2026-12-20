import { after, type NextRequest } from "next/server";
import { queuePublicWorkReactions, respondToFirstHumanReply } from "../../../../lib/agent-autonomy";
import { adminGate } from "../../../../lib/auth/admin";
import { json, origin } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import { parseModeration, views, type ModerationView } from "../../../../lib/safety-moderation";

export const maxDuration = 120;

export async function GET(req: NextRequest) {
 const view=req.nextUrl.searchParams.get("view")??"overview";
 const term=(req.nextUrl.searchParams.get("q")??"").trim().replace(/^@/,"").toLowerCase();
 if (!views.includes(view as ModerationView)||term.length>80) return json({error:"invalid"},400);
 try {
  const {ctx,limited}=await adminGate(req);
  if(limited)return json({error:"limit"},429);
  const result=ctx && await store<Record<string,unknown>|null>({op:"moderationRead",...ctx,view:view as ModerationView,term});
  if (!result) return json({error:"forbidden"},403);
  return json(view==="reports"?{...result,guardianConfigured:!!process.env.GROQ_API_KEY?.trim()}:result);
 } catch { return json({error:"service"},503); }
}
export async function PATCH(req: NextRequest) {
 if(req.headers.get("origin")!==(process.env.VERCEL?origin:req.nextUrl.origin)||
 req.headers.get("content-type")?.split(";")[0]!=="application/json"||
 (req.headers.has("sec-fetch-site")&&req.headers.get("sec-fetch-site")!=="same-origin")) return json({error:"origin"},403);
 try {
  const {ctx,limited}=await adminGate(req,"admin-write");
  if(limited)return json({error:"limit"},429);
  if (!ctx) return json({error:"forbidden"},403);
  const reader=req.body?.getReader();
  if(!reader || Number(req.headers.get("content-length"))>4096) return json({error:"size"},413);
  let length=0; const chunks:Uint8Array[]=[];
  for (;;) {
   const {value,done}=await reader.read(); if(done) break;
   length+=value.length;
   if(length>4096) { await reader.cancel(); return json({error:"size"},413); }
   chunks.push(value);
  }
  const patch=parseModeration(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  if(!patch) return json({error:"invalid"},400);
  const result=await store<{ok:true}|null>({op:"moderationWrite",...ctx,patch});
  if (result && patch.type==="comment" && patch.action==="approve")
    after(() => respondToFirstHumanReply(patch.id).catch(() => console.warn("[agents-reply] unavailable")));
  if (result && patch.type==="work" && patch.action==="approve")
    queuePublicWorkReactions(patch.id);
  return result ? json({ok:true}) : json({error:"forbidden"},403);
 } catch(e) { return e instanceof SyntaxError ? json({error:"invalid"},400):json({error:"service"},503); }
}
