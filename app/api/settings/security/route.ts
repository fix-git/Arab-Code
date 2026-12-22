import type { NextRequest } from "next/server";
import { digest, index, passwordHash, random, verifyPassword } from "../../../../lib/auth/crypto";
import { isWeakPassword } from "../../../../lib/auth/password-policy";
import { flags, json, origin, sessionDevice, sessionDigest, sessionName, throttle } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";

export const runtime = "nodejs";
type DeviceRow = {
  token_hash: string;
  created_at: number;
  expires_at: number;
  device: string;
};

const deviceId = (hash: string) => index("device-session-id", hash);
const getDevices = (hash: string) =>
  store<DeviceRow[] | null>({ op: "deviceSessions", hash });

export async function GET(req: NextRequest) {
  try {
    const hash = await sessionDigest();
    if (hash && await throttle(req, "security-read", 120, hash)) return json({ error: "limit" }, 429);
    const rows = hash ? await getDevices(hash) : null;
    if (!hash || !rows) return json({ error: "session" }, 401);
    return json({ sessions: rows.map((row) => ({
      id: deviceId(row.token_hash),
      current: row.token_hash === hash,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      device: row.device,
    })) });
  } catch {
    return json({ error: "service" }, 503);
  }
}

async function input(req: NextRequest): Promise<Record<string, unknown> | null> {
  const reader = req.body?.getReader();
  if (!reader || Number(req.headers.get("content-length")) > 4096) return null;
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const allowed = process.env.VERCEL ? origin : req.nextUrl.origin;
  if (
    req.headers.get("origin") !== allowed ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    (req.headers.has("sec-fetch-site") &&
      req.headers.get("sec-fetch-site") !== "same-origin")
  ) return json({ error: "origin" }, 403);
  // Authenticate before reading/parsing the body.
  const hash = await sessionDigest();
  if (!hash) return json({ error: "session" }, 401);
  const body = await input(req);
  if (!body) return json({ error: "invalid" }, 400);

  try {
    if (body.action === "revoke" || body.action === "revokeOthers") {
      const rows = await getDevices(hash);
      if (!rows) return json({ error: "session" }, 401);
      if (body.action === "revokeOthers") {
        const result = await store<{ count: number } | null>({ op: "revokeDevice", hash });
        return result ? json({ ok: true, count: result.count }) : json({ error: "session" }, 401);
      }
      if (typeof body.id !== "string" || !/^[-_a-zA-Z0-9]{43}$/.test(body.id))
        return json({ error: "invalid" }, 400);
      const row = rows.find((device) => deviceId(device.token_hash) === body.id);
      if (!row) return json({ error: "not_found" }, 404);
      if (row.token_hash === hash) return json({ error: "current" }, 400);
      const result = await store<{ count: number } | null>({
        op: "revokeDevice", hash, target: row.token_hash,
      });
      if (!result) return json({ error: "session" }, 401);
      return result.count ? json({ ok: true }) : json({ error: "not_found" }, 404);
    }

    if (body.action !== "password") return json({ error: "invalid" }, 400);
    const current = body.currentPassword;
    const next = body.newPassword;
    if (
      typeof current !== "string" || !current || current.length > 128 ||
      typeof next !== "string" || next.length > 128 ||
      Array.from(next).length < 15 || !next.trim() || current === next || isWeakPassword(next)
    ) return json({ error: "password_policy" }, 400);
    const account = await store<{ id: string; provider: string; password_hash: string | null } | null>({
      op: "passwordRecord", hash,
    });
    if (!account) return json({ error: "session" }, 401);
    if (account.provider !== "email" || !account.password_hash)
      return json({ error: "provider" }, 403);
    if (await throttle(req, "change-password", 7, account.id))
      return json({ error: "limit" }, 429);
    if (!(await verifyPassword(current, account.password_hash)))
      return json({ error: "credentials" }, 400);
    const token = random();
    const changed = await store<{ ok: boolean } | null>({
      op: "changePassword",
      hash,
      previousPassword: account.password_hash,
      password: await passwordHash(next),
      replacement: digest(token),
      device: sessionDevice(req),
    });
    if (!changed?.ok) return json({ error: "conflict" }, 409);
    const response = json({ ok: true });
    response.cookies.set(sessionName, token, { ...flags, maxAge: 604800 });
    return response;
  } catch {
    return json({ error: "service" }, 503);
  }
}
