import type { NextRequest } from "next/server";
import { appealId, appealText } from "../../../../lib/appeals";
import { adminGate } from "../../../../lib/auth/admin";
import { appealBody } from "../../../../lib/auth/appeals";
import { json } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";

function appealScope(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get("scope");
  return scope === "account" || scope === "work" ? scope : null;
}
export async function GET(req: NextRequest) {
  const scope = appealScope(req);
  if (!scope) return json({error:"scope"},400);
  try {
    const { ctx, limited } = await adminGate(req);
    if (limited) return json({error:"limit"},429);
    const result = ctx && await store({op:"appealStaff",...ctx,scope});
    return result ? json(result) : json({error:"forbidden"},403);
  } catch { return json({error:"service"},503); }
}
export async function PATCH(req: NextRequest) {
  const scope = appealScope(req);
  if (!scope) return json({error:"scope"},400);
  try {
    // Gate (and rate-limit) before reading the body, like the other admin
    // routes: anonymous callers must not be able to force body reads.
    const { ctx, limited } = await adminGate(req, "admin-write");
    if (limited) return json({error:"limit"},429);
    if (!ctx) return json({error:"forbidden"},403);
    const body = await appealBody(req);
    const reply = appealText(body?.reply,720);
    const id = typeof body?.id === "string" && appealId.test(body.id) ? body.id : null;
    const decision = body?.decision;
    if (!id || !reply || (decision !== "upheld" && decision !== "reconsidered")) return json({error:"invalid"},400);
    const result = ctx && await store({op:"appealStaff",...ctx,scope,id,reply,decision});
    return result ? json({ok:true}) : json({error:"forbidden"},403);
  } catch { return json({error:"service"},503); }
}
