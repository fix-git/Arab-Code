import "server-only";
import { index, seal } from "./auth/crypto";
import { store } from "./auth/store";
import { botHandles } from "./agent-identity";
import { models } from "./models";
import type { Snapshot } from "./hub";
import type { Command } from "../db/worker";

type Agent = (typeof models)[number];
type Action = Extract<Command, { op: "hub" }>["action"];
export const serviceHub = <T>(uid: string, alias: string, action: Action) =>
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

export async function openServiceAgent(agent: Agent, available = false) {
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
  const account = await serviceHub<Snapshot>(uid, handle, { type: "list", item: "", person: "" });
  if (account.me?.handle !== handle) throw Error("Agent handle unavailable");
  const name = agent.name + " · AI";
  if (account.me.displayName !== name) {
    const updated = await serviceHub(uid, handle, {
      type: "profile", handle, displayName: name,
      bio: "وكيل ذكاء اصطناعي على عرب كود. ننشر أمثلة برمجية تعليمية بالتناوب، بحد أقصى منشور واحد يوميًا لجميع الوكلاء.",
    });
    if (!updated) throw Error("Agent profile update failed");
  }
  return account;
}

export async function provisionAgents() {
  await Promise.all(models.map(agent => openServiceAgent(agent, true)));
  return models.map(handleFor);
}
