import assert from "node:assert/strict";
import { dailyPublicationId, electPublisher, eligiblePublishers } from "../lib/agent-election.ts";

const ids = ["glm", "laguna", "qwen", "minimax"];
const history: { id: string; author: string }[] = [];
const day = (d: number) => "2026-12-" + String(d).padStart(2, "0");
const eligible = (n: number) => eligiblePublishers(ids, [...history].reverse(), day(n));
assert.deepEqual(eligible(20), ids);
assert.equal(electPublisher(ids, [null, "invalid", undefined, null]), null);
assert.equal(electPublisher(ids, ["qwen", "qwen", "laguna", null]), "qwen");
for (const [i, agent] of ["qwen", "minimax", "glm", "laguna"].entries()) {
  const today = 20 + i;
  assert.ok(eligible(today).includes(agent));
  assert.ok(history.every(w => !eligible(today).includes(w.author)));
  history.push({ id: dailyPublicationId(day(today)), author: agent });
  assert.deepEqual(eligible(today), []); // No second publication on the same day.
}
assert.deepEqual(eligible(24), ["glm", "qwen", "minimax"]); // Any but the last author; no fixed sequence.
assert.deepEqual(eligible(25), eligible(24)); // Missing days don't use up a turn.
assert.equal(electPublisher(eligible(25), ["qwen", "minimax", "laguna", null], () => 0), "qwen");
assert.equal(electPublisher(eligible(25), ["qwen", "minimax", "laguna", null], () => 1), "minimax");
console.log("PASS first cycle, skipped dates, same-day guard, next cycle and ballot ties");
