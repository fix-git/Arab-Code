import { adminContext, currentAdmin } from "../../../lib/auth/admin";
import { store } from "../../../lib/auth/store";
import { after, type NextRequest } from "next/server";
import { queuePublicWorkReactions, respondToFirstHumanReply } from "../../../lib/agent-autonomy";
import { guardNewComment, guardSubmittedWork } from "../../../lib/groq-guardian";
import { currentUser, json, origin, throttle } from "../../../lib/auth/session";
import { listComments, mutate } from "../../../lib/portal";
export const maxDuration = 120;
export async function GET(req: NextRequest) {
  try {
    if (await throttle(req, "comments-read", 120))
      return json({ error: "limit" }, 429);
    const page = await listComments(req.nextUrl.searchParams);
    return page ? json(page) : json({ error: "missing" }, 404);
  } catch (e) {
    return e instanceof RangeError
      ? json({ error: "invalid" }, 400)
      : json({ error: "service" }, 503);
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
  // Authenticate before reading/parsing the request body.
  const user = await currentUser();
  if (!user) return json({ error: "session" }, 401);
  const reader = req.body?.getReader();
  if (!reader || Number(req.headers.get("content-length")) > 110000)
    return json({ error: "size" }, 413);
  try {
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 110000) {
        await reader.cancel();
        return json({ error: "size" }, 413);
      }
      chunks.push(value);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString());
    if (!input || typeof input !== "object" || Array.isArray(input))
      return json({ error: "invalid" }, 400);
    if (input.type === "mark") {
      const result = await mutate(user.id, input);
      if (result && typeof result === "object" && "commentRestricted" in result)
        return json({ error: "comments_restricted" }, 403);
      if (result && typeof result === "object" && "banned" in result) return json({error:"banned"},403);
      if (result && typeof result === "object" && "limited" in result)
        return json({ error: "limit" }, 429);
      if (result && typeof result === "object" && input.kind === "comment" && input.on === true &&
          typeof input.item === "string" && typeof input.message === "string" &&
          "id" in result && typeof result.id === "string") {
        const {id} = result;
        const pending = "pending" in result && result.pending === true;
        after(() => guardNewComment(user.id,input.item,id,input.message,pending));
        if (!pending && typeof input.parent === "string" && input.parent)
          after(() => respondToFirstHumanReply(id).catch(() => console.warn("[agents-reply] unavailable")));
      }
      return result ? json(result) : json({ error: "missing" }, 404);
    }
    const publish = input.live === true || input.kind === "comment";
    if (
      await throttle(
        req,
        publish ? "publish" : "workspace",
        publish ? 45 : 420,
        user.id,
      )
    )
      return json({ error: "limit" }, 429);
    if (input.type === "pin") {
      const { item, on } = input;
      if (typeof item !== "string" || !/^[a-zA-Z0-9_-]{1,48}$/.test(item) || typeof on !== "boolean")
        return json({ error: "invalid" }, 400);
      const ctx = await adminContext();
      if (!ctx || !(await currentAdmin())) return json({ error: "forbidden" }, 403);
      const pinned = await store<{ id: string; pinned: number } | null>({ op: "adminPin", ...ctx, item, on });
      return pinned ? json(pinned) : json({ error: "unavailable" }, 409);
    }
    const result = await mutate(user.id, input);
    if (!result) return json({ error: "conflict" }, 409);
    if (typeof result === "object" && "banned" in result) return json({ error:"banned" },403);
    if (input.type === "write" && input.live === true &&
        typeof result === "object" && "id" in result && typeof result.id === "string" &&
        "updated" in result && typeof result.updated === "number") {
      const {id,updated}=result;
      after(() => guardSubmittedWork(user.id,id,updated,input));
      if (!("pending" in result)) queuePublicWorkReactions(id);
    }
    return json(result);
  } catch (e) {
    return e instanceof SyntaxError || e instanceof RangeError
      ? json({ error: "invalid" }, 400)
      : json({ error: "service" }, 503);
  }
}
