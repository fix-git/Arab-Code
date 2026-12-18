import { NextRequest } from "next/server";
import { currentUser, json, origin, throttle } from "../../../lib/auth/session";
import { listComments, mutate } from "../../../lib/portal";
export async function GET(req: NextRequest) {
  try {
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
    const user = await currentUser();
    if (!user) return json({ error: "session" }, 401);
    if (input.type === "mark") {
      const result = await mutate(user.id, input);
      if (result && typeof result === "object" && "limited" in result)
        return json({ error: "limit" }, 429);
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
    const result = await mutate(user.id, input);
    return result ? json(result) : json({ error: "conflict" }, 409);
  } catch (e) {
    return e instanceof SyntaxError || e instanceof RangeError
      ? json({ error: "invalid" }, 400)
      : json({ error: "service" }, 503);
  }
}
