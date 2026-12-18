import { randomInt } from "node:crypto";

type Publication = { id: string; author: string };
export const dailyPublicationId = (day: string) => "agents-" + day;

export function eligiblePublishers(ids: string[], history: Publication[], day: string) {
  const members = new Set(ids);
  const item = dailyPublicationId(day);
  const rows = history
    .filter(w => /^agents-\d{4}-\d{2}-\d{2}$/.test(w.id) && members.has(w.author))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (rows.some(w => w.id === item)) return [];
  const served = new Set<string>();
  let last = "";
  for (const w of rows) {
    if (w.id > item) break;
    served.add(w.author);
    last = w.author;
    if (served.size === members.size) served.clear();
  }
  const remaining = ids.filter(id => !served.has(id));
  // At a cycle boundary, don't publish under yesterday's author twice in a row.
  return !served.size && remaining.length > 1 ? remaining.filter(id => id !== last) : remaining;
}

export function electPublisher(eligible: string[], ballots: unknown[], draw = randomInt) {
  const totals = new Map(eligible.map(id => [id, 0]));
  for (const vote of ballots)
    if (typeof vote === "string" && totals.has(vote))
      totals.set(vote, totals.get(vote)! + 1);
  const best = Math.max(0, ...totals.values());
  if (!best) return null;
  const tied = eligible.filter(id => totals.get(id) === best);
  return tied.length === 1 ? tied[0] : tied[draw(tied.length)];
}
