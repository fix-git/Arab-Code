import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
const verify = process.argv.includes("--verify-email");
const collab = process.argv.includes("--agent-collaboration");
if (collab) process.env.ARAB_TEST_COLLAB = "1";
const out = verify ? mkdtempSync(join(tmpdir(), "arab-email-test-")) : "";
if (verify) process.env.ARAB_TEST_EMAIL_OUT = join(out, "message.json");
const server = spawn(
  process.execPath,
  [
    "--import",
    "./tests/fixtures.mts",
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3281",
  ],
  { stdio: ["ignore", "pipe", "inherit"] },
);
try {
  let ready = false;
  server.stdout.on("data", (chunk) => {
    if (chunk.toString().includes("Ready in")) ready = true;
  });
  for (let i = 0; i < 150 && !ready && server.exitCode === null; i++)
    await wait(100);
  if (!ready)
    throw Error(
      "Local Next server unavailable. Run npm run build and free port 3281 first.",
    );
  if (collab) await import("./agent-collaboration.mts");
  else if (verify) await import("./email-verification.mts");
  else await import("./auth.mts");
} finally {
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  if (out) rmSync(out, { recursive: true, force: true });
}
