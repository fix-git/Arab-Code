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
  const expected = createHmac("sha256", secret)
    .update([siteHost, req.method, time, ip].join("\n"))
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex")) ? ip : null;
}
