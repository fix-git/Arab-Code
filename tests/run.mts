import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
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
  await import("./auth.mts");
} finally {
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
}
