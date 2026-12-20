// Keep fields closed. No URLs, headers, object keys, exception text or user input.
type Sample =
  | { service: "store"; op: string; outcome: "failed" | "retried" | "slow" | "open"; attempts: number; status?: number }
  | { service: "photo"; outcome: "hit" | "shared" | "read" | "failed" | "missing" }
  | { service: "cleanup"; outcome: "complete" | "partial" | "failed" | "budget"; processed: number; failed: number };

export function recordBackend(start: number, sample: Sample) {
  try {
    const ms = Math.max(0, Math.round(performance.now() - start));
    const event = JSON.stringify({ kind: "backend", ...sample, ms });
    if (["failed", "partial", "budget", "open"].includes(sample.outcome)) console.error(event);
    else if (sample.service !== "photo" || ms >= 1500 || Math.random() < 0.05) console.info(event);
  } catch {
    // A logging failure cannot change the result of a request.
  }
}
