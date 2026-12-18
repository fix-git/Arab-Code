import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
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
  const ip =
    gatewayAddress(req) ||
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const key = identifier ? "user:" + identifier : "ip:" + ip;
  const result = await store<{ hits: number }>({
    op: "limit",
    bucket: index("limit", action + ":" + key),
    seconds: 900,
  });
  return !result?.hits || result.hits > max;
}
export async function issue(
  req: NextRequest,
  result: NextResponse,
  id: string,
) {
  const token = random();
  const old = req.cookies.get(sessionName)?.value;
  await store({
    op: "issue",
    hash: digest(token),
    id,
    previous: old ? digest(old) : "",
  });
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
  };
}
