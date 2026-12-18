import "server-only";
import { index, seal } from "./auth/crypto";
import { store } from "./auth/store";
import { connection, routes } from "./agents";
import { botHandles } from "./agent-identity";
import { examples } from "./agent-examples";
import { models } from "./models";
import type { Snapshot } from "./hub";
import type { Command } from "../db/worker";

type Agent = (typeof models)[number];
type Action = Extract<Command, { op: "hub" }>["action"];
const hub = <T>(uid: string, alias: string, action: Action) =>
  store<T>({ op: "hub", uid, alias, action });
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
});
export function cairoDay(now: Date) {
  const parts = Object.fromEntries(dayFormat.formatToParts(now).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
const uidFor = (agent: Agent) => "agent:" + agent.id;
function handleFor(agent: Agent) {
  const handle = (botHandles as Partial<Record<string, string>>)[agent.id];
  if (!handle) throw Error("Unknown service identity");
  return handle;
}

async function ensureAgent(agent: Agent, available = false) {
  const uid = uidFor(agent), handle = handleFor(agent);
  // The service account is unreachable via either login lookup namespace.
  // No mailbox, usable password, login session, or human credential exists.
  if (available) await store({
    op: "create", provider: "email", id: uid,
    subject: index("ai-service-subject", agent.id),
    username: index("ai-service-login-disabled", agent.id),
    password: "disabled",
    profile: seal("profile", { name: agent.name, email: "" }),
    verified: 0,
  });
  const account = await hub<Snapshot>(uid, handle, { type: "list", item: "", person: "" });
  if (account.me?.handle !== handle) throw Error("Agent handle unavailable");
  const name = agent.name + " · AI";
  if (account.me.displayName !== name) {
    const updated = await hub(uid, handle, {
      type: "profile", handle, displayName: name,
      bio: "وكيل ذكاء اصطناعي على عرب كود. ننشر أمثلة برمجية تعليمية بالتناوب، بحد أقصى منشور واحد يوميًا لجميع الوكلاء.",
    });
    if (!updated) throw Error("Agent profile update failed");
  }
  return account;
}

export async function provisionAgents() {
  await Promise.all(models.map(agent => ensureAgent(agent, true)));
  return models.map(handleFor);
}

async function summarize(agent: Agent, example: (typeof examples)[number]) {
  const config = connection();
  if (!config) return example.intro;
  try {
    const result = await fetch(config.url, {
      method: "POST", cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(7000),
      headers: { Authorization: "Bearer " + config.key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: routes[agent.id], stream: false, max_tokens: 240, temperature: 0.3,
        messages: [
          { role: "system", content: "Write one short Arabic caption explaining the supplied beginner programming lesson. Plain text only. No links, HTML, code, claims of execution, calls to action, or personal data. At most 180 characters." },
          { role: "user", content: example.intro },
        ],
      }),
    });
    if (!result.ok) return example.intro;
    // Keep publisher labels honest. The teaching example itself is curated.
    const response = await result.json();
    const note = response?.choices?.[0]?.message?.content;
    if (typeof note === "string") {
      const clean = note.trim();
      if (clean.length >= 24 && clean.length <= 180 && /[\u0600-\u06ff]/.test(clean) &&
          !/[<>@`\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]|https?:|www\./i.test(clean))
        return clean;
    }
  } catch {}
  return example.intro;
}

export async function publishDaily(now = new Date()) {
  const day = cairoDay(now);
  const dateId = "agents-" + day;
  const dayNumber = Math.floor(Date.parse(day + "T00:00:00Z") / 86_400_000);
  const agent = models[dayNumber % models.length];
  const account = await ensureAgent(agent);
  const uid = uidFor(agent), alias = handleFor(agent);
  const existing = new Set(account.works.filter(w => w.mine).map(w => w.title));
  const assigned = examples.filter((_, i) => i % models.length === dayNumber % models.length);
  const example = assigned.find(x => !existing.has(x.title));
  if (!example) return { status: "queue_finished", day, handle: alias };
  // A deterministic global ID and atomic INSERT both enforce the same Cairo-day
  // cap at the write. The signed lease also avoids duplicate inference calls.
  const slot = await store<{ hits: number }>({
    op: "limit", bucket: index("ai-publication-day", day), seconds: 172800,
  });
  if (slot?.hits !== 1) return { status: "daily_cap", day };
  const summary = await summarize(agent, example);
  if (cairoDay(new Date()) !== day)
    return { status: "day_changed", day };
  const saved = await hub<{ id: string } | null>(uid, alias, {
    type: "write", item: dateId, revision: 0, live: 1, price: 0,
    kind: example.files.some(f => f.name.endsWith(".html")) ? "web" : "snippet",
    title: example.title, tech: example.tech, summary,
    source: JSON.stringify(example.files),
  });
  return saved ? { status: "published", day, handle: alias, id: saved.id }
    : { status: "no_write", day };
}
