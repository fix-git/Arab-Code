import "server-only";
import { createPrivateKey, sign } from "node:crypto";
import type { Command } from "../../db/worker";
import { securityEvent } from "../security-log.ts";

const storeUrl = "https://arab-code-store.arab-code-bmg.workers.dev/v1";

// Only read-only (or naturally idempotent) commands may be retried: retrying
// a mutation could duplicate writes. Mutations fail fast and surface an error.
const RETRYABLE = new Set([
  "lookup", "session", "view", "deviceSessions", "passwordRecord",
  "adminAccess", "featuredFeed", "followList", "resetPrepare",
]);

// Minimal warm-instance circuit breaker: after repeated worker failures,
// fail fast for a short window instead of piling up 8s timeouts.
let consecutiveFailures = 0;
let circuitOpenUntil = 0;

async function attempt(body: string, time: string, signature: string) {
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
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) throw new Error("Database unavailable");
  return result.json();
}

export async function store<T>(cmd: Command): Promise<T> {
  const raw = process.env.ARAB_DB_SIGNING_KEY;
  if (!raw) throw new Error("Database configuration unavailable");
  if (Date.now() < circuitOpenUntil) throw new Error("Database unavailable");
  const key = createPrivateKey({
    key: Buffer.from(raw, "base64"),
    format: "der",
    type: "pkcs8",
  });
  const body = JSON.stringify(cmd);
  const attempts = RETRYABLE.has(cmd.op) ? 3 : 1;
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) {
      const backoff = 120 * 2 ** (i - 1) + Math.floor(Math.random() * 80);
      await new Promise((r) => setTimeout(r, backoff));
    }
    try {
      const time = Date.now().toString();
      const signature = sign("sha256", Buffer.from(time + "." + body), {
        key,
        dsaEncoding: "ieee-p1363",
      }).toString("base64");
      const out = (await attempt(body, time, signature)) as T;
      consecutiveFailures = 0;
      return out;
    } catch (err) {
      lastError = err;
    }
  }
  consecutiveFailures++;
  if (consecutiveFailures >= 5) {
    circuitOpenUntil = Date.now() + 15000;
    consecutiveFailures = 0;
    securityEvent("db_circuit_open", { op: cmd.op });
  } else {
    securityEvent("db_unavailable", { op: cmd.op });
  }
  throw lastError instanceof Error ? lastError : new Error("Database unavailable");
}
