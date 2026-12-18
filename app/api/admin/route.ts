import { NextRequest } from "next/server";
import { adminStatus } from "../../../lib/admin";
import { currentUser, json, origin, throttle } from "../../../lib/auth/session";
import { store } from "../../../lib/auth/store";
import type { Command } from "../../../db/worker";
import { keyPattern } from "../../../lib/portal";

export const runtime = "nodejs";
type AdminAction = Extract<Command, { op: "admin" }>["action"];
const handlePattern = /^[a-z][a-z0-9_-]{2,23}$/;

function parseAction(data: Record<string, unknown>): AdminAction | null {
  const handle = typeof data.handle === "string" ? data.handle : "";
  const item = typeof data.item === "string" ? data.item : "";
  const key = typeof data.key === "string" ? data.key : "";
  switch (data.type) {
    case "overview":
      return { type: "overview" };
    case "verify":
      return handlePattern.test(handle) && typeof data.on === "boolean"
        ? { type: "verify", handle, on: data.on }
        : null;
    case "setRole":
      return handlePattern.test(handle) && typeof data.admin === "boolean"
        ? { type: "setRole", handle, admin: data.admin }
        : null;
    case "setLive":
      return keyPattern.test(item) && typeof data.live === "boolean"
        ? { type: "setLive", item, live: data.live }
        : null;
    case "deleteWork":
      return keyPattern.test(item) ? { type: "deleteWork", item } : null;
    case "deleteComment":
      return keyPattern.test(key) ? { type: "deleteComment", key } : null;
    case "deleteUser":
      return handlePattern.test(handle) ? { type: "deleteUser", handle } : null;
    case "announce": {
      const title = typeof data.title === "string" ? data.title.trim() : "";
      const summary =
        typeof data.summary === "string" ? data.summary.trim() : "";
      return title &&
        summary &&
        title.length <= 86 &&
        summary.length <= 1600 &&
        !title.includes("\0") &&
        !summary.includes("\0")
        ? { type: "announce", title, summary }
        : null;
    }
    default:
      return null;
  }
}

export async function POST(req: NextRequest) {
  const site = process.env.VERCEL ? origin : req.nextUrl.origin;
  if (
    req.headers.get("origin") !== site ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    (req.headers.has("sec-fetch-site") &&
      req.headers.get("sec-fetch-site") !== "same-origin")
  )
    return json({ error: "origin" }, 403);
  if (!req.body || Number(req.headers.get("content-length")) > 4096)
    return json({ error: "size" }, 413);
  let data: unknown;
  try {
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return json({ error: "size" }, 413);
      }
      chunks.push(value);
    }
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return json({ error: "invalid" }, 400);
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    return json({ error: "invalid" }, 400);
  try {
    const user = await currentUser();
    if (!user) return json({ error: "session" }, 401);
    const status = await adminStatus().catch(() => null);
    if (!status?.admin) return json({ error: "forbidden" }, 403);
    if (await throttle(req, "admin", 60, user.id))
      return json({ error: "limit" }, 429);
    const action = parseAction(data as Record<string, unknown>);
    if (!action) return json({ error: "invalid" }, 400);
    // Role management and account deletion belong to the owner alone.
    if (
      (action.type === "setRole" || action.type === "deleteUser") &&
      !status.owner
    )
      return json({ error: "forbidden" }, 403);
    const result = await store<Record<string, unknown> | null>({
      op: "admin",
      uid: user.id,
      action,
    });
    if (result?.error === "forbidden") return json({ error: "forbidden" }, 403);
    if (result?.error === "seed_admin")
      return json({ error: "seed_admin" }, 400);
    if (result?.error === "protected")
      return json({ error: "protected" }, 400);
    if (!result) return json({ error: "missing" }, 404);
    return json(result);
  } catch {
    return json({ error: "service" }, 503);
  }
}
