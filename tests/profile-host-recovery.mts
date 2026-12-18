import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import sharp from "sharp";

const port = process.env.ARAB_TEST_PHOTO_PORT ?? "3309";
const base = "http://localhost:" + port;
const server = spawn(process.execPath, ["--import", "./tests/fixtures.mts", "node_modules/next/dist/bin/next",
  "start", "--hostname", "127.0.0.1", "--port", port], {
  env: { ...process.env, ARAB_TEST_IMGBB: "1" }, stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
for (const pipe of [server.stdout, server.stderr]) pipe.on("data", data => { log += String(data); });
const api = "/api/profile/image?slot=avatar";
const display = (source: string) => base + "/api/profile/legacy-image?" + new URLSearchParams({ source });
const send = (route: string, data: object, cookie = "") => fetch(base + route, {
  method: "POST", headers: { Origin: base, cookie, "Content-Type": "application/json" }, body: JSON.stringify(data),
});
try {
  for (let ticks = 0; !log.includes("Ready in") && ticks < 80 && server.exitCode === null; ticks++) await wait(100);
  assert.match(log, /Ready in/);
  const auth = await send("/api/auth/register", {email:"test-photo@example.invalid",username:"testphoto",password:"Only-A-Synthetic-Password-2026"});
  assert.equal(auth.status, 200);
  const cookie = auth.headers.getSetCookie().find(c => c.startsWith("__Host-arab-session="))?.split(";")[0];
  assert.ok(cookie);
  assert.equal((await send("/api/hub", {type:"profile",handle:"testphoto",displayName:"Test Photo",bio:""}, cookie)).status,200);
  const photo = await sharp({create:{width:72,height:72,channels:3,background:"#2d5987"}}).png().toBuffer();
  const save = (previous: string) => fetch(base + api, {method:"POST",
    headers:{ Origin:base,cookie,"Content-Type":"image/png","x-previous-image":previous },body:new Uint8Array(photo)});
  const good = await save("");
  assert.equal(good.status,200);
  const {url} = await good.json();
  assert.equal(url,"https://i.ibb.co/fixture-good/photo.png");
  const shown = await fetch(display(url));
  assert.equal(shown.status,200);
  assert.equal(shown.headers.get("content-type"), "image/png");
  const rejected = await save(url);
  assert.equal(rejected.status,503);
  assert.deepEqual(await rejected.json(),{error:"host_unavailable"});
  assert.equal((await fetch(display(url))).status,200);
  assert.equal((await fetch(display("https://i.ibb.co/fixture-outage/photo.png"))).status,404);
  assert.equal((await fetch(display("https://i.ibb.co/never-recorded/photo.png"))).status,404);
  assert.equal((await fetch(display("https://example.invalid/fake.png"))).status,404);
  console.log("PASS provider upload success + image 503 kept the existing photo, clean public display and no open proxy.");
} catch (error) {
  console.error(log);
  throw error;
} finally {
  if (server.exitCode === null) { server.kill(); await once(server,"exit"); }
}
