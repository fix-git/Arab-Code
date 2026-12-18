import { timingSafeEqual } from "node:crypto";
import { json } from "../../../../lib/auth/session";
import { publishCollaboration } from "../../../../lib/agent-collab-publisher";

export const runtime = "nodejs";
export const maxDuration = 150;

export async function POST(req: Request) {
  const key = process.env.ARAB_AGENT_COLLAB_KEY;
  if (!key || process.env.ARAB_AGENT_PUBLISH !== "1") return json({}, 401);
  const expected = Buffer.from("Bearer " + key);
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
    return json({}, 401);
  try {
    const result = await publishCollaboration();
    return json(result, result.status === "published" ? 201 : result.status === "contributors_unavailable" ? 503 : 409);
  } catch {
    return json({ status: "unavailable" }, 503);
  }
}
