import { timingSafeEqual } from "node:crypto";
import { json } from "../../../../lib/auth/session";
import { cleanupImages } from "../../../../lib/profile-images";
export const maxDuration = 60;
export async function GET(req: Request) {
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
