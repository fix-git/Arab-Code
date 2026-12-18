// Optional live check. Uses a fixed synthetic message and logs only status and phase names.
import { models } from "../lib/models.ts";
import { readCompletion } from "../lib/stream.ts";
import { completion, connection, budget, agentTurn } from "../lib/agents.ts";
const config = connection();
if (
  config &&
  (process.env.VERCEL_ENV === "production" || !process.env.VERCEL)
) {
  await Promise.all(
    models
      .filter(
        (m) => process.argv.length < 3 || process.argv.slice(2).includes(m.id),
      )
      .map(async (m) => {
        const started = Date.now();
        const payload = completion(m, m.initial, [
          {
            role: "user",
            content:
              "Briefly explain a safe way to validate a positive integer in TypeScript in two sentences.",
          },
        ]);
        payload.max_tokens = 1024;
        const phases = new Set<string>();
        let http = 0;
        try {
          const r = await fetch(config.url, {
            method: "POST",
            headers: {
              Authorization: "Bearer " + config.key,
              "Content-Type": "application/json",
              Accept: "text/event-stream",
            },
            body: JSON.stringify(payload),
            redirect: "error",
            signal: AbortSignal.timeout(budget(m.id)),
          });
          http = r.status;
          if (r.ok && r.body) {
            for await (const event of agentTurn(readCompletion(r.body), true))
              phases.add(
                event.phase === "thinking" && event.text?.trim()
                  ? "thinking-text"
                  : event.phase,
              );
          } else await r.body?.cancel();
        } catch {
          phases.add("interrupted");
        }
        console.log(
          "ModelCheck",
          m.id,
          http,
          [...phases].join(","),
          Date.now() - started,
        );
      }),
  );
} else console.log("ModelCheck skipped");
