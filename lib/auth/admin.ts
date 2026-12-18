import "server-only";
import { index } from "./crypto";
import { sessionDigest } from "./session";
import { store } from "./store";

export type AdminRole = "owner" | "moderator";
export type Verification = "none" | "standard" | "pro";
export type AdminPerson = {
  handle: string; displayName: string; avatar: string | null;
  verification: Verification; role: AdminRole | "member" | "official";
};
export type AdminMutation = { role: "moderator" | "member" } | { verification: Verification };

function configuredOwnerEmail() {
  const email = process.env.ARAB_ADMIN_OWNER_EMAIL?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

// Only call with a fresh email assertion verified by the Google OAuth handler.
export function googleOwnerProof(email: string) {
  const normalized = email.trim().toLowerCase();
  return normalized === configuredOwnerEmail() ? index("email", normalized) : "";
}

export async function adminContext() {
  const email = configuredOwnerEmail();
  if (!email) return null;
  const hash = await sessionDigest();
  return hash ? { hash, ownerKey: index("email", email) } : null;
}

export async function currentAdmin(): Promise<{ role: AdminRole } | null> {
  try {
    const ctx = await adminContext();
    return ctx ? await store<{ role: AdminRole } | null>({ op: "adminAccess", ...ctx }) : null;
  } catch {
    return null;
  }
}
