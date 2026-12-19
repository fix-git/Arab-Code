import type { NextRequest } from "next/server";
import { json, sessionDigest, throttle } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";

const handlePattern = /^[a-z][a-z0-9_-]{2,23}$/;
type Person = { handle: string; name: string; avatar: string | null; following?: boolean };
type Page = { people: Person[]; nextAfter: string | null };
type Failure = { error: "invalid" | "private_following" | "profile_not_found" };

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const handle = (params.get("handle") ?? "").toLowerCase();
  const kind = params.get("kind");
  const search = params.get("q") ?? "";
  const term = search.trim().replace(/^@/, "");
  const max = params.get("limit") ?? "20";
  const cursor = params.get("cursor") ?? "";
  if (!handlePattern.test(handle) || (kind !== "followers" && kind !== "following") ||
      search.length > 80 || /\p{Cc}/u.test(search) ||
      !/^[1-9][0-9]?$/.test(max) || Number(max) > 40 ||
      (cursor && !/^[a-zA-Z0-9_-]{4,32}$/.test(cursor)))
    return json({ error: "invalid" }, 400);

  const after = cursor ? Buffer.from(cursor, "base64url").toString("ascii") : "";
  if (cursor && (!handlePattern.test(after) || Buffer.from(after, "ascii").toString("base64url") !== cursor))
    return json({ error: "invalid" }, 400);
  try {
    if (await throttle(req, "follows-read", 120))
      return json({ error: "limit" }, 429);
    const result = await store<Page | Failure>({
      op: "followList", hash: (await sessionDigest()) || "", handle, kind, term, after, limit: Number(max),
    });
    if ("error" in result) {
      const status = result.error === "private_following" ? 403 : result.error === "profile_not_found" ? 404 : 400;
      return json(result, status);
    }
    const nextCursor = result.nextAfter ? Buffer.from(result.nextAfter, "ascii").toString("base64url") : null;
    return json({ people: result.people, nextCursor });
  } catch {
    return json({ error: "service" }, 503);
  }
}
