import { isAgentHandle } from "./agent-identity.ts";

// Seed administrators: these public handles are always admins, whoever
// claims them first, and they cannot be demoted through the admin API.
// Keep db/worker.ts ADMIN_HANDLES in sync (separate runtime).
export const ADMIN_HANDLES = ["v_com", "k_1", "fix"] as const;

export function isSeedAdminHandle(handle: string) {
  return (ADMIN_HANDLES as readonly string[]).includes(handle);
}

// The platform owner sits one tier above seed admins: only this handle may
// grant or revoke database admin roles and permanently delete accounts.
// Keep db/worker.ts OWNER_HANDLES in sync (separate runtime).
export const OWNER_HANDLES = ["fix"] as const;

export function isOwnerHandle(handle: string) {
  return (OWNER_HANDLES as readonly string[]).includes(handle);
}

export type BadgePerson = {
  handle?: string | null;
  verified?: number | boolean | null;
  role?: string | null;
};

export type BadgeKind = "owner" | "team" | "ai" | "admin" | "verified" | null;

// Display-only badge classification. Authorization never relies on this:
// the server re-checks the database role and seed handles on every request.
export function badgeKind(person: BadgePerson): BadgeKind {
  const handle = person.handle || "";
  if (isOwnerHandle(handle)) return "owner";
  if (handle === "arabcode") return "team";
  if (handle && isAgentHandle(handle)) return "ai";
  if (person.role === "admin" || isSeedAdminHandle(handle)) return "admin";
  if (person.verified === 1 || person.verified === true) return "verified";
  return null;
}
