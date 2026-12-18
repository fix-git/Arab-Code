import { NextRequest, after } from "next/server";
import {
  currentUser,
  json,
  origin,
  throttle,
} from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import {
  drainImages,
  maxImageBytes,
  normalizeImage,
  uploadImage,
} from "../../../../lib/profile-images";

export const maxDuration = 60;
async function change(req: NextRequest) {
  const site = process.env.VERCEL ? origin : req.nextUrl.origin;
  if (
    req.headers.get("origin") !== site ||
    (req.headers.has("sec-fetch-site") &&
      req.headers.get("sec-fetch-site") !== "same-origin")
  )
    return json({ error: "origin" }, 403);
  const slot = req.nextUrl.searchParams.get("slot");
  const previous = req.headers.get("x-previous-image") || "";
  if (
    (slot !== "avatar" && slot !== "cover") ||
    previous.length > 512 ||
    (!previous && req.method === "DELETE")
  )
    return json({ error: "input" }, 400);
  try {
    const user = await currentUser();
    if (!user) return json({ error: "session" }, 401);
    if (
      (await throttle(req, "media", 20, user.id)) ||
      (await throttle(req, "media-ip", 160))
    )
      return json({ error: "limit" }, 429);
    let next = { url: "", box: "" };
    if (req.method === "POST") {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(
          req.headers.get("content-type") || "",
        )
      )
        return json({ error: "format" }, 415);
      const reader = req.body?.getReader();
      if (!reader || Number(req.headers.get("content-length")) > maxImageBytes)
        return json({ error: "size" }, 413);
      let size = 0;
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > maxImageBytes) {
          await reader.cancel();
          return json({ error: "size" }, 413);
        }
        chunks.push(value);
      }
      next = await uploadImage(
        await normalizeImage(Buffer.concat(chunks), slot),
      );
    }
    let result;
    try {
      result = await store({
        op: "media",
        uid: user.id,
        slot,
        previous,
        ...next,
      });
    } finally {
      // A network timeout can occur after a successful write. Only queue an
      // abandoned upload when the database confirms it is not currently in use.
      if (!result && next.box) await store({ op: "orphan", ...next });
      after(async () => {
        try {
          await drainImages();
        } catch {
          console.warn("Image cleanup will retry");
        }
      });
    }
    if (!result) return json({ error: "conflict" }, 409);
    return json({ url: next.url });
  } catch (e) {
    return e instanceof RangeError
      ? json({ error: "format" }, 415)
      : json({ error: "service" }, 503);
  }
}
export { change as POST, change as DELETE };
