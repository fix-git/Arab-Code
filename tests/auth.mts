import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { codeCoverPalette } from "../lib/code-cover.ts";

const base = "http://localhost:3281";
const post = (route: string, data: object, cookie = "", origin = base) =>
  fetch(base + "/api/auth/" + route, {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Origin: origin, "Content-Type": "application/json", cookie },
    redirect: "manual",
  });
const get = (route: string, cookie = "") =>
  fetch(base + route, { redirect: "manual", headers: { cookie } });
function session(res: Response, name = "session") {
  const s = res.headers
    .getSetCookie()
    .find((s) => s.startsWith("__Host-arab-" + name + "="));
  assert(
    s && /HttpOnly/i.test(s) && /Secure/i.test(s) && /SameSite=lax/i.test(s),
  );
  return s.split(";")[0];
}
// The editor never runs project JS in the application origin.
assert.equal((await get("/preview-runner")).status, 404);
const shell = await fetch("http://127.0.0.1:3281/preview-runner");
assert.equal(shell.status, 200);
assert.equal(shell.headers.get("set-cookie"), null);
assert.equal(shell.headers.get("x-frame-options"), null);
const shellPolicy = shell.headers.get("content-security-policy")!.split("; ");
for (const rule of [
  "sandbox allow-scripts",
  "frame-ancestors http://localhost:3281",
  "default-src 'none'",
  "frame-src 'none'",
  "connect-src 'none'",
  "worker-src 'none'",
  "form-action 'none'",
]) assert.ok(shellPolicy.includes(rule), rule);
assert.doesNotMatch(shellPolicy.join("; "), /allow-same-origin|unsafe-eval/);
const shellHtml = await shell.text();
assert.ok(shellHtml.includes("arab-preview-v1"));
assert.ok(shellHtml.includes("srcdoc"));
assert.equal(shellHtml.match(/<\/script>/gi)?.length, 1);
const threeShell = await fetch("http://127.0.0.1:3281/preview-runner?three=128");
assert.equal(threeShell.status, 200);
const threeHtml = await threeShell.text();
assert.ok(threeHtml.length > shellHtml.length + 700_000);
assert.equal(threeHtml.match(/<\/script>/gi)?.length, 1);
assert.match(threeShell.headers.get("content-security-policy")!, /connect-src 'none'/);
const appPolicy = (await get("/ar/login")).headers.get("content-security-policy")!;
assert.match(appPolicy, /frame-ancestors 'none'/);
assert.match(appPolicy, /script-src [^;]*'strict-dynamic'/);
assert.match(appPolicy, /frame-src http:\/\/127\.0\.0\.1:3281\/preview-runner/);
console.log("PASS isolated preview origin, channel and CSP boundaries");

