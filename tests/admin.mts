import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { badgeKind, isSeedAdminHandle } from "../lib/admin-identity.ts";
import { botHandles, isAgentHandle } from "../lib/agent-identity.ts";

// Seed admins and verified-badge classification (pure helpers).
for (const handle of ["v_com", "k_1", "fix"])
  assert.ok(isSeedAdminHandle(handle), handle);
assert.ok(!isSeedAdminHandle("victimuser"));
assert.ok(isAgentHandle(botHandles.glm));
assert.equal(badgeKind({ handle: "arabcode" }), "team");
assert.equal(badgeKind({ handle: "fix", role: "admin" }), "owner");
assert.equal(badgeKind({ handle: botHandles.glm }), "ai");
assert.equal(badgeKind({ handle: "fix" }), "owner");
assert.equal(badgeKind({ handle: "someone", verified: 1 }), "verified");
assert.equal(badgeKind({ handle: "someone" }), null);
console.log("PASS seed admin handles and badge classification");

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
async function register(email: string, username: string) {
  const res = await post("/api/auth/register", {
    email,
    username,
    password: randomBytes(20).toString("hex"),
    lang: "en",
  });
  assert.equal(res.status, 200, username);
  return session(res);
}
async function setHandle(cookie: string, handle: string, displayName: string) {
  const res = await post(
    "/api/hub",
    { type: "profile", handle, bio: "", displayName },
    cookie,
  );
  assert.equal(res.status, 200, handle);
  assert.equal((await res.json()).handle, handle);
}

// The "fix" handle belongs to a seed admin from the first sign-in.
const adminCookie = await register("admfix@example.invalid", "fixadmin1");
await setHandle(adminCookie, "fix", "Fix Admin");
const victimCookie = await register("admicon@example.invalid", "victimuser");
await setHandle(victimCookie, "victim", "Victim User");

// The console is invisible to non-admins: 404, not a redirect trail.
assert.equal((await get("/en/admin", victimCookie)).status, 404);
assert.notEqual((await get("/en/admin")).status, 200);
assert.equal((await get("/en/admin", adminCookie)).status, 200);

// The API agrees: victims are forbidden, admins get the overview.
assert.equal(
  (await post("/api/admin", { type: "overview" }, victimCookie)).status,
  403,
);
const overviewRes = await post("/api/admin", { type: "overview" }, adminCookie);
assert.equal(overviewRes.status, 200);
const overview = await overviewRes.json();
assert.ok(overview.counts.users >= 2);
assert.ok(overview.users.some((u: { handle: string }) => u.handle === "victim"));
// No demo or fake accounts are seeded on the platform.
assert.ok(
  !overview.users.some((u: { handle: string }) =>
    ["nour-dev", "omar-khaled", "sara-mahmoud", "youssef-dev"].includes(
      u.handle || "",
    ),
  ),
);
assert.equal(
  typeof overview.users.find((u: { handle: string }) => u.handle === "victim")
    ?.followers,
  "number",
);
console.log("PASS admin console hidden from non-admins, overview for admins");

// Verification grants the public badge through the directory.
const verifyRes = await post(
  "/api/admin",
  { type: "verify", handle: "victim", on: true },
  adminCookie,
);
assert.equal(verifyRes.status, 200);
assert.equal((await verifyRes.json()).verified, 1);
const directoryRes = await get("/api/profile/search?q=victim", adminCookie);
const directory = await directoryRes.json();
assert.equal(
  directory.find((r: { handle: string }) => r.handle === "victim")?.verified,
  1,
);
console.log("PASS admin verification badge flows to the public directory");

