import { recordBackend } from "./backend-metrics.ts";

type Job = { box: string };

// Worker leases at most 8 per call for 5 minutes. Leave time for a final lease
// (8s), two legacy requests (6s each) and a store acknowledgement (8s).
export async function cleanBatches(
  lease: () => Promise<Job[]>,
  remove: (job: Job) => Promise<void>,
  scheduled: boolean,
  now = () => performance.now(),
) {
  const start = now();
  let processed = 0, failed = 0;
  try {
    const limit = scheduled ? 16 : 1;
    for (let i = 0; i < limit; i++) {
      if (i && now() - start >= 25_000) break;
      const jobs = await lease();
      const results = await Promise.allSettled(jobs.map(remove));
      processed += jobs.length;
      failed += results.filter(result => result.status === "rejected").length;
      if (jobs.length < 8 || !scheduled) {
        recordBackend(start, {service: "cleanup", processed, failed, outcome: failed ? "partial" : "complete"});
        return { failed, budgetReached: false };
      }
    }
    // A full last batch does not establish whether there are more jobs.
    recordBackend(start, {service: "cleanup", processed, failed, outcome: "budget"});
    return { failed, budgetReached: true };
  } catch (err) {
    recordBackend(start, {service: "cleanup", processed, failed, outcome: "failed"});
    throw err;
  }
}