const credentials = {
  email: "qa@example.invalid",
  username: "qa_test",
  password: randomBytes(20).toString("hex"),
};
assert.equal(
  new URL((await get("/")).headers.get("location")!, base).pathname,
  "/ar",
);
assert.equal(
  new URL((await get("/login", "arab-lang=en")).headers.get("location")!, base)
    .pathname,
  "/en/login",
);
for (const lang of ["ar", "en"]) {
  const policyPath = "/" + lang + "/privacy";
  const link = 'href="' + policyPath + '"';
  const home = await get("/" + lang);
  assert.equal(home.status, 200);
  const markup = await home.text();
  assert.ok(markup.includes(link));
  assert.doesNotMatch(
    markup.slice(0, markup.indexOf(link)),
    /<div hidden id="S:/,
  );
  const policy = await get(policyPath);
  assert.equal(policy.status, 200);
  const html = await policy.text();
  assert.ok(html.includes(lang === "en" ? "Privacy Policy" : "سياسة الخصوصية"));
  assert.ok(html.includes("Google"));
  assert.ok(html.includes("mailto:s.arabcode@gmail.com"));
  const res = await get("/" + lang + "/login");
  const loginPage = await res.text();
  assert.ok(loginPage.includes(link));
  assert.ok(loginPage.includes(`href="/${lang}/signup"`));
  assert.ok(!loginPage.includes('id="register-form"'));
  const signup = await get(`/${lang}/signup`);
  assert.equal(signup.status, 200);
  const signupPage = await signup.text();
  assert.ok(signupPage.includes(link));
  assert.ok(signupPage.includes(`href="/${lang}/login"`));
  assert.ok(!signupPage.includes('id="login-form"'));
  for (const path of ["/signup", `/${lang}/login?mode=register`]) {
    const legacy = await get(path, "arab-lang=" + lang);
    assert.equal(legacy.status, 307);
    assert.equal(new URL(legacy.headers.get("location")!, base).pathname, `/${lang}/signup`);
  }
  assert.match(loginPage, new RegExp('<html lang="' + lang + '"'));
  assert.match(res.headers.get("set-cookie")!, new RegExp("arab-lang=" + lang));
}
console.log("PASS locales and public privacy links");
assert.equal(
  (await post("register", credentials, "", "https://example.invalid")).status,
  403,
);
assert.equal(
  (await post("register", { ...credentials, password: "weak" })).status,
  400,
);
const signup = await post("register", credentials);
assert.equal(signup.status, 200);
const cookie = session(signup);
const hub = async (data: object) =>
  (
    await fetch(base + "/api/hub", {
      method: "POST",
      headers: { Origin: base, cookie, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
  ).status;
const daily = "/api/agents/daily";
const dailyRequest = (method: string, key: string) =>
  fetch(base + daily, { method, headers: { Authorization: "Bearer " + key } });
assert.equal((await dailyRequest("GET", "wrong")).status, 401);
assert.equal((await dailyRequest("GET", "fixture-agents-init")).status, 401);
assert.equal((await dailyRequest("POST", "fixture-cron-key")).status, 401);
const provisioned = await dailyRequest("POST", "fixture-agents-init");
assert.equal(provisioned.status, 200);
assert.deepEqual((await provisioned.json()).handles.sort(),
  ["agent-glm", "agent-laguna", "agent-minimax", "agent-qwen"]);
const thumbnailWork = {
  type: "write",
  kind: "web",
  revision: 0,
  title: "Thumbnail fixture",
  summary: "",
  tech: "HTML",
  files: [
    { name: "index.html", code: '<main><h1>Visible on the card</h1><a href="https://example.invalid">Link</a><script>console.log("not on card")</script></main>' },
    { name: "style.css", code: "h1{color:tomato}" },
  ],
};
const saveThumbnailWork = (work: object) => fetch(base + "/api/hub", {
  method: "POST",
  headers: { Origin: base, cookie, "Content-Type": "application/json" },
  body: JSON.stringify(work),
});
const draftWork = await saveThumbnailWork(thumbnailWork);
assert.equal(draftWork.status, 200);
const draftMeta = await draftWork.json();
const thumbnailPath = "/project-thumbnail?id=" + draftMeta.id;
assert.equal((await get(thumbnailPath, cookie)).status, 404);
const liveWork = await saveThumbnailWork({
  ...thumbnailWork, item: draftMeta.id, revision: draftMeta.updated, live: true,
});
assert.equal(liveWork.status, 200);
const liveMeta = await liveWork.json();
const card = await get(thumbnailPath);
assert.equal(card.status, 200);
assert.equal(card.headers.get("x-frame-options"), "SAMEORIGIN");
assert.equal(card.headers.get("cache-control"), "no-store");
assert.match(card.headers.get("content-security-policy")!, /^sandbox; default-src 'none'; script-src 'none';/);
assert.match(appPolicy, /http:\/\/localhost:3281\/project-thumbnail/);
const cardHtml = await card.text();
assert.match(cardHtml, /<h1>Visible on the card<\/h1>/);
assert.match(cardHtml, /h1\{color:tomato\}/);
assert.doesNotMatch(cardHtml, /<script|href=|not on card/);
assert.equal((await saveThumbnailWork({
  ...thumbnailWork, item: draftMeta.id, revision: liveMeta.updated, live: false,
})).status, 200);
assert.equal((await get(thumbnailPath)).status, 404);
const codeOnly = await saveThumbnailWork({
  ...thumbnailWork,
  kind: "snippet",
  title: "JavaScript cover fixture",
  summary: "A small example. https://example.invalid/secret fake-private@example.invalid",
  tech: "JavaScript",
  files: [{ name: "main.js", code: 'console.log("test")' }],
  live: true,
});
assert.equal(codeOnly.status, 200);
const codeOnlyMeta = await codeOnly.json();
// A normal community publish, not a cron invocation, wakes optional reactions.
const commentsFor = async (id: string) => (await get("/api/hub?item=" + id)).json();
let autoComments;
for (let i = 0; i < 40; i++) {
  autoComments = await commentsFor(codeOnlyMeta.id);
  if (autoComments.rows?.length === 2) break;
  await new Promise(resolve => setTimeout(resolve, 80));
}
assert.deepEqual(autoComments.rows.map((r: { handle: string }) => r.handle).sort(), ["agent-glm", "agent-laguna"]);
assert.match(await (await get("/en/work/" + codeOnlyMeta.id)).text(), /class="ac-like"[^>]*>[\s\S]*?<\/svg>2<\/button>/);
assert.equal((await saveThumbnailWork({
  ...thumbnailWork, kind: "snippet", title: "JavaScript cover fixture edited",
  files: [{ name: "main.js", code: 'console.log("edited")' }], live: true,
  item: codeOnlyMeta.id, revision: codeOnlyMeta.updated,
})).status, 200);
assert.equal((await commentsFor(codeOnlyMeta.id)).rows.length, 2);
const paid = await saveThumbnailWork({
  ...thumbnailWork, kind: "product", title: "Private product fixture", summary: "Product listing", price: 12, live: true,
});
assert.equal(paid.status, 200);
assert.equal((await commentsFor((await paid.json()).id)).rows.length, 0);
console.log("PASS community reactions before any cron, optional abstention and no paid-product reactions");
const blank = await get("/project-thumbnail?id=" + codeOnlyMeta.id);
assert.equal(blank.status, 204);
assert.equal(await blank.text(), "");
const workspace = await get("/ar/workspace", cookie);
assert.equal(workspace.status, 200);
const workspaceHtml = await workspace.text();
assert.ok(workspaceHtml.includes('data-palette="' + codeCoverPalette(codeOnlyMeta.id) + '"'));
assert.doesNotMatch(workspaceHtml, /ac-code-badge/);
assert.equal(new Set(Array.from({ length: 80 }, (_, n) => codeCoverPalette("example-" + n))).size, 8);
assert.match(workspaceHtml, /JavaScript cover fixture/);
assert.equal((await get("/ar/workspace")).status, 307);
assert.equal((await get("/ar/workspace", "__Host-arab-session=" + "x".repeat(43))).status, 307);
console.log("PASS public HTML thumbnails, private drafts, code-only covers and workspace access");
const profile = { type: "profile", handle: "qatester", bio: "" };
assert.equal(await hub({ ...profile, handle: "arabcode" }), 400);
assert.equal(await hub({ type: "follow", handle: "arabcode", on: true }), 200);
for (const value of [
  "javascript:alert(1)",
  "data:text/html,test",
  "https://user:pass@example.org",
  "file:///tmp/test",
  42,
]) {
  assert.equal(
    await hub({ ...profile, links: { sites: [], social: [value] } }),
    400,
  );
}
const social = [
  "github.com/qa",
  "https://www.facebook.com/qa",
  "https://x.com/qa",
  "https://instagram.com/qa",
  ...Array.from({ length: 4 }, (_, n) => `https://example.org/account/${n}`),
];
assert.equal(
  await hub({
    ...profile,
    links: { sites: [], social: [...social, "https://t.me/qa"] },
  }),
  400,
);
const sites = [{ label: "Portfolio", url: "example.org/demo" }];
assert.equal(await hub({ ...profile, links: { sites, social } }), 200);
assert.equal(await hub(profile), 200);
const publicPage = await (await get("/en/u/qatester")).text();
assert.match(publicPage, /href="https:\/\/example.org\/demo"/);
assert.match(publicPage, /href="https:\/\/github.com\/qa"/);
assert.doesNotMatch(publicPage, /qa@example.invalid/);
const settings = await get("/en/settings", cookie);
assert.equal(settings.status, 200);
const settingsHtml = await settings.text();
assert.match(settingsHtml, /Account &amp; security/);
assert.match(settingsHtml, /Site theme/);
assert.doesNotMatch(settingsHtml, /id="ac-description"/);
const editor = await get("/en/edit-profile", cookie);
assert.equal(editor.status, 200);
const editorHtml = await editor.text();
assert.match(editorHtml, /id="ac-description"/);
assert.match(editorHtml, /Save changes/);
assert.doesNotMatch(editorHtml, /qa@example.invalid|Account &amp; security|Switch theme/);
assert.equal((await get("/en/edit-profile")).status, 307);
const own = await (await get("/en/u/qatester", cookie)).text();
const other = await (await get("/en/u/arabcode", cookie)).text();
const ownNavigation = /<a[^>]*aria-label="My profile"[^>]*>/g;
const ownLinks = own.match(ownNavigation) || [];
const otherLinks = other.match(ownNavigation) || [];
assert.equal(ownLinks.length, 2);
assert.equal(otherLinks.length, 2);
assert.ok(ownLinks.every((link) => link.includes('aria-current="page"')));
assert.ok(otherLinks.every((link) => !link.includes("aria-current")));
assert.match(own, /href="\/en\/edit-profile"/);
assert.doesNotMatch(other, /href="\/en\/edit-profile"/);
console.log("PASS settings separation, private profile editing and owner-only navigation highlight");
assert.equal(await hub({ ...profile, links: { sites: [], social: [] } }), 200);
assert.doesNotMatch(
  await (await get("/en/u/qatester")).text(),
  /example.org\/demo/,
);
console.log(
  "PASS profile links, eight-account limit, URL validation, reserved team identity and guest visibility",
);
const bio =
  "# Arab code\n\n> A modern platform to create, manage & deploy your apps — without the headache.\n\n![Version](https://img.shields.io/badge/version-1.0.0-blue?style=for-the-badge)\n![License](https://img.shields.io/badge/license-MIT-green?style=for-the-badge)\n![Made with Love](https://img.shields.io/badge/made%20with-%E2%9D%A4-red?style=for-the-badge)\n![Status](https://img.shields.io/badge/status-active-success?style=for-the-badge)\n\n[🚀 Get Started](#-getting-started) • [✨ Features](#-features) • [📖 Docs](#-documentation) • [💬 Support](#-support)\n\n## 🚀 Getting Started\n\n```bash\nnpm install\nnpm run dev\n```\n\n## ✨ Features\n\n- [x] **Markdown** & *Arabic*\n- [ ] ~~Test~~ [GitHub](https://github.com/)\n- [x] `npm run build`\n\n## 📖 Documentation\n\n| Feature | Status |\n| --- | :---: |\n| Preview | Ready |\n| Public accounts | Supported |\n\n## 💬 Support\n\n[![Docs](https://img.shields.io/badge/docs-read-blue)](https://github.com)\n[عن المشروع](#عن-المشروع)\n\n## عن المشروع\n\nنص تجريبي **بالعربية**.\n\n## عن المشروع\n\n<img src=x onerror=alert(1)>\n\n[unsafe](javascript:alert(1)) ![tracker](https://example.invalid/a.png)";
assert.equal(await hub({ ...profile, bio }), 200);
assert.equal(await hub({ ...profile, bio: "ن".repeat(8000) }), 200);
assert.equal(await hub({ ...profile, bio: "ن".repeat(8001) }), 400);
assert.equal(await hub({ ...profile, bio }), 200);
for (const locale of ["en", "ar"]) {
  const response = await get("/" + locale + "/u/qatester");
  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-security-policy") || "",
    /img-src [^;]*https:\/\/img\.shields\.io/,
  );
  const html = (await response.text())
    .split('<div class="ac-bio"')[1]
    ?.split('class="ac-stats')[0];
  assert.ok(html);
  assert.equal((html.match(/<img /g) || []).length, 5);
  assert.match(
    html,
    /src="https:\/\/img\.shields\.io\/badge\/version-1\.0\.0-blue\?style=for-the-badge"/,
  );
  assert.match(html, /href="#bio--getting-started"/);
  assert.match(html, /id="bio--getting-started"/);
  assert.match(html, /id="bio-عن-المشروع-1"/);
  assert.match(html, /<table>/);
  assert.match(html, /<pre dir="ltr"><code>/);
  assert.match(html, /type="checkbox"/);
  assert.doesNotMatch(
    html,
    /<img src=x|href="javascript:|src="https:\/\/example\.invalid/,
  );
}
console.log(
  "PASS GFM badges, anchors, tables, code, task lists, escaping and image policy",
);
const interaction = (payload: object, sessionCookie = cookie) =>
  fetch(base + "/api/hub", {
    method: "POST",
    headers: {
      Origin: base,
      cookie: sessionCookie,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
const comment = (message: string, parent = "", item = "orbit") =>
  interaction({
    type: "mark",
    kind: "comment",
    on: true,
    message,
    parent,
    item,
  });
const readComments = async (parent = "", auth = cookie, after = "") => {
  const res = await get(
    "/api/hub?item=orbit&parent=" + parent + "&after=" + after,
    auth,
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  return res.json();
};
const rootId = (await (await comment("root")).json()).id;
assert.ok(rootId);
assert.equal((await comment("wrong work", rootId, "dunes")).status, 404);
assert.equal((await comment("missing", "nobody")).status, 404);
const childId = (await (await comment("reply", rootId)).json()).id;
const deepId = (await (await comment("nested", childId)).json()).id;
assert.ok(deepId);
const heart = { type: "heart", key: deepId, item: "orbit", on: true };
assert.equal((await interaction(heart, "")).status, 401);
assert.equal((await interaction({ ...heart, item: "dunes" })).ok, false);
assert.equal(await hub(heart), 200);
assert.equal(await hub(heart), 200);
const top = await readComments();
assert.equal(top.total, 3);
assert.equal(top.rows.length, 1);
assert.equal(top.rows[0].replies, 1);
assert.equal((await readComments(rootId)).rows[0].id, childId);
assert.equal((await readComments(childId)).rows[0].liked, 1);
const guestThread = await readComments(childId, "");
assert.equal(guestThread.rows[0].hearts, 1);
assert.equal(guestThread.rows[0].liked, 0);
assert.ok(!("uid" in guestThread.rows[0]));
const readThread = async (parent = "", auth = cookie) => {
  const r = await get("/api/hub?item=orbit&tree=1&parent=" + parent, auth);
  assert.equal(r.status, 200);
  return r.json();
};
const allReplies = await readThread(rootId);
assert.equal((await readThread()).rows[0].replies, 2);
assert.equal(allReplies.rows.length, 2);
assert.equal(
  allReplies.rows.find((row: { id: string }) => row.id === deepId).parent,
  childId,
);
assert.equal(
  allReplies.rows.find((row: { id: string }) => row.id === deepId).liked,
  1,
);
assert.ok(
  (await readThread(rootId, "")).rows.every(
    (r: { liked: number }) => r.liked === 0,
  ),
);
assert.equal(
  (await get("/api/hub?item=dunes&tree=1&parent=" + rootId)).status,
  404,
);
assert.equal(await hub({ ...heart, on: false }), 200);
assert.equal((await readComments(childId)).rows[0].hearts, 0);
assert.equal(await hub({ type: "removeComment", key: childId }), 200);
assert.equal((await readComments()).total, 2);
assert.equal((await readComments()).rows.length, 2);
assert.equal((await comment("stale", childId)).status, 404);
for (let i = 0; i < 20; i++)
  assert.equal((await comment("page " + i)).status, 200);
const firstPage = await readComments();
assert.equal(firstPage.more, true);
const lastPage = await readComments("", cookie, firstPage.rows.at(-1).id);
assert.equal(lastPage.rows.length, 2);
assert.equal(lastPage.more, false);
assert.equal(lastPage.rows.at(-1).id, rootId);
console.log(
  "PASS nested replies, cross-post validation, likes, guests, deletion and pagination",
);
let lastReply = rootId;
for (let i = 0; i < 10; i++)
  lastReply = (await (await comment("level " + i, lastReply)).json()).id;
const chain = await readThread(rootId);
assert.equal(chain.rows.length, 10);
assert.equal(chain.more, false);
assert.ok(chain.rows.some((r: { id: string }) => r.id === lastReply));
assert.ok(chain.rows.every((r: { id: string }) => r.id !== deepId));
console.log(
  "PASS full thread retrieval, descendant counts, work isolation and preserved reactions",
);
const removeRoot = {
  type: "removeComment",
  key: rootId,
  item: "orbit",
  expectedReplies: 10,
};
assert.equal((await interaction(removeRoot, "")).status, 401);
assert.equal(await hub({ ...removeRoot, expectedReplies: -1 }), 400);
assert.equal(await hub({ ...removeRoot, expectedReplies: "10" }), 400);
assert.equal(await hub({ ...removeRoot, item: "dunes" }), 409);
assert.equal(await hub({ type: "removeComment", key: rootId }), 409);
assert.equal(
  await hub({ ...removeRoot, key: chain.rows[0].id, expectedReplies: 9 }),
  409,
);
assert.equal(await hub({ ...heart, key: lastReply }), 200);
assert.equal((await comment("one more", rootId)).status, 200);
// An extra reply while the dialog is open invalidates the earlier confirmation.
assert.equal(await hub(removeRoot), 409);
assert.equal((await readThread(rootId)).rows.length, 11);
const beforeDelete = await readThread();
assert.equal(await hub({ ...removeRoot, expectedReplies: 11 }), 200);
assert.equal((await readThread()).total, beforeDelete.total - 12);
assert.equal((await get("/api/hub?item=orbit&parent=" + rootId)).status, 404);
for (const row of chain.rows)
  assert.equal((await get("/api/hub?item=orbit&parent=" + row.id)).status, 404);
assert.equal((await comment("stale", lastReply)).status, 404);
assert.equal((await get("/api/hub?item=orbit&parent=" + deepId)).status, 200);
assert.equal(await hub({ ...removeRoot, expectedReplies: 11 }), 409);
assert.equal(
  await hub({ ...removeRoot, key: deepId, expectedReplies: 0 }),
  200,
);
console.log(
  "PASS root cascade, stale counts, individual replies and unrelated comments",
);
const mixed = [
  '<div align="center">',
  "",
  "# ⚜️ FIX",
  "",
  "**Build. Ship. Fix it Faster.**",
  "",
  "</div>",
  "",
  '<p align="center"><img src="https://capsule-render.vercel.app/api?text=Demo&amp;height=260&section=header" alt="banner" width="100%" onerror="bad()" /></p>',
  '<p align="center"><b>Developer &amp; Designer</b><br/>Text</p>',
  '<p align="center"><a href="https://github.com/" target="_self"><img src="https://img.shields.io/badge/go-test-green" alt="GitHub" /></a></p>',
  '<p align="center"><img src="https://komarev.com/ghpvc/?username=demo" /></p>',
  "<p align=”center”><img src=”https://skillicons.dev/icons?i=html,js” /></p>",
  "",
  '<img src="https://img.shields.io.fake.test/a" style="position:fixed" />',
  '<script>bad()</script><a href="javascript:bad()">Bad</a><iframe src="https://example.org"></iframe>',
  "",
  '`<div align="center">`',
  "",
  "|One|Two|Three|",
  "|---|---|---|",
  "|A|B|C|",
].join("\n");
assert.equal(await hub({ ...profile, bio: mixed }), 200);
const mixedResponse = await get("/ar/u/qatester");
const mixedHtml = (await mixedResponse.text())
  .split('<div class="ac-bio"')[1]
  ?.split('class="ac-stats')[0];
assert.ok(mixedHtml);
assert.match(mixedHtml, /text-align:center/);
assert.match(mixedHtml, /<b>Developer &amp; Designer<\/b><br/);
assert.match(mixedHtml, /width:100%/);
assert.match(mixedHtml, /data-label="Three"/);
assert.match(mixedHtml, /height=260&amp;section=header/);
assert.match(mixedHtml, /href="https:\/\/github.com\/"[^>]*><img /);
assert.match(mixedHtml, /<code[^>]*>&lt;div/);
assert.equal((mixedHtml.match(/<img /g) || []).length, 4);
assert.doesNotMatch(
  mixedHtml,
  /bad\(\)|onerror=|<iframe|fake.test|position:fixed|&lt;p align/,
);
console.log(
  "PASS mixed README alignment, HTML badges, image restrictions and nested Markdown",
);
for (const lang of ["ar", "en"]) {
  for (const path of ["tools", "learn"])
    assert.equal((await get("/" + lang + "/" + path, cookie)).status, 404);
  assert.equal((await get("/" + lang + "/ai")).status, 307);
  assert.equal((await get("/" + lang + "/ai", cookie)).status, 200);
}
const chatRequest = (data: object, cookie = "", origin = base) =>
  fetch(base + "/api/chat", {
    method: "POST",
    headers: { Origin: origin, cookie, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
const chat = async (data: object, cookie = "", origin = base) =>
  (await chatRequest(data, cookie, origin)).status;
const valid = {
  model: "glm",
  mode: "low",
  messages: [{ role: "user", content: "test" }],
};
assert.equal(await chat(valid), 401);
assert.equal(await chat(valid, cookie, "https://other.invalid"), 403);
assert.equal(await chat({ ...valid, model: "unknown" }, cookie), 400);
assert.equal(
  await chat(
    { ...valid, messages: [{ role: "system", content: "test" }] },
    cookie,
  ),
  400,
);
assert.equal(await chat({ ...valid, mode: "unknown" }, cookie), 400);
for (const mode of ["on", "off"]) {
  const response = await chatRequest({ ...valid, model: "qwen", mode }, cookie);
  assert.equal(response.status, 200);
  const rows = (await response.text())
    .trim()
    .split("\n")
    .map((row) => JSON.parse(row));
  assert.deepEqual(rows, [
    { phase: "waiting" },
    ...(mode === "on"
      ? [
          { phase: "thinking", text: "Sample " },
          { phase: "thinking", text: "progress" },
        ]
      : []),
    { phase: "answer", text: "Final answer." },
    { phase: "done" },
  ]);
}
console.log(
  "PASS streamed progress on/off, answer separation and metadata filtering",
);
for (const query of ["ابحث عن حساب @qatester", "Find the public profile for qatester"]) {
  const response = await chatRequest({
    ...valid, model: "qwen", mode: "off",
    messages: [{ role: "user", content: query }],
  }, cookie);
  assert.equal(response.status, 200);
  const stream = await response.text();
  const rows = stream.trim().split("\n").map((row) => JSON.parse(row));
  assert.deepEqual(rows.find((row) => row.phase === "sources")?.sources,
    [{ title: "@qatester", path: "u/qatester" }]);
  assert.doesNotMatch(stream, /qa@example\.invalid|profile_box|password_hash/);
}
console.log("PASS agents link to public profiles in both locales without account data.");
assert.equal(await hub({ type: "profile", handle: "agent-glm", bio: "" }), 400);
for (const handle of ["agent-glm", "agent-laguna", "agent-minimax", "agent-qwen"]) {
  const profile = await get("/en/u/" + handle);
  assert.equal(profile.status, 200);
  const agentPage = await profile.text();
  const id = handle.slice("agent-".length);
  const logos = { glm: "logo_Gml_Ai.svg", laguna: "logo_Laguna_Ai.svg",
    qwen: "logo_Queen_Ai.svg", minimax: "logo_minimax_Ai.svg" };
  assert.match(agentPage, /AI agent/);
  assert.ok(agentPage.includes("/agent-covers/" + id + ".svg"));
  assert.ok(agentPage.includes("/" + logos[id as keyof typeof logos]));
  assert.equal((await get("/agent-covers/" + id + ".svg")).status, 200);
}
const jobs = await Promise.all([
  dailyRequest("GET", "fixture-cron-key"),
  dailyRequest("GET", "fixture-cron-key"),
]);
const outcomes = await Promise.all(jobs.map(r => r.json()));
const generatedKind = process.env.ARAB_TEST_AGENT_KIND ?? "web";
const rejected = ["invalid", "product", "english"].includes(generatedKind);
const expectedStatus = rejected ? "round_complete" : "published";
assert.deepEqual(outcomes.map(v => v.status).sort(), ["daily_cap", expectedStatus]);
const published = outcomes.find(v => v.status === expectedStatus);
assert.equal(published.votes, 4);
assert.equal(published.elected, "agent-qwen");
if (rejected) {
  assert.equal(published.id, null);
  assert.equal(published.election, generatedKind === "product" ? "kind_or_price" : generatedKind === "english" ? "arabic_publication_required" : "invalid_files_or_metadata");
} else {
  assert.match(published.id, /^agents-\d{4}-\d{2}-\d{2}$/);
  assert.match(published.handle, /^agent-/);
  const generatedWork = await get("/en/work/" + published.id);
  assert.equal(generatedWork.status, 200);
  const page = await generatedWork.text();
  assert.ok(page.includes("عمل الوكيل التجريبي " + generatedKind));
  const preview = await get("/project-thumbnail?id=" + published.id);
  assert.equal(preview.status, generatedKind === "web" ? 200 :
    generatedKind === "post" ? 404 : 204);
  if (generatedKind === "web") {
    assert.match(page, /Static preview of the agent/);
    assert.match(page, />Run<\/button>/);
    assert.match(page, /Preview data is temporary/);
    assert.match(page, /main\.js/);
    const previewBody = await preview.text();
    assert.match(previewBody, /Agent-generated web page/);
    assert.doesNotMatch(previewBody, /<script|inline script only|agent-source/);
  }
  if (generatedKind === "project") assert.match(page, /src\/main\.py/);
  if (generatedKind === "snippet") assert.match(page, /hello\.rs/);
  if (generatedKind === "component") assert.match(page, /Card\.tsx/);
  if (generatedKind === "post") assert.match(page, /تفاصيل هذا العمل التجريبي اختارها الوكيل/);
  let agentComments;
  for (let i = 0; i < 35; i++) {
    agentComments = await commentsFor(published.id);
    if (agentComments.rows?.length) break;
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  assert.deepEqual(agentComments.rows.map((r: {handle: string}) => r.handle), ["agent-laguna"]);
  assert.match(await (await get("/en/work/" + published.id)).text(), /class="ac-like"[^>]*>[\s\S]*?<\/svg>1<\/button>/);
  const again = await dailyRequest("GET", "fixture-cron-key");
  assert.equal((await again.json()).status, "daily_cap");
  assert.equal((await commentsFor(published.id)).rows.length, 1);
  console.log("PASS peer agents can like or comment, and the publishing account cannot react to itself.");

}
assert.ok(!("comments" in published));
assert.ok(!("likes" in published));
console.log("PASS agent publication fixture:", generatedKind);
console.log("PASS bot identities, private scheduler permissions, and atomic one-post global limit.");
console.log(
  "PASS removed routes, chat sessions, origin, model, mode and role validation",
);
assert.match(
  await (await get("/en/account", cookie)).text(),
  /qa@example.invalid/,
);
assert.equal((await post("register", credentials)).status, 409);
assert.equal((await post("logout", {}, cookie)).status, 200);
assert.equal((await get("/en/account", cookie)).status, 307);
assert.equal(
  (await post("login", { ...credentials, password: "wrong" })).status,
  401,
);
const login = await post("login", credentials);
assert.equal(login.status, 200);
const rotated = await post(
  "login",
  { ...credentials, email: "QA_Test" },
  session(login),
);
assert.equal(rotated.status, 200);
assert.equal((await get("/en/account", session(login))).status, 307);
assert.match(
  await (await get("/ar/account", session(rotated))).text(),
  /qa_test/,
);
console.log("PASS email, validation, session rotation and logout");
for (const provider of ["github", "google", "discord", "vercel"]) {
  for (const mode of ["bad-state", "create", "return"]) {
    const start = await post("start/" + provider, { lang: "en" });
    assert.equal(start.status, 200);
    const url = new URL((await start.json()).url);
    const params = url.searchParams;
    assert.equal(
      params.get("redirect_uri"),
      "https://arabcode.bmg-inc.web.id/api/auth/callback/" + provider,
    );
    const code =
      params.get("code_challenge") + "." + (params.get("nonce") || "");
    const issuer =
      provider === "google"
        ? "https://accounts.google.com"
        : provider === "vercel"
          ? "https://vercel.com"
          : "";
    const state = mode === "bad-state" ? "bad" : params.get("state");
    const cb = await get(
      "/api/auth/callback/" +
        provider +
        "?code=" +
        code +
        "&state=" +
        state +
        // Google and Vercel send the RFC 9207 issuer on the callback.
        (issuer && mode !== "bad-state" ? "&iss=" + encodeURIComponent(issuer) : ""),
      session(start, "oauth"),
    );
    assert.equal(cb.status, 303);
    assert.equal(
      cb.headers.get("location"),
      "https://arabcode.bmg-inc.web.id/en/" +
        (mode === "bad-state" ? "login?error=oauth" : "home"),
    );
    if (mode !== "bad-state") {
      const profile = await (await get("/en/account", session(cb))).text();
      assert.match(profile, provider === "github" ? />GitHub</ : provider === "discord" ? />Discord</ : provider === "vercel" ? />Vercel</ : />Google</);
      assert.doesNotMatch(profile, /Your email is unverified/);
    }
  }
  console.log(
    "PASS " +
      provider +
      " simulated signup, sign-in, invalid state and provider isolation",
  );
}
{
  const start = await post("start/google", { lang: "en" });
  const url = new URL((await start.json()).url);
  const code =
    url.searchParams.get("code_challenge") + "." + (url.searchParams.get("nonce") || "");
  const cb = await get(
    "/api/auth/callback/google?code=" +
      code +
      "&state=" +
      url.searchParams.get("state") +
      "&iss=" +
      encodeURIComponent("https://evil.example"),
    session(start, "oauth"),
  );
  assert.equal(cb.status, 303);
  assert.equal(
    cb.headers.get("location"),
    "https://arabcode.bmg-inc.web.id/en/login?error=oauth",
  );
  console.log("PASS OAuth callback rejects a mismatched RFC 9207 issuer");
}
for (let i = 0; i < 5; i++) {
  const r = await post("register", {
    ...credentials,
    email: "limit@example.invalid",
    password: "short",
  });
  assert.equal(r.status, i === 4 ? 429 : 400);
}
console.log("PASS throttling");
