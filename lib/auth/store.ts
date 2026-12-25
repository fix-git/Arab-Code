import "server-only";
import { recordBackend } from "../backend-metrics.ts";
import { sendCommand, StoreResponseError } from "./store-transport.ts";
import { createPrivateKey, sign } from "node:crypto";
import type { Command } from "../../db/worker";
import { securityEvent } from "../security-log.ts";

const storeUrl = "https://arab-code-store.arab-code-bmg.workers.dev/v1";

// Only read-only (or naturally idempotent) commands may be retried: retrying
// a mutation could duplicate writes. Mutations fail fast and surface an error.
const RETRYABLE = new Set([
  "lookup", "session", "view", "deviceSessions", "passwordRecord",
  "storedPhotoExists", "adminAccess", "featuredFeed", "followList",
  "sitemapIndex",
]);

// Minimal warm-instance circuit breaker: after repeated worker failures,
// fail fast for a short window instead of piling up timeouts.
let consecutiveFailures = 0;
let circuitOpenUntil = 0;

// Parsing the DER signing key on every command is wasted work on warm
// instances; cache it, keyed by the raw env value so rotation still applies.
let cachedSigningRaw: string | undefined;
let cachedSigningKey: ReturnType<typeof createPrivateKey> | undefined;
function signingKey(raw: string) {
  if (raw !== cachedSigningRaw) {
    cachedSigningRaw = raw;
    cachedSigningKey = createPrivateKey({
      key: Buffer.from(raw, "base64"),
      format: "der",
      type: "pkcs8",
    });
  }
  return cachedSigningKey!;
}

async function attempt(body: string, time: string, signature: string, signal: AbortSignal) {
  const result = await fetch(storeUrl, {
    method: "POST",
    body,
    headers: {
      "content-type": "application/json",
      "x-signature": signature,
      "x-time": time,
    },
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (!result.ok) {
    await result.body?.cancel().catch(() => {});
    throw new StoreResponseError(result.status);
  }
  return result.json();
}

export async function store<T>(cmd: Command): Promise<T> {
  const start = performance.now();
  const raw = process.env.ARAB_DB_SIGNING_KEY;
  if (!raw) throw new Error("Database configuration unavailable");
  if (Date.now() < circuitOpenUntil) {
    recordBackend(start, {service: "store", op: cmd.op, outcome: "open", attempts: 0});
    throw new Error("Database unavailable");
  }
  const key = signingKey(raw);
  const body = JSON.stringify(cmd);
  let attempts = 0;
  try {
    const out = await sendCommand<T>(RETRYABLE.has(cmd.op), async (signal, attemptNumber) => {
      attempts = attemptNumber;
      const time = Date.now().toString();
      const signature = sign("sha256", Buffer.from(time + "." + body), {
        key,
        dsaEncoding: "ieee-p1363",
      }).toString("base64");
      return attempt(body, time, signature, signal);
    });
    consecutiveFailures = 0;
    if (attempts > 1 || performance.now() - start >= 1500) {
      recordBackend(start, { service: "store", op: cmd.op, attempts, outcome: attempts > 1 ? "retried" : "slow" });
    }
    return out;
  } catch (err) {
    const status = err instanceof StoreResponseError ? err.status : undefined;
    recordBackend(start, {service: "store", op: cmd.op, outcome: "failed", attempts, status});
    // An invalid command does not mean the entire store is down.
    if ((!status || status >= 500 || status === 408) && ++consecutiveFailures >= 5) {
      circuitOpenUntil = Date.now() + 15000;
      consecutiveFailures = 0;
      securityEvent("db_circuit_open", { op: cmd.op });
    } else {
      securityEvent("db_unavailable", { op: cmd.op });
    }
    throw err;
  }
}
