import "server-only";
import { isOwnerHandle, isSeedAdminHandle } from "./admin-identity";
import { sessionDigest, type Row } from "./auth/session";
import { store } from "./auth/store";

export type AdminStatus = {
  id: string;
  handle: string;
  role: string;
  admin: boolean;
  owner: boolean;
  creatorVerified: boolean;
};

// Resolves the signed-in user's public handle and database role through the
// store. Seed handles stay admins even before the database role column is
// deployed, so administration never locks out its owners during migration.
export async function adminStatus(): Promise<AdminStatus | null> {
  const hash = await sessionDigest();
  if (!hash) return null;
  const view = await store<{ user: Row } | null>({
    op: "view",
    hash,
    item: "",
    person: "",
  });
  const user = view?.user;
  if (!user) return null;
  const handle = user.handle || "";
  const role = user.role === "admin" ? "admin" : "user";
  return {
    id: user.id,
    handle,
    role,
    admin: role === "admin" || isSeedAdminHandle(handle),
    owner: isOwnerHandle(handle),
    creatorVerified: !!user.verified,
  };
}

export function isAdminStatus(status: AdminStatus | null) {
  return !!status?.admin;
}
