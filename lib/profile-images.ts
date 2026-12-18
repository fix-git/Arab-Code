import "server-only";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { open, seal } from "./auth/crypto";
import { store } from "./auth/store";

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
    return await img
      .rotate()
      .resize(slot === "avatar" ? 512 : 1500, slot === "avatar" ? 512 : 500, {
        fit: "cover",
      })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    throw new RangeError("Invalid image");
  }
}

const purpose = "profile-removal";
export async function uploadImage(buffer: Buffer) {
  const key = process.env.IMGBB_API_KEY;
  if (!key) throw Error("Missing host configuration");
  const fd = new FormData();
  fd.set("key", key);
  fd.set(
    "image",
    new Blob([new Uint8Array(buffer)], { type: "image/webp" }),
    randomUUID() + ".webp",
  );
  const r = await fetch("https://api.imgbb.com/1/upload", {
    method: "POST",
    body: fd,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(18000),
  });
  if (!r.ok) throw Error("Upload unavailable");
  const { data, success } = await r.json();
  if (
    !success ||
    !/^https:\/\/i\.ibb\.co\/[\w-]+\/[\w.-]+$/.test(data?.url) ||
    !/^https:\/\/ibb\.co\/[\w-]+\/[a-f0-9]{32}$/i.test(data?.delete_url)
  )
    throw Error("Invalid image response");
  return { url: data.url as string, box: seal(purpose, data.delete_url) };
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
      if (!(await removeHosted(open<string>(purpose, box))))
        throw Error("Pending removal");
      await store({ op: "cleanup", box });
    }),
  );
  const pending = results.filter((x) => x.status === "rejected").length;
  if (pending) console.warn("Profile image removals pending:", pending);
  return pending;
}
