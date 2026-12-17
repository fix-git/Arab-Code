import "server-only";
import { createPrivateKey, sign } from "node:crypto";
import type { Command } from "../../db/worker";

const storeUrl = "https://arab-code-store.arab-code-bmg.workers.dev/v1";
export async function store<T>(cmd: Command): Promise<T> {
  const raw = process.env.ARAB_DB_SIGNING_KEY;
  if (!raw) throw new Error("Database configuration unavailable");
  const key = createPrivateKey({
    key: Buffer.from(raw, "base64"),
    format: "der",
    type: "pkcs8",
  });
  const body = JSON.stringify(cmd),
    time = Date.now().toString();
  const signature = sign("sha256", Buffer.from(time + "." + body), {
    key,
    dsaEncoding: "ieee-p1363",
  }).toString("base64");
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
  return result.json() as Promise<T>;
}
