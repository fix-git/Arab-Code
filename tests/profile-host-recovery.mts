import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

const port = process.env.ARAB_TEST_PHOTO_PORT ?? "3309";
const base = "http://localhost:" + port;
const server = spawn(process.execPath, ["--import", "./tests/fixtures.mts", "node_modules/next/dist/bin/next",
  "start", "--hostname", "127.0.0.1", "--port", port], {
  env: { ...process.env, ARAB_TEST_IMGBB: "1" }, stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
for (const pipe of [server.stdout, server.stderr]) pipe.on("data", data => { log += String(data); });
const display = (source: string) => base + "/api/profile/legacy-image?" + new URLSearchParams({ source });
try {
  for (let ticks = 0; !log.includes("Ready in") && ticks < 80 && server.exitCode === null; ticks++) await wait(100);
  assert.match(log, /Ready in/);
  const shown = await fetch(display("https://i.ibb.co/fixture-good/photo.png"));
  assert.equal(shown.status,200);
  assert.equal(shown.headers.get("content-type"), "image/png");
  assert.equal((await fetch(display("https://i.ibb.co/fixture-outage/photo.png"))).status,404);
  assert.equal((await fetch(display("https://i.ibb.co/never-recorded/photo.png"))).status,404);
  assert.equal((await fetch(display("https://example.invalid/fake.png"))).status,404);
  console.log("PASS readable legacy photo, safe outage fallback, and no open proxy.");
} catch (error) {
  console.error(log);
  throw error;
} finally {
  if (server.exitCode === null) { server.kill(); await once(server,"exit"); }
}
