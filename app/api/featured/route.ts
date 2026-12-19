import type { NextRequest } from "next/server";
import { json, throttle } from "../../../lib/auth/session";
import { store } from "../../../lib/auth/store";
export async function GET(req: NextRequest) {
  try {
    if (await throttle(req, "featured-read", 120))
      return json({ error: "limit" }, 429);
    // Public, non-personal feed: short shared caching is safe here (never
    // cache private/session-scoped responses like this).
    return json(await store({ op: "featuredFeed" }), 200, {
      "Cache-Control": "public, max-age=30, s-maxage=30, stale-while-revalidate=60",
    });
  } catch {
    return json({ error: "service" }, 503);
  }
}
