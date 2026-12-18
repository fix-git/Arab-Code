import "server-only";
import { maxPhotoBytes, photoIdPattern } from "./profile-photo-path";

function config() {
  const gateway = process.env.SUPABASE_MEDIA_GATEWAY_URL;
  const key = gateway ? process.env.SUPABASE_MEDIA_GATEWAY_KEY : process.env.SUPABASE_SECRET_KEY;
  const root = new URL((gateway || process.env.SUPABASE_URL || "").trim().replace(/\/+$/, ""));
  const bucket = process.env.SUPABASE_PROFILE_BUCKET || "profile-media";
  if (!key || root.protocol !== "https:" || root.port || root.username || root.password ||
      root.search || root.hash || !/^[a-z0-9-]+\.supabase\.co$/.test(root.hostname) ||
      (gateway ? !/^\/functions\/v1\/[a-z0-9-]+$/.test(root.pathname) : root.pathname !== "/") ||
      !/^[a-z0-9-]{1,63}$/.test(bucket))
    throw Error("Storage configuration unavailable");
  const headers: Record<string,string> = gateway ? { Authorization: "Bearer " + key } : { apikey: key };
  if (!gateway && !key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  return { gateway: gateway ? root.href : null, storage: root.origin + "/storage/v1/object", bucket, headers };
}
export function requirePhotoStorage() { config(); }

async function request(id: string, method: "GET" | "POST" | "DELETE", photo?: Buffer) {
  if (!photoIdPattern.test(id)) throw Error("Invalid photo id");
  const { gateway, storage, bucket, headers } = config();
  const key = "profiles/" + id + ".webp";
  const prefix = gateway ? gateway + "/" + id : method === "GET" ? storage + "/authenticated/" + bucket + "/" + key :
    method === "POST" ? storage + "/" + bucket + "/" + key : storage + "/" + bucket;
  const body = method === "POST" && photo ? new Uint8Array(photo) :
    method === "DELETE" && !gateway ? JSON.stringify({ prefixes: [key] }) : undefined;
  return fetch(prefix, {
    method, body, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4500),
    headers: { ...headers, "Cache-Control": "no-cache, no-store",
      ...(method === "POST" ? { "Content-Type": "image/webp", "x-upsert": "false" } : {}),
      ...(method === "DELETE" && !gateway ? { "Content-Type": "application/json" } : {}),
    },
  });
}
export async function readPhoto(id: string) {
  const r = await request(id, "GET");
  if (r.status === 404) {
    // Direct Storage reports permission failures separately; the optional
    // gateway likewise must preserve 401/403 and return 404 only for absence.
    await r.body?.cancel();
    return null;
  }
  const mime = r.headers.get("content-type")?.split(";")[0];
  const reader = r.body?.getReader();
  if (!r.ok || (mime !== "image/webp" && mime !== "application/octet-stream") || !reader ||
      Number(r.headers.get("content-length")) > maxPhotoBytes) {
    await reader?.cancel();
    throw Error("Storage read unavailable");
  }
  let length = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxPhotoBytes) {
      await reader.cancel();
      throw Error("Invalid stored photo");
    }
    chunks.push(value);
  }
  const bytes = Buffer.concat(chunks, length);
  if (length < 16 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP")
    throw Error("Invalid stored photo");
  return bytes;
}
export async function putPhoto(id: string, bytes: Buffer) {
  const r = await request(id, "POST", bytes);
  await r.body?.cancel();
  if (!r.ok) throw Error("Photo upload unavailable");
  const probe = await readPhoto(id);
  if (!probe?.equals(bytes)) throw Error("New photo could not be verified");
}
export async function removePhoto(id: string) {
  const r = await request(id, "DELETE");
  await r.body?.cancel();
  if (!r.ok && r.status !== 404) throw Error("Photo deletion unavailable");
  if (await readPhoto(id)) throw Error("Photo deletion not confirmed");
}
