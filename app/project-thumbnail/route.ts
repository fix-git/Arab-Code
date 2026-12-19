import type { NextRequest } from "next/server";
import { throttle } from "../../lib/auth/session";
import { store } from "../../lib/auth/store";
import type { Snapshot } from "../../lib/hub";
import { canShowThumbnail, projectThumbnail } from "../../lib/project-thumbnail";

const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": [
    "sandbox", "default-src 'none'", "script-src 'none'",
    "style-src 'unsafe-inline'", "img-src data:", "base-uri 'none'",
    "form-action 'none'", "frame-ancestors 'self'",
  ].join("; "),
  "X-Frame-Options": "SAMEORIGIN",
  "X-Content-Type-Options": "nosniff",
  "X-DNS-Prefetch-Control": "off",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};
const empty = "<!doctype html><title></title>";
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(id))
    return new Response(empty, { status: 404, headers });
  if (await throttle(request as NextRequest, "thumbnail-read", 60))
    return new Response(empty, { status: 429, headers: { ...headers, "Retry-After": "900" } });
  try {
    // Always read as a guest, even if the viewer owns the work. The store
    // returns public free source only; also verify kind and publication here.
    const data = await store<Snapshot>({
      op: "hub",
      uid: "",
      alias: "",
      action: { type: "list", item: id, person: "" },
    });
    const work = data.works.find((w) => w.id === id);
    if (!work || !canShowThumbnail(work))
      return new Response(empty, { status: 404, headers });
    const html = projectThumbnail(data.source);
    // No document is mounted for code-only works; the card keeps its cover.
    return new Response(html, { status: html ? 200 : 204, headers });
  } catch {
    return new Response(empty, { status: 503, headers });
  }
}
