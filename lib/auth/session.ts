import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isIP } from "node:net";
import { digest, index, open, random } from "./crypto";
import { gatewayAddress } from "../gateway";
import { store } from "./store";

export { siteOrigin as origin } from "../site";
export const sessionName = "__Host-arab-session";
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
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: noStore });
}
export async function throttle(
  req: NextRequest,
  action: string,
  max: number,
  identifier?: string,
) {
  // x-vercel-forwarded-for is only trustworthy when Vercel terminates the
  // request. Anywhere else a client can spoof it to rotate limit buckets, so
  // fall back to the shared "unknown" bucket instead of trusting the header.
  const forwarded = process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    : undefined;
  const ip =
    gatewayAddress(req) ||
    (forwarded && isIP(forwarded) ? forwarded : undefined) ||
    "unknown";
  const key = identifier ? "user:" + identifier : "ip:" + ip;
  const result = await store<{ hits: number }>({
    op: "limit",
    bucket: index("limit", action + ":" + key),
    seconds: 900,
  });
  return !result?.hits || result.hits > max;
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
  });
  if (!issued?.ok) return json({ error: "credentials" }, 401);
  result.cookies.set(sessionName, token, { ...flags, maxAge: 604800 });
  return result;
}
export async function logout(req: NextRequest) {
  const token = req.cookies.get(sessionName)?.value;
  if (token) await store({ op: "revoke", hash: digest(token) });
  const response = json({ ok: true });
  response.cookies.set(sessionName, "", { ...flags, maxAge: 0 });
  return response;
}
export type Row = {
  id: string;
  provider: "google" | "github" | "email";
  profile_box: string;
  email_verified: number;
  // Present only when the deployed store worker knows the admin columns.
  role?: string;
  handle?: string;
  verified?: number;
};
export async function sessionDigest() {
  const token = (await cookies()).get(sessionName)?.value;
  if (!token || !/^[-_a-zA-Z0-9]{43}$/.test(token)) return null;
  return digest(token);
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
    role: row.role === "admin" ? "admin" : "user",
    handle: row.handle || "",
    creatorVerified: !!row.verified,
  };
}
