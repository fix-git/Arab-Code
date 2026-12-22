import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { json, throttle } from "../../../../lib/auth/session";
import { cleanupImages } from "../../../../lib/profile-images";
export const maxDuration = 60;
export async function GET(req: NextRequest) {
  // Bound secret-guessing attempts per IP before the credential check itself.
  try { if (await throttle(req, "image-cleanup", 60)) return json({}, 429); }
  catch { return json({}, 503); }
  const key = process.env.CRON_SECRET;
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + (key ?? ""));
  if (
    !key ||
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  )
    return json({}, 401);
  try {
    const { failed: pending, budgetReached } = await cleanupImages(true);
    return json({ pending, budgetReached }, pending ? 503 : 200);
  } catch {
    return json({}, 503);
  }
}
