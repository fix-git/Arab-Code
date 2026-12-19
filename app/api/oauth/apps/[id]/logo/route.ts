import { randomBytes } from "node:crypto";
import { after, type NextRequest } from "next/server";
import sharp from "sharp";
import { key, localOAuthPost, oauthEnabled } from "../../../../../../lib/auth/oauth-provider";
import { currentUser, json, sessionDigest, throttle } from "../../../../../../lib/auth/session";
import { store } from "../../../../../../lib/auth/store";
import { drainImages } from "../../../../../../lib/profile-images";
import { putPhoto, removePhoto } from "../../../../../../lib/supabase-profile-media";

export const runtime = "nodejs";
const inputLimit = 1024 * 1024;
const accepted = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const scheduleCleanup = () => after(async () => {
  try { await drainImages(); } catch { /* The existing durable queue retries. */ }
});

async function logoBytes(req: NextRequest): Promise<Buffer | 413 | 415> {
  const reader = req.body?.getReader();
  if (!reader || !accepted.has(req.headers.get("content-type") || "")) {
    await reader?.cancel();
    return 415;
  }
  if (Number(req.headers.get("content-length")) > inputLimit) {
    await reader.cancel();
    return 413;
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > inputLimit) { await reader.cancel(); return 413; }
    chunks.push(value);
  }
  try {
    const img = sharp(Buffer.concat(chunks), { limitInputPixels: 12_000_000, failOn: "warning" });
    const m = await img.metadata();
    if (!m.format || !accepted.has("image/" + m.format)) return 415;
    return await img.rotate().resize(256, 256, { fit: "contain", background: "#00000000" }).webp({ quality: 82 }).toBuffer();
  } catch { return 415; }
}

async function change(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!oauthEnabled()) return json({ error: "not_found" }, 404);
  if (!localOAuthPost(req)) return json({ error: "forbidden" }, 403);
  const { id } = await params;
  if (!key.test(id)) return json({ error: "not_found" }, 404);
  try {
    const session = await sessionDigest(), user = session && await currentUser();
    if (!user || !session || !user.verified || user.id.startsWith("agent:")) return json({ error: "forbidden" }, 403);
    if (await throttle(req, "oauth-logo", 18, user.id) || await throttle(req, "oauth-logo-ip", 120))
      return json({ error: "rate_limited" }, 429);
    if (!await store({ op: "oauthOwnsApp", session, client: id })) return json({ error: "not_found" }, 404);
    const bytes = req.method === "PUT" ? await logoBytes(req) : null;
    if (typeof bytes === "number") return json({ error: bytes === 413 ? "size" : "format" }, bytes);
    const image = bytes ? randomBytes(24).toString("base64url") : null;
    if (image && bytes) {
      try { await putPhoto(image, bytes); }
      catch {
        await removePhoto(image).catch(() => {});
        return json({ error: "temporarily_unavailable" }, 503);
      }
    }
    // A new permanent reference replaces the old one atomically. Never delete
    // the newly uploaded object after an ambiguous (possibly committed) DB timeout.
    const changed = await store({ op: "oauthSetLogo", session, client: id, image });
    if (!changed) {
      if (image) await removePhoto(image).catch(() => {});
      return json({ error: "not_found" }, 404);
    }
    scheduleCleanup();
    return json({ logo: image });
  } catch { return json({ error: "temporarily_unavailable" }, 503); }
}
export { change as PUT, change as DELETE };
