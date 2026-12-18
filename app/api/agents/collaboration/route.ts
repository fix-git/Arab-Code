import { json } from "../../../../lib/auth/session";

// The curated one-off was canceled by the owner before publication.
export async function POST() {
  return json({ status: "retired" }, 410);
}
