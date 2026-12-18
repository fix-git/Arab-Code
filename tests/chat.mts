import assert from "node:assert/strict";
import {
  completion,
  routes,
  budget,
  agentTurn,
  requestedSearch,
} from "../lib/agents.ts";
import { models } from "../lib/models.ts";
import { readCompletion } from "../lib/stream.ts";
const test = [{ role: "user", content: "Hi" }] as const;
for (const m of models) {
  for (const mode of m.modes) {
    const body = completion(m, mode, [...test]);
    assert.equal(body.model, routes[m.id]);
    assert.equal(body.stream, true);
    if (m === models[0]) assert.equal(body.reasoning_effort, mode);
    else if (m.id === "minimax")
      assert.equal(body.chat_template_kwargs.reasoning_effort, mode);
    else assert.equal(body.chat_template_kwargs.enable_thinking, mode === "on");
  }
}
async function run(chunks: object[], complete = true) {
  const s =
    chunks
      .map(
        (delta) =>
          "data: " + JSON.stringify({ choices: [{ delta }] }) + "\r\n\r\n",
      )
      .join("") + (complete ? "data: [DONE]" : "");
  const src = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of new TextEncoder().encode(s))
        controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  return Array.fromAsync(readCompletion(src));
}
const split = await run([
  { reasoning_content: "نص النموذج", signature: "private" },
  { content: "<thi" },
  { content: "nk>hidden again</th" },
  { content: "ink>أهلاً" },
  { content: " <div>" },
]);
assert.deepEqual(split, [
  { phase: "thinking", text: "نص النموذج" },
  { phase: "answer", text: "أهلاً" },
  { phase: "answer", text: " <div>" },
  { phase: "done" },
]);
assert.deepEqual(await run([{ content: "<thinking>private" }]), [
  { phase: "thinking" },
  { phase: "error" },
]);
assert.equal((await run([{ content: "part" }], false)).at(-1)?.phase, "error");
console.log(
  "PASS model configuration, fragmented UTF-8 SSE, thinking status, interrupted streams",
);
assert.equal(budget("glm"), 300000);
assert.equal(budget("minimax"), 110000);
assert.equal(models.length, 4);
async function* output(text: string) {
  for (const ch of text) yield { phase: "answer" as const, text: ch };
  yield { phase: "done" as const };
}
const lookup = agentTurn(output("<search>html</search>"), true);
assert.deepEqual(await lookup.next(), { done: true, value: "html" });
await assert.rejects(agentTurn(output("<search>html</search>"), false).next());
const shown = await Array.fromAsync(
  agentTurn(output("<summary>خطة قصيرة</summary>\nOK"), true),
);
assert.equal(shown[0].phase, "summary");
assert.equal(shown[0].text, "خطة قصيرة");
assert.equal(
  shown
    .filter((t) => t.phase === "answer")
    .map((t) => t.text)
    .join("")
    .trim(),
  "OK",
);
assert.equal(shown.at(-1)?.phase, "done");
console.log("PASS agent loop, summary framing, timeouts and model modes");
assert.equal(
  requestedSearch(
    "ابحث في أعمال Arab code المنشورة عن مشاريع ويب وورّيني الأنسب للمبتدئين.",
  ),
  "مشاريع ويب",
);
assert.equal(
  requestedSearch(
    "Search the public Arab code catalog for web projects suitable for beginners.",
  ),
  "web projects",
);
assert.equal(requestedSearch("explain this function"), undefined);
const progressive = await Array.fromAsync(
  agentTurn(
    output(
      "<summary>Use the project index to find a relevant example.</summary>Done.",
    ),
    true,
  ),
);
const parts = progressive.filter((e) => e.phase === "summary");
assert.ok(parts.length > 1);
assert.ok(parts.every((e) => !e.text!.includes("<")));
assert.equal(
  parts.at(-1)?.text,
  "Use the project index to find a relevant example.",
);
const empty = await Array.fromAsync(
  agentTurn(output("<summary>Preview only</summary>"), true),
);
assert.equal(empty.at(-1)?.phase, "error");

const sequence = await run([
  { reasoning_content: "جزء " },
  { reasoning_content: "ثانٍ", content: "جواب" },
  { reasoning_content: "too late" },
]);
assert.deepEqual(sequence, [
  { phase: "thinking", text: "جزء " },
  { phase: "thinking", text: "ثانٍ" },
  { phase: "answer", text: "جواب" },
  { phase: "done" },
]);
assert.deepEqual(
  await run([{ reasoning: { encrypted: "omitted" }, content: "ok" }]),
  [{ phase: "answer", text: "ok" }, { phase: "done" }],
);