// Official announcements publish as the @arabcode team account (uid NULL).
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "announce", title: "Hi", summary: "Body" },
      victimCookie,
    )
  ).status,
  403,
);
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "announce", title: "", summary: "Body" },
      adminCookie,
    )
  ).status,
  400,
);
const announceRes = await post(
  "/api/admin",
  {
    type: "announce",
    title: "Official update",
    summary: "Scheduled maintenance tonight.",
  },
  adminCookie,
);
assert.equal(announceRes.status, 200);
const announced = await announceRes.json();
assert.equal(announced.handle, "arabcode");
assert.ok(announced.id);
const teamOverview = await (
  await post("/api/admin", { type: "overview" }, adminCookie)
).json();
const teamRow = teamOverview.works.find(
  (w: { id: string }) => w.id === announced.id,
);
assert.ok(teamRow && teamRow.handle === "arabcode" && teamRow.live === 1);
console.log("PASS official announcement published as @arabcode");

// Seed admins cannot be demoted, but admins can promote other users.
const demoteRes = await post(
  "/api/admin",
  { type: "setRole", handle: "fix", admin: false },
  adminCookie,
);
assert.equal(demoteRes.status, 400);
assert.equal((await demoteRes.json()).error, "seed_admin");
const promoteRes = await post(
  "/api/admin",
  { type: "setRole", handle: "victim", admin: true },
  adminCookie,
);
assert.equal(promoteRes.status, 200);
assert.equal((await promoteRes.json()).role, "admin");
assert.equal((await get("/en/admin", victimCookie)).status, 200);
console.log("PASS seed admins are permanent; promoted admins reach the console");

// Only the owner (@fix) manages admin roles and deletes accounts: the
// freshly promoted non-owner admin is refused on both actions.
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "setRole", handle: "fix", admin: false },
      victimCookie,
    )
  ).status,
  403,
);
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "deleteUser", handle: "fix" },
      victimCookie,
    )
  ).status,
  403,
);
const gonerCookie = await register("admgoner@example.invalid", "goneruser");
await setHandle(gonerCookie, "goner", "Goner User");
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "deleteUser", handle: "goner" },
      adminCookie,
    )
  ).status,
  200,
);
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "deleteUser", handle: "fix" },
      adminCookie,
    )
  ).status,
  400,
);
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "deleteUser", handle: "nobody71" },
      adminCookie,
    )
  ).status,
  404,
);
const afterDelete = await (
  await post("/api/admin", { type: "overview" }, adminCookie)
).json();
assert.ok(!afterDelete.users.some((u: { handle: string }) => u.handle === "goner"));
console.log("PASS owner-only role management and account deletion");

// Moderation: hide and delete a work, delete a comment.
const writeRes = await post(
  "/api/hub",
  {
    type: "write",
    kind: "snippet",
    title: "Moderation target",
    summary: "s",
    tech: "JS",
    files: [{ name: "a.js", code: "1" }],
    live: true,
    revision: 0,
    item: "",
  },
  victimCookie,
);
assert.equal(writeRes.status, 200);
const workId = (await writeRes.json()).id as string;
assert.ok(workId);
const activityRes = await post("/api/admin", { type: "overview" }, adminCookie);
const activity = await activityRes.json();
const victimRow = activity.users.find(
  (u: { handle: string }) => u.handle === "victim",
);
assert.ok(victimRow.works >= 1 && victimRow.followers === 0);
const hideRes = await post(
  "/api/admin",
  { type: "setLive", item: workId, live: false },
  adminCookie,
);
assert.equal((await hideRes.json()).live, 0);
const commentRes = await post(
  "/api/hub",
  {
    type: "mark",
    kind: "comment",
    item: "dunes",
    message: "moderation target comment",
    parent: "",
    on: true,
  },
  victimCookie,
);
assert.equal(commentRes.status, 200);
const commentId = (await commentRes.json()).id as string;
assert.ok(commentId);
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "deleteComment", key: commentId },
      adminCookie,
    )
  ).status,
  200,
);
assert.equal(
  (
    await post(
      "/api/admin",
      { type: "deleteWork", item: workId },
      adminCookie,
    )
  ).status,
  200,
);
const afterRes = await post("/api/admin", { type: "overview" }, adminCookie);
const after = await afterRes.json();
assert.ok(!after.works.some((w: { id: string }) => w.id === workId));
assert.ok(!after.comments.some((c: { id: string }) => c.id === commentId));
console.log("PASS admin moderation: hide/delete works and delete comments");
