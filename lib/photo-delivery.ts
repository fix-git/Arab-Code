import { recordBackend } from "./backend-metrics.ts";

// Only for the display route. Verification after uploads and deletions must
// always read Storage directly. IDs are random and never reused for new files.
export function photoDelivery(
  exists: (id: string) => Promise<boolean>,
  read: (id: string) => Promise<Buffer | null>,
  now = Date.now,
) {
  const recent = new Map<string, { bytes: Buffer; until: number }>();
  const pending = new Map<string, Promise<Buffer | null>>();
  return async (id: string) => {
    const start = performance.now();
    const missing = () => {
      recent.delete(id);
      recordBackend(start, { service: "photo", outcome: "missing" });
      return null;
    };
    try {
      // Never cache authorization, missing objects or service failures.
      if (!await exists(id)) return missing();
      const time = now();
      for (const [key, entry] of recent) if (entry.until <= time) recent.delete(key);
      const cached = recent.get(id);
      if (cached) {
        recordBackend(start, { service: "photo", outcome: "hit" });
        return cached.bytes;
      }
      let task = pending.get(id);
      const shared = !!task;
      if (!task) {
        task = read(id).finally(() => pending.delete(id));
        pending.set(id, task);
      }
      const bytes = await task;
      // A replacement may have committed during the transfer.
      if (!bytes || !await exists(id)) return missing();
      // At most 16 verified 512 KiB objects per warm process, for 15 seconds.
      if (!recent.has(id) && recent.size >= 16) recent.delete(recent.keys().next().value!);
      recent.set(id, { bytes, until: time + 15_000 });
      recordBackend(start, { service: "photo", outcome: shared ? "shared" : "read" });
      return bytes;
    } catch (err) {
      recordBackend(start, { service: "photo", outcome: "failed" });
      throw err;
    }
  };
}
