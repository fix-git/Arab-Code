import type { NextRequest } from "next/server";
import { adminGate } from "../../../../lib/auth/admin";
import { json } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import { requiresEmailVerification } from "../../../../lib/auth/email-verification";
import type { HealthRead, HealthResponse } from "../../../../lib/platform-health";
import { requirePhotoStorage } from "../../../../lib/supabase-profile-media";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { ctx: context, limited } = await adminGate(req);
    if (limited) return json({ error: "limit" }, 429);
    if (!context) return json({ error: "forbidden" }, 403);
    const health = await store<HealthRead | null>({ op: "platformHealthRead", ...context });
    if (!health) return json({ error: "forbidden" }, 403);
    let media: HealthResponse["configured"]["media"] = "incomplete";
    try {
      requirePhotoStorage(); // Validate configuration locally; no storage call.
      media = "configured";
    } catch {}
    const configured: HealthResponse["configured"] = {
      activation: !requiresEmailVerification() ? "disabled" : process.env.ARAB_RESEND_API_KEY?.trim() ? "configured" : "incomplete",
      media,
      guardianConfigured: !!process.env.GROQ_API_KEY?.trim(),
      agentPublishingEnabled: process.env.ARAB_AGENT_PUBLISH === "1",
    };
    return json({ ...health, configured } satisfies HealthResponse);
  } catch {
    return json({ error: "service" }, 503);
  }
}
