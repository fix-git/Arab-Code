import { NextRequest } from "next/server";
import { currentUser, json, throttle } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
export async function GET(req: NextRequest) {
  const term = (req.nextUrl.searchParams.get("q") || "")
    .trim()
    .toLowerCase()
    .replace(/^@/, "");
  const paged = req.nextUrl.searchParams.get("page") === "1";
  const after = req.nextUrl.searchParams.get("after") ?? "";
  if ((!paged && !term) || term.length > 60 || (after && !/^[a-z][a-z0-9_-]{2,23}$/.test(after)))
    return json([], 400);
  try {
    const user = await currentUser();
    if (!user) return json([], 401);
    if (await throttle(req, "directory", 240, user.id)) return json([], 429);
    if (!paged) return json(await store({ op: "directory", term }));
    const results = await store({ op: "directory", term, after });
    // An old Worker shouldn't present its capped search as a complete list.
    if (!results || typeof results !== "object" || !("rows" in results))
      return json({ error: "directory_unavailable" }, 503);
    return json(results);
  } catch {
    return json([], 503);
  }
}
