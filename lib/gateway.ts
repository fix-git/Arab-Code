import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { siteHost } from "./site";

// Never trust an IP provided directly by the client.
export function gatewayAddress(req: Request): string | null {
  const secret = process.env.ARAB_EDGE_KEY;
  const ip = req.headers.get("x-arab-client") || "";
  const time = req.headers.get("x-arab-time") || "";
  const signature = req.headers.get("x-arab-proof") || "";
  if (
    !secret ||
    !isIP(ip) ||
    !/^\d{13}$/.test(time) ||
    Math.abs(Date.now() - Number(time)) > 60000 ||
    !/^[a-f0-9]{64}$/.test(signature)
  )
    return null;
  const provided = Buffer.from(signature, "hex");
  // Path-bound proof (current edge gateway): a captured proof cannot be
  // replayed against a different route. The legacy host+method binding is
  // still accepted briefly so the edge and origin can deploy independently;
  // both are limited to the same 60s window above.
  let pathname = "";
  try {
    pathname = new URL(req.url).pathname;
  } catch {}
  for (const data of [
    [siteHost, req.method, time, ip, pathname],
    [siteHost, req.method, time, ip],
  ]) {
    const expected = createHmac("sha256", secret).update(data.join("\n")).digest();
    if (timingSafeEqual(expected, provided)) return ip;
  }
  return null;
}
