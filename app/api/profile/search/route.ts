import { NextRequest } from "next/server";
import { currentUser, json, throttle } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
export async function GET(req: NextRequest) {
  const term = (req.nextUrl.searchParams.get("q") || "")
    .trim()
    .toLowerCase()
    .replace(/^@/, "");
  if (!term || term.length > 60) return json([], 400);
  try {
    const user = await currentUser();
    if (!user) return json([], 401);
    if (await throttle(req, "directory", 240, user.id)) return json([], 429);
    return json(await store({ op: "directory", term }));
  } catch {
    return json([], 503);
  }
}
