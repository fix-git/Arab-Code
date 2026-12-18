import "server-only";
import { createHash } from "node:crypto";
import { legacyPhotoPattern } from "./profile-photo-path";

const maxBytes = 4 * 1024 * 1024;
const offlinePlaceholder = "3924575580e7b987e65ce7de63a3a51655e9c2abaafdf76d204174d1992c8a04";

function rasterType(bytes: Buffer) {
  if (bytes.length < 16) return null;
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function readHostedPhoto(url: string, timeout = 5000) {
  if (url.length > 512 || !legacyPhotoPattern.test(url)) return null;
  try {
    const result = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeout),
      headers: { Accept: "image/webp,image/png,image/jpeg" },
    });
    const reader = result.body?.getReader();
    if (!result.ok || !reader || Number(result.headers.get("content-length")) > maxBytes) {
      await reader?.cancel();
      return null;
    }
    let total = 0;
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks);
    const type = rasterType(bytes);
    if (!type || (type === "image/png" && bytes.length < 8192 &&
        createHash("sha256").update(bytes).digest("hex") === offlinePlaceholder)) return null;
    return { bytes, type };
  } catch {
    return null;
  }
}
