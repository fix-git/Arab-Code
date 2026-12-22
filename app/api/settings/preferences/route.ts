import type { NextRequest } from "next/server";
import { json, origin, sessionDigest, throttle } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import { parseMemberSettingsPatch, type MemberSettings } from "../../../../lib/member-settings";

export async function GET(req: NextRequest) {
  try {
    const hash = await sessionDigest();
    if (!hash) return json({ error: "session" }, 401);
    if (await throttle(req, "preferences-read", 120, hash)) return json({ error: "limit" }, 429);
    const settings = await store<MemberSettings | null>({ op: "memberSettings", hash });
    return settings ? json(settings) : json({ error: "session" }, 401);
  } catch {
    return json({ error: "service" }, 503);
  }
}

export async function PATCH(req: NextRequest) {
  if (req.headers.get("origin") !== (process.env.VERCEL ? origin : req.nextUrl.origin) ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin"))
    return json({ error: "origin" }, 403);
  try {
    const hash = await sessionDigest();
    if (!hash) return json({ error: "session" }, 401);
    if (await throttle(req, "preferences-write", 60, hash)) return json({ error: "limit" }, 429);
    const reader = req.body?.getReader();
    if (!reader || Number(req.headers.get("content-length")) > 1024)
      return json({ error: "size" }, 413);
    let size = 0;
    const parts: Uint8Array[] = [];
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1024) {
        await reader.cancel();
        return json({ error: "size" }, 413);
      }
      parts.push(value);
    }
    const patch = parseMemberSettingsPatch(JSON.parse(Buffer.concat(parts).toString("utf8")));
    if (!patch) return json({ error: "invalid" }, 400);
    const settings = await store<MemberSettings | null>({ op: "memberSettings", hash, patch });
    return settings ? json(settings) : json({ error: "session" }, 401);
  } catch (error) {
    return error instanceof SyntaxError ? json({ error: "invalid" }, 400) : json({ error: "service" }, 503);
  }
}
