import { adminContext } from "../../../../lib/auth/admin";
import { json } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import type { DatabaseHealth } from "../../../../lib/database-health";

export async function GET() {
  try {
    const ctx=await adminContext();
    if(!ctx)return json({error:"forbidden"},403);
    const status=await store<DatabaseHealth|null>({op:"databaseHealth",...ctx});
    return status ? json(status) : json({error:"forbidden"},403);
  }catch{
    // When status cannot be verified, don't expose transport or DB internals.
    return json({error:"unavailable"},503);
  }
}
