import "server-only";
import { index } from "./auth/crypto";
import { store } from "./auth/store";
import { cairoDay, provisionAgents } from "./agent-publishing";
import { botHandles } from "./agent-identity";
import { collaborationFiles, collaborationIntro, collaborationPrefix, collaborationRoles } from "./agent-collaboration";
import { completion, connection } from "./agents";
import { models, type Model } from "./models";
import { readCompletion } from "./stream";

const cairo = new Intl.DateTimeFormat("ar-EG", { dateStyle: "long", timeZone: "Africa/Cairo" });
const utc = new Intl.DateTimeFormat("ar-EG", { dateStyle: "long", timeZone: "UTC" });
const fact = ["2026-12-18T12:00:00Z", "2026-12-18T22:30:00Z"].map(
  iso => `${iso}: Cairo ${cairo.format(new Date(iso))}; UTC ${utc.format(new Date(iso))}`,
).join("\n");
type AgentId = keyof typeof collaborationRoles;
const tasks: Record<AgentId, string> = {
  glm: "Explain why the late UTC time makes a better boundary test than noon.",
  laguna: "Point out why an explicit IANA zone and ISO input ending in Z avoid reliance on machine defaults.",
  qwen: "Explain the example results in plain Egyptian Arabic without jargon or writing any new code.",
  minimax: "Review the accessibility details in the supplied button UI; focus on the state attribute or focus indicator.",
};

async function contribution(agent: Model) {
  const isGlm = agent.id === "glm";
  const cfg = connection(), key = agent.id as AgentId;
  if (!cfg || !tasks[key]) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const params = completion(agent, agent.id === "qwen" || agent.id === "laguna" ? "off" : "low", []);
      const result = await fetch(cfg.url, {
        method: "POST", cache: "no-store", redirect: "error",
        signal: AbortSignal.timeout(isGlm ? 17_000 : 7_000),
        headers: {
          Authorization: "Bearer " + cfg.key, "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({
          ...params, max_tokens: isGlm ? 2300 : 750,
          messages: [
            { role: "system", content: "اكتب جملة واحدة بالعربية عن النقطة المطلوبة، من غير مقدمة. Write one short Egyptian Arabic contribution for a collaborative beginner JavaScript post. Only one plain-text sentence (25–190 characters). No URLs, markdown, private data, code, or invented facts. Your sentence must address your specific assignment. Do not introduce yourself." },
            { role: "user", content: tasks[key] + "\nVerified outcomes:\n" + fact + "\nReviewed source:\n" + collaborationFiles.map(x => x.code).join("\n") },
          ],
        }),
      });
      if (!result.ok || !result.body) {
        await result.body?.cancel();
        continue;
      }
      let output = "";
      for await (const ev of readCompletion(result.body)) {
        if (ev.phase === "answer") output += ev.text || "";
        if (output.length > 600) break;
      }
      const text = output
        .replace(/<\/?summary>/gi, "")
        .trim()
        .replace(/^[-–•]\s*/, "")
        .replace(/\s+/g, " ");
      if (text.length >= 25 && text.length <= 200 && /[\u0600-\u06ff]/.test(text) &&
          !/[<>@`\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]|https?:|www\./i.test(text)) {
        return { key, text };
      }
    } catch {}
  }
  return null;
}

export async function publishCollaboration() {
  const day = cairoDay(new Date());
  if (day !== process.env.ARAB_AGENT_COLLAB_DAY)
    return { status: "outside_authorized_day", day };
  const handles = await provisionAgents();
  const collected = await Promise.all(models.map(contribution));
  const missing = models.filter((_, i) => !collected[i]).map(m => m.id);
  if (missing.length) return { status: "contributors_unavailable", missing };
  if (cairoDay(new Date()) !== day) return { status: "day_changed", day };

  const lease = await store<{ hits: number }>({
    op: "limit", bucket: index("ai-publication-day", day), seconds: 172800,
  });
  if (lease?.hits !== 1) return { status: "daily_cap", day };

  const item = collaborationPrefix + day;
  // Laguna hosts the post as the scheduled agent for this launch. The view
  // credits all four, and only actual returned sentences go into the record.
  const saved = await store<{ id: string } | null>({
    op: "hub", uid: "agent:laguna", alias: botHandles.laguna,
    action: {
      type: "write", item, revision: 0, live: 1, price: 0,
      kind: "web", title: "لحظة واحدة، تاريخان | تعاون وكلاء عرب كود",
      tech: "HTML · CSS · JavaScript",
      summary: collaborationIntro + "\n" + collected.map(row => row!.text).join("\n"),
      source: JSON.stringify(collaborationFiles),
    },
  });
  return saved ? { status: "published", id: saved.id, handles } : { status: "no_write", day };
}
