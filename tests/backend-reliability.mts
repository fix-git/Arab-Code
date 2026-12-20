import assert from "node:assert/strict";
import { parse, format } from "../lib/auth/oauth-redirect.ts";
import { sendCommand, StoreResponseError } from "../lib/auth/store-transport.ts";
import { cleanBatches } from "../lib/image-cleanup.ts";
import { photoDelivery } from "../lib/photo-delivery.ts";

const uri = parse("https://client.example.invalid/login?a=1&a=2");
uri.query.code = "test";
uri.query.state = "state&more";
uri.search = null;
const redirect = new URL(format(uri));
assert.deepEqual(redirect.searchParams.getAll("a"), ["1","2"]);
assert.equal(redirect.searchParams.get("state"), "state&more");
assert.equal(redirect.searchParams.get("code"), "test");
const denied = parse("https://client.example.invalid/login");
denied.query = { error: "access_denied", state: "s" };
assert.equal(new URL(format(denied)).searchParams.get("error"), "access_denied");

for (const [retryable, status, expected] of [[true,503,2],[true,400,1],[true,429,1],[false,503,1]] as const) {
  let calls = 0;
  await assert.rejects(sendCommand(retryable, async () => {
    calls++;
    throw new StoreResponseError(status);
  }), StoreResponseError);
  assert.equal(calls, expected);
}
assert.equal(await sendCommand(true, async (_signal, attempt) => {
  if (attempt === 1) throw new TypeError("network unavailable");
  return "ok";
}), "ok");

let now = 0, reads = 0, visible = true;
const bytes = Buffer.from("fixture");
const deliver = photoDelivery(async () => visible, async () => { reads++; return bytes; }, () => now);
assert.deepEqual(await Promise.all([deliver("a"), deliver("a")]), [bytes,bytes]);
assert.equal(reads, 1);
assert.equal(await deliver("a"), bytes);
assert.equal(reads, 1);
now = 15001;
await deliver("a");
assert.equal(reads, 2);
visible = false;
assert.equal(await deliver("a"), null);
visible = true;
const replaced = photoDelivery(async () => visible, async () => { visible = false; return bytes; });
assert.equal(await replaced("b"), null);
let attempts = 0;
const transient = photoDelivery(async () => true, async () => {
  if (!attempts++) throw Error("offline");
  return bytes;
});
await assert.rejects(transient("c"));
assert.equal(await transient("c"), bytes);

const jobs = Array.from({length:19}, (_,i) => ({box: String(i)}));
const seen = new Set<string>();
const result = await cleanBatches(async () => jobs.splice(0,8), async ({box}) => {
  seen.add(box);
  if (box === "1") throw Error("offline");
}, true);
assert.equal(seen.size, 19);
assert.deepEqual(result, {failed:1, budgetReached:false});
let leases = 0;
const full = async () => {
  leases++;
  return Array.from({ length: 8 }, () => ({box:"test"}));
};
const limited = await cleanBatches(full, async () => { now += 4000; }, true, () => now);
assert.equal(limited.budgetReached, true);
assert.equal(leases, 1);
await cleanBatches(full, async () => {}, false);
assert.equal(leases, 2);
console.log("PASS bounded retries, OAuth redirects, media visibility and scheduled cleanup");

const { failureStatus, statusCopy, withStatus } = await import("../lib/error-status.ts");
for (let status = 400; status <= 599; status++) {
  assert.equal(failureStatus(new StoreResponseError(status)),status);
  assert.ok(withStatus(status,"retry").includes(String(status)));
  for (const en of [true,false]) {
    const {title,hint} = statusCopy(status,en);
    assert.ok(title && hint);
    assert.equal(/[\u0600-\u06ff]/.test(title), !en);
  }
}
assert.equal(failureStatus(new DOMException("timeout","TimeoutError")),504);
assert.equal(failureStatus({digest:"404",message:"private"}),500);
for (const value of [undefined,0,200,399,600,401.5,"500",new Error("private")])
  assert.equal(withStatus(value,"retry"),"retry");
