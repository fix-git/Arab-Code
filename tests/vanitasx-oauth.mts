import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

// Isolated VanitasX OAuth flow against the fixture server (requires a
// production build first: npm run build). The fixture mocks the VanitasX
// token + userinfo endpoints and verifies the PKCE challenge.
const base = "http://localhost:3345";
const app = spawn(process.execPath, [
  "--import", "./tests/fixtures.mts", "node_modules/next/dist/bin/next",
  "start", "--hostname", "127.0.0.1", "--port", "3345",
], { stdio: ["ignore", "pipe", "inherit"] });

const headers = (cookie = "") => ({ Origin: base, "Content-Type": "application/json", cookie });
const start = (lang = "en") => fetch(base + "/api/auth/start/vanitasx", {
  method: "POST", headers: headers(), body: JSON.stringify({ lang }),
});
const cookieOf = (r: Response, name: string) =>
  r.headers.getSetCookie().find((line) => line.startsWith("__Host-arab-" + name + "="))?.split(";")[0] || "";

async function signIn(lang = "en") {
  const started = await start(lang);
  assert.equal(started.status, 200);
  const { url } = await started.json();
  const authorize = new URL(url);
  assert.equal(authorize.hostname, "vanitasx.com");
  assert.equal(authorize.pathname, "/oauth/consent");
  assert.equal(authorize.searchParams.get("client_id"), "vanitasx-test");
  assert.equal(authorize.searchParams.get("response_type"), "code");
  assert.equal(authorize.searchParams.get("code_challenge_method"), "S256");
  // Same as google/github: the redirect URI always uses the canonical origin.
  assert.equal(
    authorize.searchParams.get("redirect_uri"),
    "https://arabcode.bmg-inc.web.id/api/auth/callback/vanitasx",
  );
  const challenge = authorize.searchParams.get("code_challenge");
  assert.ok(challenge);
  // Fixture convention (shared with google/github): code = "<challenge>.<nonce>".
  const callback = await fetch(
    base + "/api/auth/callback/vanitasx?code=" + encodeURIComponent(challenge + ".nonce") +
      "&state=" + authorize.searchParams.get("state"),
    { headers: headers(cookieOf(started, "oauth")), redirect: "manual" },
  );
  assert.equal(callback.status, 303);
  assert.equal(new URL(callback.headers.get("location")!, base).pathname, "/" + lang + "/home");
  const session = cookieOf(callback, "session");
  assert.ok(session, "session cookie issued");
  return session;
}

/** Sign in through the direct GET entry link (redirect + sealed cookie). */
async function signInViaLink() {
  const started = await fetch(base + "/api/auth/start/vanitasx", {
    headers: { Cookie: "arab-lang=en", "Sec-Fetch-Site": "same-origin" },
    redirect: "manual",
  });
  assert.equal(started.status, 302);
  const authorize = new URL(started.headers.get("location") || "");
  assert.equal(authorize.hostname, "vanitasx.com");
  assert.equal(authorize.pathname, "/oauth/consent");
  const challenge = authorize.searchParams.get("code_challenge");
  assert.ok(challenge);
  const callback = await fetch(
    base + "/api/auth/callback/vanitasx?code=" + encodeURIComponent(challenge + ".nonce") +
      "&state=" + authorize.searchParams.get("state"),
    { headers: headers(cookieOf(started, "oauth")), redirect: "manual" },
  );
  assert.equal(callback.status, 303);
  const session = cookieOf(callback, "session");
  assert.ok(session, "session cookie issued via direct link");
  return session;
}

try {
  let ready = false;
  app.stdout.on("data", (chunk) => { if (chunk.toString().includes("Ready in")) ready = true; });
  for (let i = 0; i < 150 && !ready && app.exitCode === null; i++) await wait(100);
  assert.ok(ready, "Run npm run build before this isolated test");

  const first = await signIn();
  assert.equal((await fetch(base + "/en/home", { headers: headers(first), redirect: "manual" })).status, 200);

  // Returning user: same VanitasX subject signs in again (via the direct
  // GET entry link this time) instead of erroring.
  const second = await signInViaLink();
  assert.notEqual(second, first);
  assert.equal((await fetch(base + "/en/home", { headers: headers(second), redirect: "manual" })).status, 200);

  const arabic = await signIn("ar");
  assert.equal((await fetch(base + "/ar/home", { headers: headers(arabic), redirect: "manual" })).status, 200);

  // Wrong state is rejected before any token exchange.
  const started = await start();
  const { url } = await started.json();
  const state = new URL(url).searchParams.get("state");
  const forged = await fetch(base + "/api/auth/callback/vanitasx?code=x&state=forged-" + state, {
    headers: headers(cookieOf(started, "oauth")), redirect: "manual",
  });
  assert.equal(forged.status, 303);
  assert.match(forged.headers.get("location") || "", /error=oauth/);
  assert.ok(!cookieOf(forged, "session").includes("=") || cookieOf(forged, "session").endsWith("="),
    "no session issued on forged state");

  console.log("PASS vanitasx oauth: authorize params + PKCE, code exchange, userinfo identity, returning sign-in, state rejection");
} finally {
  if (app.exitCode === null) {
    app.kill();
    await once(app, "exit");
  }
}
