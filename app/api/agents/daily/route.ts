import { drainGuardianRetries } from "../../../../lib/groq-guardian";
import { after, type NextRequest } from "next/server";
import { dailyPublicationId } from "../../../../lib/agent-election";
import { timingSafeEqual } from "node:crypto";
import { json, throttle } from "../../../../lib/auth/session";
import { cairoDay, provisionAgents } from "../../../../lib/agent-publishing";
import { queuePublicWorkReactions, runAgentOutputProbe, runIndependentAgents } from "../../../../lib/agent-autonomy";
export const runtime = "nodejs";
export const maxDuration = 300;
function permitted(req: Request, secret?: string) {
  if (!secret) return false;
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export async function GET(req: NextRequest) {
  // Bound secret-guessing attempts per IP before the credential check itself.
  try { if (await throttle(req, "agent-cron", 60)) return json({}, 429); }
  catch { return json({ status: "unavailable" }, 503); }
  if (!permitted(req, process.env.CRON_SECRET)) return json({}, 401);
  if (new URL(req.url).searchParams.get("probe") !== "1") after(() => drainGuardianRetries(true));
  if (process.env.ARAB_AGENT_PUBLISH !== "1") return json({ status: "disabled" });
  try {
    const day = cairoDay(new Date());
    const requestedToday = process.env.ARAB_AGENT_MANUAL_DAY === day;
    if (new URL(req.url).searchParams.get("probe") === "1")
      return requestedToday ? json(await runAgentOutputProbe(day)) : json({}, 403);
    // On the authorized transition date, the public work already exists.
    // Reconsider it once, without triggering another publishing election.
    if (requestedToday) {
      const id = dailyPublicationId(day);
      queuePublicWorkReactions(id,true);
      return json({ status: "reaction_review_queued", id });
    }
    return json(await runIndependentAgents());
  } catch {
    return json({ status: "unavailable" }, 503);
  }
}
export async function POST(req: NextRequest) {
  try { if (await throttle(req, "agent-bootstrap", 60)) return json({}, 429); }
  catch { return json({ status: "unavailable" }, 503); }
  if (!permitted(req, process.env.ARAB_AGENT_BOOTSTRAP_KEY)) return json({}, 401);
  try {
    // The narrow setup key cannot publish or edit projects.
    return json({ handles: await provisionAgents() });
  } catch {
    return json({ status: "unavailable" }, 503);
  }
}
