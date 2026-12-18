import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { badgeKind, isOwnerHandle, isSeedAdminHandle } from "../lib/admin-identity.ts";
import { botHandles, isAgentHandle } from "../lib/agent-identity.ts";

// Badge classification stays even though the admin console is gone.
for (const handle of ["v_com", "k_1", "fix"])
  assert.ok(isSeedAdminHandle(handle), handle);
assert.ok(isOwnerHandle("fix"));
assert.ok(!isSeedAdminHandle("victimuser"));
assert.ok(!isOwnerHandle("v_com"));
assert.ok(isAgentHandle(botHandles.glm));
assert.equal(badgeKind({ handle: "fix", role: "admin" }), "owner");
assert.equal(badgeKind({ handle: "arabcode" }), "team");
assert.equal(badgeKind({ handle: botHandles.glm }), "ai");
assert.equal(badgeKind({ handle: "v_com" }), "admin");
assert.equal(badgeKind({ handle: "someone", verified: 1 }), "verified");
assert.equal(badgeKind({ handle: "someone" }), null);
console.log("PASS seed admin/owner handles and badge classification");

const base = "http://localhost:3281";
const post = (route: string, data: object, cookie = "") =>
  fetch(base + route, {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Origin: base, "Content-Type": "application/json", cookie },
    redirect: "manual",
  });
const get = (route: string, cookie = "") =>
  fetch(base + route, { redirect: "manual", headers: { cookie } });
function session(res: Response) {
  const s = res.headers
    .getSetCookie()
    .find((x) => x.startsWith("__Host-arab-session="));
  assert.ok(s, "session cookie issued");
  return s!.split(";")[0];
}

const registration = await post("/api/auth/register", {
  email: "admfix@example.invalid",
  username: "fixadmin1",
  password: randomBytes(20).toString("hex"),
  lang: "en",
});
assert.equal(registration.status, 200);
const cookie = session(registration);
const profile = await post(
  "/api/hub",
  { type: "profile", handle: "fix", bio: "", displayName: "Fix Admin" },
  cookie,
);
assert.equal(profile.status, 200);
assert.equal((await profile.json()).handle, "fix");

// The console and its API no longer exist, for owners included.
assert.equal((await get("/en/admin", cookie)).status, 404);
assert.equal((await get("/ar/admin", cookie)).status, 404);
assert.equal(
  (await post("/api/admin", { type: "overview" }, cookie)).status,
  404,
);
console.log("PASS admin console and API routes are gone (404)");

// Identity and directory data still flow for badged accounts.
const directoryRes = await get("/api/profile/search?q=fix", cookie);
assert.equal(directoryRes.status, 200);
const directory = await directoryRes.json();
assert.ok(
  directory.some((r: { handle: string }) => r.handle === "fix"),
);
console.log("PASS seed admin directory data still flows");
