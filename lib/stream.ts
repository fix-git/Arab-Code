import type { StreamEvent } from "./models";
// Allow only documented text deltas. Never forward provider envelopes, signatures or opaque metadata.
// Split tags and fragmented UTF-8 characters may span several network packets.
export async function* readCompletion(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<StreamEvent> {
  const reader = body.getReader(),
    decoder = new TextDecoder();
  let buf = "",
    hold = "",
    hidden = false,
    seen = false,
    thinking = false,
    finish = "",
    done = false;
  const marker = /<(\/?)think(?:ing)?>/i;
  function visible(text: string, flush = false) {
    hold += text;
    let output = "";
    for (;;) {
      const match = marker.exec(hold);
      if (!match) break;
      if (!hidden) output += hold.slice(0, match.index);
      hidden = !match[1];
      hold = hold.slice(match.index + match[0].length);
    }
    const edge = hold.lastIndexOf("<");
    const partial =
      edge >= 0 &&
      ["<think>", "</think>", "<thinking>", "</thinking>"].some((v) =>
        v.startsWith(hold.slice(edge).toLowerCase()),
      );
    const end = !flush && partial ? edge : hold.length;
    if (!hidden) output += hold.slice(0, end);
    hold = hold.slice(end);
    return output;
  }
  try {
    while (!done) {
      const chunk = await reader.read();
      buf += decoder.decode(chunk.value, { stream: !chunk.done });
      if (chunk.done) buf += "\n";
      const rows = buf.split("\n");
      buf = rows.pop()!;
      if (buf.length > 524288) throw Error("Oversized event");
      for (const line of rows) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (raw === "[DONE]") {
          done = true;
          break;
        }
        if (!raw) continue;
        const packet = JSON.parse(raw);
        if (packet.error) throw Error("Upstream error");
        const choice = packet.choices?.[0];
        if (!choice) continue;
        const delta = choice.delta || {};
        const text = visible(
          typeof delta.content === "string" ? delta.content : "",
        );
        const progress = [
          delta.reasoning_content,
          delta.reasoning,
          delta.thinking,
        ].find(
          (value): value is string =>
            typeof value === "string" && value.length > 0,
        );
        if (!seen && progress) {
          thinking = true;
          yield { phase: "thinking", text: progress };
        } else if (!seen && !thinking && hidden) {
          thinking = true;
          yield { phase: "thinking" };
        }
        if (text && (seen || text.trim())) {
          seen = true;
          yield { phase: "answer", text };
        }
        if (choice.finish_reason) finish = choice.finish_reason;
      }
      if (chunk.done) break;
    }
    const rest = visible("", true);
    if (rest && seen) yield { phase: "answer", text: rest };
    yield {
      phase:
        finish === "length"
          ? "length"
          : !seen || (!done && !finish) || (finish && finish !== "stop")
            ? "error"
            : "done",
    };
  } finally {
    await reader.cancel().catch(() => {});
  }
}
