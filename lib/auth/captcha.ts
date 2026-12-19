import "server-only";
import type { NextRequest } from "next/server";
import { turnstileConfigured } from "../security-config";
import { trustedClientIp } from "./session";

// Cloudflare Turnstile verification. Disabled (pass-through) until
// TURNSTILE_SECRET_KEY is set in the server environment — deploy both
// TURNSTILE_SECRET_KEY and NEXT_PUBLIC_TURNSTILE_SITE_KEY together, or
// registration/reset requests will be rejected (fail-closed when configured).
export async function captchaOk(req: NextRequest, token: unknown): Promise<boolean> {
  if (!turnstileConfigured()) return true;
  if (typeof token !== "string" || token.length < 10 || token.length > 4096) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        secret: process.env.TURNSTILE_SECRET_KEY,
        response: token,
        remoteip: trustedClientIp(req) ?? undefined,
      }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: unknown };
    return data.success === true;
  } catch {
    return false;
  }
}
