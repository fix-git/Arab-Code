import type { NextRequest } from "next/server";
import { json, sessionDigest, throttle } from "../../../lib/auth/session";
import { store } from "../../../lib/auth/store";
import { exploreCriteria, type ExplorePage } from "../../../lib/explore";

export async function GET(req: NextRequest) {
  try {
    const hash = await sessionDigest();
    if (!hash) return json({ error: "session" }, 401);
    const params = req.nextUrl.searchParams;
    const input = exploreCriteria(params.get("q") ?? "", params.get("kind") ?? "all",
      params.get("sort") ?? "new", params.get("after") ?? "");
    if (!input) return json({ error: "query" }, 400);
    if (await throttle(req, "explore-read", 180)) return json({ error: "limit" }, 429);
    const page = await store<ExplorePage | null>({ op: "publicExplorePage", hash, ...input });
    return page ? json(page) : json({ error: "session" }, 401);
  } catch {
    return json({ error: "service" }, 503);
  }
}
