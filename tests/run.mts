import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
const verify = process.argv.includes("--verify-email");
const name = process.argv.find(arg => arg.startsWith("--suite="))?.slice(8);
if (!name && !verify) process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS = "1";
if (name === "appeals" || name === "comment-actions") process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS = "github";
const suites = {
  appeals: () => import("./appeals.mts"),
  moderation: () => import("./safety-moderation.mts"),
  oauth: () => import("./oauth-provider.mts"),
  guardian: () => import("./groq-guardian.mts"),
  turnstile: () => import("./turnstile.mts"),
  "comment-actions": () => import("./admin-comment-actions.mts"),
  "email-collision": () => import("./auth-email-collision.mts"),
};
if (name && (!Object.hasOwn(suites,name) || verify || process.env.ARAB_TEST_AGENT_PROBE))
  throw Error("Unknown or incompatible test suite");
if (name) {
  process.env.ARAB_TEST_BASE = "http://localhost:3281";
  process.env.ARAB_ADMIN_OWNER_EMAIL = "qa@example.invalid";
}
if (name === "guardian" || name === "comment-actions") process.env.ARAB_TEST_SAFETY_REPORTS = "1";
if (name === "email-collision") {
  process.env.ARAB_TEST_EMAIL_COLLISION = "1";
  process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS = "";
}
if (name === "oauth") {
  process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS = "google";
  process.env.ARAB_OAUTH_PROVIDER = "1";
  await import("./backend-reliability.mts");
}
if(name==="turnstile")process.env.ARAB_TEST_TURNSTILE="1";
if (!existsSync(".next/BUILD_ID"))
  throw Error(
    "No production build found. Run `npm run build` before `npm run test:auth`.",
  );
const out = verify ? mkdtempSync(join(tmpdir(), "arab-email-test-")) : "";
if (verify) {
  process.env.ARAB_TEST_EMAIL_OUT = join(out, "message.json");
  process.env.ARAB_TEST_PASSWORD_RESET = "1";
  process.env.ARAB_TEST_BASE = "http://localhost:3281";
}
const server = spawn(
  process.execPath,
  [
    ...(name === "oauth" ? ["--trace-deprecation"] : []),
    "--import",
    "./tests/fixtures.mts",
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3281",
  ],
  { stdio: ["ignore", "pipe", "pipe"] },
);
let deprecatedUrl = false;
let tail = "";
server.stderr.on("data", chunk => {
  process.stderr.write(chunk);
  const text = tail + chunk.toString();
  if (text.includes("DEP0169")) deprecatedUrl = true;
  tail = text.slice(-8);
});
try {
  let ready = false;
  let startup = "";
  server.stdout.on("data", chunk => {
    startup = (startup + chunk.toString()).slice(-2048);
    if (startup.includes("Ready in")) ready = true;
  });
  for (let i = 0; i < 150 && !ready && server.exitCode === null; i++)
    await wait(100);
  if (!ready)
    throw Error(
      "Local Next server unavailable. Run npm run build and free port 3281 first.",
    );
  if (verify) {
    await import("./recovery-delivery.mts");
    await import("./email-verification.mts");
    await import("./password-reset.mts");
  }
  else if (process.env.ARAB_TEST_AGENT_PROBE) await import("./agent-output-probe.mts");
  else if (name) await suites[name as keyof typeof suites]();
  else await import("./auth.mts");
} finally {
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  if (out) rmSync(out, { recursive: true, force: true });
}
if (name === "oauth" && deprecatedUrl) throw Error("OAuth triggered deprecated URL parsing");
