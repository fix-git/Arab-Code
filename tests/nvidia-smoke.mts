// Optional live check. Uses a fixed synthetic message and logs only status and phase names.
import { completion, models } from "../lib/models.ts";
import { readCompletion } from "../lib/nvidia.ts";
const key = process.env.NVIDIA_API_KEY?.trim();
if (key && (process.env.VERCEL_ENV === "production" || !process.env.VERCEL)) {
  await Promise.all(
    models
      .filter(
        (m) => process.argv.length < 3 || process.argv.slice(2).includes(m.id),
      )
      .map(async (m) => {
        const payload = completion(m, m.initial, [
          { role: "user", content: "Reply with just the word OK." },
        ]);
        payload.max_tokens = 256;
        const phases = new Set<string>();
        let http = 0;
        try {
          const r = await fetch(
            "https://integrate.api.nvidia.com/v1/chat/completions",
            {
              method: "POST",
              headers: {
                Authorization: "Bearer " + key,
                "Content-Type": "application/json",
                Accept: "text/event-stream",
              },
              body: JSON.stringify(payload),
              redirect: "error",
              signal: AbortSignal.timeout(100000),
            },
          );
          http = r.status;
          if (r.ok && r.body) {
            for await (const event of readCompletion(r.body))
              phases.add(event.phase);
          } else await r.body?.cancel();
        } catch {
          phases.add("interrupted");
        }
        console.log("ModelCheck", m.id, http, [...phases].join(","));
      }),
  );
} else console.log("ModelCheck skipped");
