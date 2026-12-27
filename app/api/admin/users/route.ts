import type { NextRequest } from "next/server";
import { adminGate, type AdminMutation, type AdminPerson, type AdminRole } from "../../../../lib/auth/admin";
import { json, origin } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";

export async function GET(req: NextRequest) {
  const term = (req.nextUrl.searchParams.get("q") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (term.length > 80 || /\p{Cc}/u.test(term)) return json({ error: "invalid" }, 400);
  try {
    const { ctx, limited } = await adminGate(req);
    if (limited) return json({ error: "limit" }, 429);
    const params=req.nextUrl.searchParams;
    const center=params.get("center")||"";
    const skip=Number(params.get("skip")||0);
    if(!Number.isSafeInteger(skip)||skip<0||skip>1000000)return json({error:"invalid"},400);
    const group=(params.get("group")||"").slice(0,16),state=(params.get("state")||"").slice(0,16);
    const reverse=params.get("reverse")==="1";
    const page = ctx && await store<{ role: AdminRole; people: AdminPerson[] } | null>({ op: "adminSearch", ...ctx, term, center, group, state, reverse, skip });
    return page ? json(page) : json({ error: "forbidden" }, 403);
  } catch {
    return json({ error: "service" }, 503);
  }
}

export async function PATCH(req: NextRequest) {
  const site = process.env.VERCEL ? origin : req.nextUrl.origin;
  if (req.headers.get("origin") !== site || req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin"))
    return json({ error: "origin" }, 403);
  try {
    const { ctx, limited } = await adminGate(req, "admin-write");
    if (limited) return json({ error: "limit" }, 429);
    if (!ctx) return json({ error: "forbidden" }, 403);
    const reader = req.body?.getReader();
    if (!reader || Number(req.headers.get("content-length")) > 1024) return json({ error: "size" }, 413);
    const parts: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 1024) {
        await reader.cancel();
        return json({ error: "size" }, 413);
      }
      parts.push(value);
    }
    const input: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== 2 ||
        !("handle" in input) || typeof input.handle !== "string" || !/^[a-z][a-z0-9_-]{2,23}$/.test(input.handle))
      return json({ error: "invalid" }, 400);
    let patch: AdminMutation;
    if ("role" in input && (input.role === "moderator" || input.role === "member")) patch = { role: input.role };
    else if ("verification" in input && (input.verification === "none" || input.verification === "standard" || input.verification === "pro")) patch = { verification: input.verification };
    else return json({ error: "invalid" }, 400);
    const result = await store<{ ok: true } | { error: "forbidden" | "missing" | "target_email_unverified" }>({ op: "adminUpdate", ...ctx, handle: input.handle, patch });
    return "ok" in result ? json(result) : json(result, result.error === "missing" ? 404 : result.error === "target_email_unverified" ? 409 : 403);
  } catch (error) {
    return error instanceof SyntaxError ? json({ error: "invalid" }, 400) : json({ error: "service" }, 503);
  }
}
