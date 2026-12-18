/* Deploy with EXPECTED_KEY_SHA256 replaced by the SHA-256 digest of the
   server integration token. The plaintext token goes only in Vercel. */
const expected = "EXPECTED_KEY_SHA256";
const bucket = "profile-media";
const maxBytes = 4 * 1024 * 1024;
const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const out = (status: number) => new Response(null, { status, headers: noStore });

async function isAuthorized(request: Request) {
  const key = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!key || !/^[a-f0-9]{64}$/.test(expected)) return false;
  const actual = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  let mismatch = 0;
  for (let n = 0; n < actual.length; n++) mismatch |= actual[n] ^ Number.parseInt(expected.slice(n * 2, n * 2 + 2), 16);
  return mismatch === 0;
}

async function isMissing(response: Response) {
  if (response.status !== 400 && response.status !== 404) return false;
  const json = await response.json().catch(() => null);
  return ["NoSuchKey", "ObjectNotFound", "not_found"].includes(String(json?.code ?? json?.error)) ||
    /^object not found\b/i.test(String(json?.message ?? ""));
}

Deno.serve(async request => {
  if (!(await isAuthorized(request))) return out(401);
  const url = new URL(request.url);
  const id = /^(?:\/functions\/v1)?\/profile-media\/([A-Za-z0-9_-]{32})$/.exec(url.pathname)?.[1];
  if (!id || url.search) return out(400);
  const origin = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!origin || !service) return out(503);
  const api = origin + "/storage/v1/object";
  const name = "profiles/" + id + ".webp";
  const headers = { apikey: service, authorization: "Bearer " + service };
  const opts = { redirect: "error", signal: AbortSignal.timeout(8000) };
  try {
    if (request.method === "GET") {
      const r = await fetch(api + "/authenticated/" + bucket + "/" + name, { headers, ...opts });
      if (await isMissing(r)) return out(404);
      if (!r.ok) return out(503);
      return new Response(r.body, { headers: { ...noStore, "Content-Type": "image/webp" } });
    }
    if (request.method === "DELETE") {
      const r = await fetch(api + "/" + bucket, { method: "DELETE", ...opts,
        headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: [name] }) });
      return out(r.ok ? 204 : 503);
    }
    if (request.method !== "POST") return out(405);
    if ((request.headers.get("content-type") ?? "").split(";")[0] !== "image/webp") return out(415);
    const reader = request.body?.getReader();
    if (!reader || Number(request.headers.get("content-length")) > maxBytes) return out(413);
    let total = 0;
    const parts: Uint8Array[] = [];
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); return out(413); }
      parts.push(value);
    }
    const data = new Uint8Array(total);
    let offset = 0;
    for (const piece of parts) { data.set(piece, offset); offset += piece.length; }
    const dec = new TextDecoder();
    if (total < 20 || dec.decode(data.subarray(0,4)) !== "RIFF" || dec.decode(data.subarray(8,12)) !== "WEBP")
      return out(415);
    const r = await fetch(api + "/" + bucket + "/" + name, { method: "POST", ...opts, body: data,
      headers: { ...headers, "Content-Type": "image/webp", "Cache-Control": "0", "x-upsert": "false" } });
    if (r.ok) return out(201);
    return out(r.status === 409 ? 409 : 503);
  } catch {
    return out(503);
  }
});
