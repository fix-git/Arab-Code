import "server-only";
import sharp from "sharp";
import { open } from "./auth/crypto";
import { store } from "./auth/store";
import { legacyPhotoPattern, maxPhotoBytes, photoIdPattern } from "./profile-photo-path";

export const maxImageBytes = 4 * 1024 * 1024;
type Slot = "avatar" | "cover";
export async function normalizeImage(buffer: Buffer, slot: Slot) {
  try {
    const img = sharp(buffer, {
      limitInputPixels: 24000000,
      failOn: "warning",
    });
    const meta = await img.metadata();
    if (
      !["jpeg", "png", "webp"].includes(meta.format || "") ||
      (meta.pages ?? 1) !== 1
    )
      throw Error();
    const width = slot === "avatar" ? 512 : 1500;
    const height = slot === "avatar" ? 512 : 500;
    for (const [scale, quality] of [[1, 86], [1, 70], [0.8, 58], [0.6, 48]]) {
      const output = await img.clone().rotate().resize(
        Math.round(width * scale), Math.round(height * scale), { fit: "cover" }
      ).webp({ quality }).toBuffer();
      if (output.length <= maxPhotoBytes) return output;
    }
    throw Error("Cannot encode photo within Storage limit");
  } catch {
    throw new RangeError("Invalid image");
  }
}

import { removePhoto } from "./supabase-profile-media";

const purpose = "profile-removal";
export function removeLegacyPhoto(box: string) {
  return removeHosted(open<string>(purpose, box));
}

// Deletion-page success alone is not evidence that the photo gone from delivery.
export async function verifyLegacyPhotoGone(url: string) {
  if (!legacyPhotoPattern.test(url)) throw Error("Invalid legacy photo");
  const check = await fetch(url, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
    headers: { "Cache-Control": "no-cache, no-store", Range: "bytes=0-15" },
  });
  await check.body?.cancel();
  if (check.status !== 404 && check.status !== 410)
    throw Error("Legacy photo absence could not be verified");
}

// ImgBB currently presents a confirmation page for each unguessable deletion URL.
// Authorize the confirmation with its page token only. Fail closed if its format changes.
export async function removeHosted(link: string) {
  const parts = /^https:\/\/ibb\.co\/([\w-]+)\/([a-f0-9]{32})$/i.exec(link);
  if (!parts) return false;
  const [, id, hash] = parts;
  const page = await fetch(link, {
    signal: AbortSignal.timeout(6000),
    redirect: "error",
    cache: "no-store",
  });
  if (page.status === 404 || page.status === 410) return true;
  if (!page.ok) return false;
  const html = await page.text();
  const token = html.match(
    /\bauth_token["']?\s*[:=]\s*["']([a-z0-9_-]+)["']/i,
  )?.[1];
  if (!token) return false;
  const body = new URLSearchParams({
    action: "delete",
    delete: "image",
    from: "resource",
    pathname: "/" + id + "/" + hash,
    "deleting[id]": id,
    "deleting[hash]": hash,
    "deleting[privacy]": "public",
    "deleting[type]": "image",
    auth_token: token,
  });
  const answer = await fetch("https://ibb.co/json", {
    body,
    method: "POST",
    headers: {
      accept: "application/json",
      "x-requested-with": "XMLHttpRequest",
      origin: "https://ibb.co",
    },
    signal: AbortSignal.timeout(6000),
    redirect: "error",
    cache: "no-store",
  });
  const out = await answer.json().catch(() => null);

  return answer.ok && out?.status_code === 200 && !!out.success;
}

export async function drainImages() {
  const jobs = await store<{ box: string }[]>({ op: "cleanup" });
  const results = await Promise.allSettled(
    jobs.map(async ({ box }) => {
      if (box.startsWith("supabase:")) {
        const id=box.slice("supabase:".length);
        if (!photoIdPattern.test(id)) throw Error("Invalid queued photo");
        await removePhoto(id);
      } else if (!(await removeHosted(open<string>(purpose, box)))) {
        throw Error("Pending removal");
      }
      await store({ op: "cleanup", box });
    }),
  );
  const pending = results.filter((x) => x.status === "rejected").length;
  if (pending) console.warn("Profile image removals pending:", pending);
  return pending;
}
