import "server-only";
import type { NextRequest } from "next/server";
import { index } from "./crypto";
import { sessionDigest, throttle } from "./session";
import { store } from "./store";

export type AdminRole = "owner" | "moderator";
export type Verification = "none" | "standard" | "pro";
export type AdminPerson = {
  handle: string; displayName: string; avatar: string | null;
  verification: Verification; role: AdminRole | "member" | "official";
};
export type AdminMutation = { role: "moderator" | "member" } | { verification: Verification };

function configuredOwnerEmail() {
  const email = process.env.ARAB_ADMIN_OWNER_EMAIL?.trim().normalize("NFC").toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

// Only call with a fresh email assertion verified by the Google OAuth handler.
export function googleOwnerProof(email: string) {
  const normalized = email.trim().normalize("NFC").toLowerCase();
  return normalized === configuredOwnerEmail() ? index("email", normalized) : "";
}

export async function adminContext() {
  const email = configuredOwnerEmail();
  if (!email) return null;
  const hash = await sessionDigest();
  return hash ? { hash, ownerKey: index("email", email) } : null;
}

/**
 * Pre-worker gate for admin routes: resolves the session context locally
 * (no DB round-trip) and applies an account-scoped rate limit before any
 * signed worker call, so anonymous hammering costs one cookie read.
 */
export async function adminGate(req: NextRequest, action = "admin") {
  const ctx = await adminContext();
  if (!ctx) return { ctx: null, limited: false } as const;
  if (await throttle(req, action, 120, ctx.hash))
    return { ctx, limited: true } as const;
  return { ctx, limited: false } as const;
}

export async function currentAdmin(): Promise<{ role: AdminRole } | null> {
  try {
    const ctx = await adminContext();
    return ctx ? await store<{ role: AdminRole } | null>({ op: "adminAccess", ...ctx }) : null;
  } catch {
    return null;
  }
}
