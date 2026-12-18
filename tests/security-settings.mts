import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";

const base = "http://localhost:3297";
const app = spawn(process.execPath, [
  "--import", "./tests/fixtures.mts", "node_modules/next/dist/bin/next",
  "start", "--hostname", "127.0.0.1", "--port", "3297",
], { stdio: ["ignore", "pipe", "inherit"] });
function cookie(r: Response) {
  const header = r.headers.getSetCookie().find((v) => v.startsWith("__Host-arab-session="));
  assert.ok(header);
  assert.match(header, /HttpOnly/i);
  assert.match(header, /Secure/i);
  assert.match(header, /SameSite=lax/i);
  return header.split(";")[0];
}
function post(path: string, data: unknown, session: string = "", target: string = base, device: string = "") {
  return fetch(base + path, { method: "POST", headers: {
    "Content-Type": "application/json", Origin: target, Cookie: session, "User-Agent": device,
  }, body: JSON.stringify(data) });
}
const endpoint = "/api/settings/security";
const devices = (session: string) => fetch(base + endpoint, { headers: { Cookie: session } });
const row = { email: "test@example.invalid", username: "demo_settings", password: randomBytes(18).toString("hex") };
const mobile = "Mozilla/5.0 (Linux; Android 12; Example) Chrome/137.0 Safari/537.36";
const laptop = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/120.0";
try {
  let ready = false;
  app.stdout.on("data", (chunk) => { if (chunk.toString().includes("Ready in")) ready = true; });
  for (let i = 0; i < 150 && !ready && app.exitCode === null; i++) await wait(100);
  assert.ok(ready, "Run npm run build before this isolated test");
  assert.equal((await devices("")).status, 401);
  const account = await post("/api/auth/register", row, "", base, mobile);
  assert.equal(account.status, 200);
  const thisDevice = cookie(account);
  const secondDevice = cookie(await post("/api/auth/login", row, "", base, laptop));
  const otherPerson = cookie(await post("/api/auth/register", {
    ...row, email: "other@example.invalid", username: "other_settings",
  }));
  const list = (await (await devices(thisDevice)).json()).sessions;
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((row: { current: boolean; device: string }) => [row.current, row.device]), [
    [true, "Chrome · Android"], [false, "Firefox · Windows"],
  ]);
  assert.ok(list[0].createdAt > 0);
  assert.ok(list[0].expiresAt > list[0].createdAt);
  assert.ok(!("token_hash" in list[0]) && !JSON.stringify(list).includes("Example"));
  assert.equal((await post(endpoint, {action: "revoke", id: list[1].id}, otherPerson)).status, 404);
  assert.equal((await post(endpoint, {action: "revoke", id: list[1].id}, thisDevice, "https://example.invalid")).status, 403);
  assert.equal((await post(endpoint, {action: "revoke", id: list[0].id}, thisDevice)).status, 400);
  assert.equal((await post(endpoint, {action: "revoke", id: list[1].id}, thisDevice)).status, 200);
  assert.equal((await devices(secondDevice)).status, 401);

  const otherBeforeChange = cookie(await post("/api/auth/login", row, "", base, laptop));
  const change = { action: "password", currentPassword: row.password, newPassword: randomBytes(18).toString("hex") };
  assert.equal((await post(endpoint, {...change, currentPassword: "wrong password"}, thisDevice)).status, 400);
  assert.equal((await post(endpoint, {...change, newPassword: "short"}, thisDevice)).status, 400);
  const changed = await post(endpoint, change, thisDevice, base, mobile);
  assert.equal(changed.status, 200);
  const rotated = cookie(changed);
  assert.notEqual(rotated, thisDevice);
  assert.equal((await devices(thisDevice)).status, 401);
  assert.equal((await devices(otherBeforeChange)).status, 401);
  assert.equal((await devices(otherPerson)).status, 200);
  const active = (await (await devices(rotated)).json()).sessions;
  assert.equal(active.length, 1);
  assert.equal(active[0].current, true);
  assert.equal((await post("/api/auth/login", row)).status, 401);
  const extra = cookie(await post("/api/auth/login", {...row, password: change.newPassword}, "", base, laptop));
  assert.equal((await post(endpoint, {action: "revokeOthers"}, rotated)).status, 200);
  assert.equal((await devices(extra)).status, 401);
  assert.equal((await devices(rotated)).status, 200);
  console.log("PASS account settings: coarse session labels, revocation, cross-account denial, password verification and rotation.");
} finally {
  if (app.exitCode === null) {
    app.kill();
    await once(app, "exit");
  }
}
