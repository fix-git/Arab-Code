import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { currentUser, json, origin, sessionDigest, throttle } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import { recordHealth } from "../../../../lib/record-platform-health";
import { maxImageBytes, normalizeImage, removeLegacyPhoto, verifyLegacyPhotoGone } from "../../../../lib/profile-images";
import { photoId, photoPath } from "../../../../lib/profile-photo-path";
import { putPhoto, readPhoto, removePhoto, requirePhotoStorage } from "../../../../lib/supabase-profile-media";

export const maxDuration = 60;
type Journal = { uid: string; previous: string; previous_box: string; next: string; state: "uploading" | "removing" };

async function readUpload(req: NextRequest, slot: "avatar" | "cover") {
  if (!["image/jpeg", "image/png", "image/webp"].includes(req.headers.get("content-type") || ""))
    return 415;
  const reader = req.body?.getReader();
  if (!reader || Number(req.headers.get("content-length")) > maxImageBytes) return 413;
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxImageBytes) {
      await reader.cancel();
      return 413;
    }
    chunks.push(value);
  }
  return normalizeImage(Buffer.concat(chunks), slot);
}

async function change(req: NextRequest, metrics: { attempted: boolean }) {
  const site = process.env.VERCEL ? origin : req.nextUrl.origin;
  if (req.headers.get("origin") !== site ||
      (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin"))
    return json({ error: "origin" }, 403);
  const slot = req.nextUrl.searchParams.get("slot");
  const previous = req.headers.get("x-previous-image") || "";
  if ((slot !== "avatar" && slot !== "cover") || previous.length > 512 || (!previous && req.method === "DELETE"))
    return json({ error: "input" }, 400);

  try {
    const user = await currentUser();
    const hash = await sessionDigest();
    if (!user || !hash) return json({ error: "session" }, 401);
    if ((await throttle(req, "media", 20, user.id)) || (await throttle(req, "media-ip", 160)))
      return json({ error: "limit" }, 429);

    const bytes = req.method === "POST" ? await readUpload(req, slot) : null;
    if (typeof bytes === "number") return json({ error: bytes === 413 ? "size" : "format" }, bytes);
    metrics.attempted = true;
    requirePhotoStorage();
    const next = bytes ? photoPath(randomBytes(24).toString("base64url")) : "";
    const token = randomBytes(24).toString("base64url");
    const job = await store<Journal | null>({ op: "photoBegin", hash, slot, previous, next, token });
    if (!job) return json({ error: "conflict" }, 409);
    const action = (op: "photoStage" | "photoAbort" | "photoCommit") =>
      store<{ ok: number } | null>({ op, uid: job.uid, slot, token });
    const newId = photoId(job.next);
    const oldId = photoId(job.previous);

    if (job.state === "uploading") {
      if (job.next !== next) {
        // An abandoned upload never deleted the old photo. Confirm cleanup of
        // its staged object before releasing the lock and asking for a retry.
        if (newId) await removePhoto(newId);
        await action("photoAbort");
        return json({ error: "conflict" }, 409);
      }
      if (bytes && newId) {
        try {
          await putPhoto(newId, bytes);
        } catch {
          // A timeout may happen after Storage wrote it. Don't orphan it.
          await removePhoto(newId);
          await action("photoAbort");
          return json({ error: "host_unavailable" }, 503);
        }
      }
      if (!await action("photoStage")) return json({ error: "conflict" }, 409);
    } else if (newId && !await readPhoto(newId)) {
      // Don't delete the old file if the previously staged successor vanished.
      await action("photoAbort");
      return json({ error: "host_unavailable" }, 503);
    }

    if (oldId) await removePhoto(oldId);
    else if (job.previous && (!job.previous_box || !await removeLegacyPhoto(job.previous_box))) {
      // A definitive legacy refusal preserves the old reference.
      if (newId) await removePhoto(newId);
      await action("photoAbort");
      return json({ error: "delete_unavailable" }, 503);
    }
    if (!oldId && job.previous) await verifyLegacyPhotoGone(job.previous);
    // If a timeout occurs after removal, keep the durable journal. The next
    // attempt confirms absence again and finishes rather than losing the photo.
    if (!await action("photoCommit")) return json({ error: "conflict" }, 409);
    if (job.next !== next) return json({ error: "conflict" }, 409);
    return json({ url: job.next });
  } catch (e) {
    return e instanceof RangeError ? json({ error: "format" }, 415) : json({ error: "service" }, 503);
  }
}
async function trackedChange(req: NextRequest) {
  const metrics = { attempted: false };
  const result = await change(req, metrics);
  if (metrics.attempted && (result.ok || result.status >= 500)) recordHealth("profile_media", result.ok);
  return result;
}
export { trackedChange as POST, trackedChange as DELETE };
