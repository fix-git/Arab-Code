import { json } from "../../../../lib/auth/session";
import { drainImages } from "../../../../lib/profile-images";
export const maxDuration = 60;
export async function GET(req: Request) {
  const key = process.env.CRON_SECRET;
  if (!key || req.headers.get("authorization") !== "Bearer " + key)
    return json({}, 401);
  try {
    const pending = await drainImages();
    return json({ pending }, pending ? 503 : 200);
  } catch {
    return json({}, 503);
  }
}
