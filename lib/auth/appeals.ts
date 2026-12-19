import "server-only";
import type { NextRequest } from "next/server";
import { origin } from "./session";

export async function appealBody(req: NextRequest): Promise<Record<string,unknown> | null> {
  if(req.headers.get("origin") !== (process.env.VERCEL ? origin : req.nextUrl.origin) ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin"))
    return null;
  const reader = req.body?.getReader();
  if (!reader || Number(req.headers.get("content-length")) > 8192) return null;
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8192) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch { return null; }
}
