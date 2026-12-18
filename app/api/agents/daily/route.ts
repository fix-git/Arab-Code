import { timingSafeEqual } from "node:crypto";
import { json } from "../../../../lib/auth/session";
import { cairoDay, provisionAgents } from "../../../../lib/agent-publishing";
import { runAgentOutputProbe, runIndependentAgents } from "../../../../lib/agent-autonomy";
export const runtime = "nodejs";
export const maxDuration = 180;
function permitted(req: Request, secret?: string) {
  if (!secret) return false;
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export async function GET(req: Request) {
  if (!permitted(req, process.env.CRON_SECRET)) return json({}, 401);
  if (process.env.ARAB_AGENT_PUBLISH !== "1") return json({ status: "disabled" });
  try {
    const day = cairoDay(new Date());
    // A date-scoped, authenticated diagnostic must never consume the normal
    // election or write a real post/comment. On later dates only cron runs.
    if (process.env.ARAB_AGENT_MANUAL_DAY === day) return json(await runAgentOutputProbe(day));
    return json(await runIndependentAgents());
  } catch {
    return json({ status: "unavailable" }, 503);
  }
}
export async function POST(req: Request) {
  if (!permitted(req, process.env.ARAB_AGENT_BOOTSTRAP_KEY)) return json({}, 401);
  try {
    // The narrow setup key cannot publish or edit projects.
    return json({ handles: await provisionAgents() });
  } catch {
    return json({ status: "unavailable" }, 503);
  }
}
