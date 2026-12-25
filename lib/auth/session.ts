import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isIP } from "node:net";
import { digest, index, open, random } from "./crypto";
import { gatewayAddress } from "../gateway";
import { securityEvent } from "../security-log";
import { store } from "./store";

export { siteOrigin as origin } from "../site";
export const sessionName = "__Host-arab-session";
export const appealSessionName = "__Host-arab-appeal";
export const flags = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;
export const noStore = {
  "Cache-Control": "private, no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
};
export function json(data: unknown, status = 200, extra?: Record<string, string>) {
  return NextResponse.json(data, {
    status,
    headers: { ...noStore, ...(status === 429 ? { "Retry-After": "900" } : {}), ...extra },
  });
}
/** Client IP only from trusted terminators: the signed edge gateway, or
 * Vercel's forwarded header when Vercel actually terminated the request.
 * Returns null when no trustworthy address exists (never a shared bucket). */
export function trustedClientIp(req: NextRequest): string | null {
  const forwarded = process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    : undefined;
  return gatewayAddress(req) || (forwarded && isIP(forwarded) ? forwarded : null);
}
export async function throttle(
  req: NextRequest,
  action: string,
  max: number,
  identifier?: string,
) {
  // Account/session-scoped limits never depend on IP. IP-scoped limits are
  // only applied when a trustworthy address exists; without one we fail open
  // for that bucket (and log it) instead of collapsing every caller into one
  // shared "unknown" bucket that lets a single attacker lock out everyone.
  // Production (Vercel or the signed edge gateway) always provides an IP.
  const key = identifier
    ? "user:" + identifier
    : (() => {
        const ip = trustedClientIp(req);
        return ip ? "ip:" + ip : null;
      })();
  if (!key) {
    securityEvent("rate_limit_unavailable", { action });
    return false;
  }
  const result = await store<{ hits: number }>({
    op: "limit",
    bucket: index("limit", action + ":" + key),
    seconds: 900,
  });
  const limited = !result?.hits || result.hits > max;
  if (limited) securityEvent("rate_limited", { action, scope: identifier ? "account" : "ip" });
  return limited;
}
export function sessionDevice(req: NextRequest) {
  // Keep only a coarse platform/browser label, not the raw User-Agent.
  const ua = (req.headers.get("user-agent") || "").slice(0, 600);
  const platform = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows"
    : /CrOS/.test(ua) ? "ChromeOS"
    : /Macintosh|Mac OS X/.test(ua) ? "macOS"
    : /Linux/.test(ua) ? "Linux" : "";
  const browser = /Edg(iOS|A)?\//.test(ua) ? "Edge"
    : /OPR\/|Opera/.test(ua) ? "Opera"
    : /SamsungBrowser\//.test(ua) ? "Samsung Internet"
    : /Firefox\/|FxiOS\//.test(ua) ? "Firefox"
    : /Chrome\/|CriOS\//.test(ua) ? "Chrome"
    : /Safari\//.test(ua) ? "Safari" : "";
  return [browser, platform].filter(Boolean).join(" · ");
}
export async function issue(
  req: NextRequest,
  result: NextResponse,
  id: string,
  expectedPassword?: string,
  googleOwnerKey?: string,
  blocked?: () => NextResponse,
) {
  const token = random();
  const old = req.cookies.get(sessionName)?.value;
  const issued = await store<{ ok: boolean } | null>({
    op: "issue",
    hash: digest(token),
    id,
    previous: old ? digest(old) : "",
    device: sessionDevice(req),
    expectedPassword,
    googleOwnerKey,
  });
  const oldAppeal = req.cookies.get(appealSessionName)?.value;
  if (!issued?.ok) {
    if (!blocked) return json({ error: "credentials" }, 401);
    // The caller has already verified the password or fresh OAuth proof.
    // This credential is accepted by appeals only, never by regular sessions.
    const appealToken = random();
    const appeal = await store<{ok:true}|null>({
      op: "appealIssue", uid: id, hash: digest(appealToken), expectedPassword,
      previous: oldAppeal ? digest(oldAppeal) : undefined,
    });
    if (!appeal?.ok) return json({ error: "credentials" }, 401);
    if (old) await store({op:"revoke",hash:digest(old)});
    const response = blocked();
    response.cookies.set(sessionName, "", { ...flags, maxAge: 0 });
    response.cookies.set(appealSessionName, appealToken, { ...flags, maxAge: 900 });
    return response;
  }
  if (oldAppeal) {
    await store({op:"appealRevoke",hash:digest(oldAppeal)});
    result.cookies.set(appealSessionName, "", { ...flags, maxAge: 0 });
  }
  result.cookies.set(sessionName, token, { ...flags, maxAge: 604800 });
  return result;
}
export async function logout(req: NextRequest) {
  const token = req.cookies.get(sessionName)?.value;
  const appeal = req.cookies.get(appealSessionName)?.value;
  // The two revokes are independent; run them in one round trip.
  await Promise.all([
    token ? store({ op: "revoke", hash: digest(token) }) : null,
    appeal ? store({ op: "appealRevoke", hash: digest(appeal) }) : null,
  ]);
  const response = json({ ok: true });
  response.cookies.set(appealSessionName, "", { ...flags, maxAge: 0 });
  response.cookies.set(sessionName, "", { ...flags, maxAge: 0 });
  return response;
}
export type Row = {
  id: string;
  provider: "google" | "github" | "vanitasx" | "discord" | "vercel" | "email";
  profile_box: string;
  email_verified: number;
  handle?: string;
};
export async function sessionDigest() {
  const token = (await cookies()).get(sessionName)?.value;
  if (!token || !/^[-_a-zA-Z0-9]{43}$/.test(token)) return null;
  return digest(token);
}
export async function appealProof() {
  const normal = await sessionDigest();
  if (normal) return { hash: normal, limited: false } as const;
  const token = (await cookies()).get(appealSessionName)?.value;
  if (!token || !/^[-_a-zA-Z0-9]{43}$/.test(token)) return null;
  return { hash: digest(token), limited: true } as const;
}
export async function currentUser() {
  const hash = await sessionDigest();
  if (!hash) return null;
  return decodeUser(await store<Row | null>({ op: "session", hash }));
}
export function decodeUser(row: Row | null) {
  if (!row) return null;
  const profile = open<{ email: string; name: string }>(
    "profile",
    row.profile_box,
  );
  return {
    id: row.id,
    name: profile.name,
    email: profile.email,
    provider: row.provider,
    verified: !!row.email_verified,
    handle: row.handle || "",
  };
}
