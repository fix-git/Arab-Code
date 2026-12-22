import type { NextRequest } from "next/server";
import { appealId, appealText } from "../../../../lib/appeals";
import { appealBody } from "../../../../lib/auth/appeals";
import { appealProof, json, throttle } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";

export async function GET(req: NextRequest) {
  try {
    const proof = await appealProof();
    if (!proof) return json({error:"session"},401);
    if (await throttle(req,"appeal-read",120,proof.hash)) return json({error:"limit"},429);
    const result = await store({ op:"appealMine", ...proof });
    return result ? json(result) : json({error:"session"},401);
  } catch { return json({error:"service"},503); }
}
export async function POST(req: NextRequest) {
  try {
    // Authenticate and rate-limit before reading the body, so anonymous
    // callers cannot force body reads (appealBody still enforces Origin).
    const proof = await appealProof();
    if (!proof) return json({error:"session"},401);
    if (await throttle(req,"appeal-file",12,proof.hash)) return json({error:"limit"},429);
    const body = await appealBody(req);
    const message = appealText(body?.message,1200);
    const id = typeof body?.id === "string" && appealId.test(body.id) ? body.id : null;
    if (!id || !message) return json({error:"invalid"},400);
    const result = await store({ op:"appealMine", ...proof, id, message });
    return result ? json({ok:true}) : json({error:"unavailable"},409);
  } catch { return json({error:"service"},503); }
}
