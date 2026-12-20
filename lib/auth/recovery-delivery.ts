import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";

type Result = { accepted: boolean; status: number; attempts: number };

// One idempotency key per logical message, shared by both network attempts.
// Never send the address, code, provider body or error text to application logs.
export async function deliverRecovery(body: string, key: string): Promise<Result> {
  const id = randomUUID();
  for (let attempts = 1; ; attempts++) {
    let status = 0;
    let delay = 500;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST", redirect: "error", cache: "no-store",
        signal: AbortSignal.timeout(7000),
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "Idempotency-Key": id },
        body,
      });
      status = res.status;
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (typeof data?.id === "string" && data.id) return {accepted: true, status, attempts};
      } else {
        await res.body?.cancel().catch(() => {});
        const retry = Number(res.headers.get("retry-after"));
        if (![408,429,500,502,503,504].includes(status) || retry > 3 || !Number.isFinite(retry))
          return {accepted: false, status, attempts};
        delay = Math.max(delay, retry * 1000);
      }
    } catch {
      // The provider may have accepted a message even if its response was lost.
    }
    if (attempts === 2) return {accepted: false, status, attempts};
    await wait(delay);
  }
}
