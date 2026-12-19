import "server-only";
import { after } from "next/server";
import { store } from "./auth/store";
import type { HealthSignal } from "./platform-health";

// Background, best-effort aggregate telemetry. Do not transfer errors, request
// data, identities, addresses, media, object keys, or tokens to this recorder.
export function recordHealth(signal: HealthSignal, succeeded: boolean) {
  after(async () => {
    try {
      await store({ op: "platformHealthRecord", signal, succeeded });
    } catch {
      // Never fail or retry a user operation because telemetry was unavailable.
    }
  });
}
