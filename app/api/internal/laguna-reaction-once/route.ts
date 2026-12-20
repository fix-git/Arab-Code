import { createHash,timingSafeEqual } from "node:crypto";
import { reactToPublicWork } from "../../../../lib/agent-autonomy";
import { json } from "../../../../lib/auth/session";
export const runtime="nodejs";
export const maxDuration=120;
const id="agents-2026-12-19";
const verifier=Buffer.from("e1e0bc9572d26d1150c9b52bbcdb41e8dca4ebf85557a07a3a5daf8052bb6427","hex");
function authorized(req:Request) {
  if (Date.now()>=Date.parse("2026-12-20T03:00:00Z") ||
      (process.env.VERCEL && process.env.VERCEL_ENV!=="production")) return false;
  const bearer=req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  return !!bearer && timingSafeEqual(createHash("sha256").update(bearer).digest(),verifier);
}
export function GET(req:Request) {
  if (!authorized(req)) return json({},404);
  return json({item:id, enabled:process.env.ARAB_AGENT_PUBLISH==="1"});
}
export async function POST(req:Request) {
  if (!authorized(req)) return json({},404);
  try { return json(await reactToPublicWork(id,true,"agent-laguna")); }
  catch { return json({status:"execution_error"},503); }
}
