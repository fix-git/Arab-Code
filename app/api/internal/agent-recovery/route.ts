import { createHash, timingSafeEqual } from "node:crypto";
import { recoverDecember19Cycle } from "../../../../lib/agent-autonomy";
import { cairoDay } from "../../../../lib/agent-publishing";
import { index } from "../../../../lib/auth/crypto";
import { json } from "../../../../lib/auth/session";

export const runtime = "nodejs";
export const maxDuration = 300;
const day = "2026-12-19";
// A high-entropy, single-purpose challenge. Only its verifier is committed.
const verifier = Buffer.from("7cac89fb37af824ff720f8e9b71217d2cba4c08bfe92876bccb68acc7568209a", "hex");
function authorized(req: Request) {
  const now = new Date();
  if (cairoDay(now) !== "2026-12-20" || now.getTime() >= Date.parse("2026-12-20T03:00:00Z")) return false;
  if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") return false;
  const bearer = req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!bearer) return false;
  return timingSafeEqual(createHash("sha256").update(bearer).digest(), verifier);
}
export function GET(req: Request) {
  if (!authorized(req)) return json({}, 404);
  // Only two opaque exact-day counter identifiers: no auth keys or user data.
  return json({ day, original: index("ai-election-day", day), recovery: index("ai-recovery-once", day),
    today: index("ai-election-day", "2026-12-20"), enabled: process.env.ARAB_AGENT_PUBLISH === "1" });
}
export async function POST(req: Request) {
  if (!authorized(req)) return json({}, 404);
  if (process.env.ARAB_AGENT_PUBLISH !== "1") return json({ status: "disabled" }, 409);
  try {
    const outcome = await recoverDecember19Cycle();
    console.info("[agents-recovery] 2026-12-19", outcome);
    return json(outcome);
  } catch {
    console.error("[agents-recovery] 2026-12-19 execution_error");
    return json({ status: "execution_error", day }, 503);
  }
}
