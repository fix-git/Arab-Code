// Preload only into a local Next test process. Never use deployment credentials.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync } from "node:fs";
import { generateKeyPairSync, randomBytes, createHash } from "node:crypto";
import { SignJWT } from "jose";
import worker from "../db/worker.ts";
import assert from "node:assert/strict";

if (
  process.env.VERCEL ||
  process.env.ARAB_AUTH_KEY ||
  process.env.ARAB_DB_SIGNING_KEY
)
  throw Error("Use an isolated test environment");
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const ec = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
Object.assign(process.env, {
  ARAB_AUTH_KEY: randomBytes(32).toString("base64"),
  ARAB_DB_SIGNING_KEY: ec.privateKey
    .export({ format: "der", type: "pkcs8" })
    .toString("base64"),
  ARAB_CHAT_ENDPOINT: "https://chat.test.invalid/completions",
  ARAB_CHAT_KEY_NAME: "ARAB_CHAT_KEY",
  ARAB_CHAT_KEY: "test-only",
  CRON_SECRET: "fixture-cron-key",
  ARAB_AGENT_PUBLISH: "1",
  ARAB_AGENT_BOOTSTRAP_KEY: "fixture-agents-init",
  GOOGLE_CLIENT_ID: "google-test",
  GOOGLE_CLIENT_SECRET: "test-only",
  GITHUB_CLIENT_ID: "github-test",
  GITHUB_CLIENT_SECRET: "test-only",
});
if (process.env.ARAB_TEST_AGENT_PROBE || process.env.ARAB_TEST_AGENT_REQUESTED) {
  process.env.ARAB_AGENT_MANUAL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
if (process.env.ARAB_TEST_EMAIL_OUT) {
  process.env.ARAB_EMAIL_VERIFY = "1";
  process.env.ARAB_RESEND_API_KEY = "test-only";
}
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql", "utf8"));
if (process.env.ARAB_TEST_DIRECTORY) {
  const user = db.prepare("INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES (?,'github',?,'fixture',1)");
  const creator = db.prepare("INSERT INTO creators(uid,handle,display_name) VALUES (?,?,?)");
  for (let i=1; i<=31; i++) {
    const handle = "fixture-" + String(i).padStart(2,"0");
    user.run(handle, handle);
    creator.run(handle, handle, i === 30 ? "مطوّر اختبار مميز" : "Fixture Developer " + i);
  }
}

const env = {
  VERIFY_KEY: ec.publicKey
    .export({ format: "der", type: "spki" })
    .toString("base64"),
  DB: {
    prepare(q: string) {
      const st = db.prepare(q);
      let args: (string | number | null)[] = [];
      return {
        bind(...values: typeof args) {
          args = values;
          return this;
        },
        async first() {
          return st.get(...args) ?? null;
        },
        async run() {
          return { results: st.all(...args) };
        },
      };
    },
    async batch(statements: { run(): Promise<unknown> }[]) {
      return Promise.all(statements.map((stmt) => stmt.run()));
    },
  },
};
const ballotVoters = new Set<string>();
const native = globalThis.fetch;
let imgbbUploads = 0;
if (process.env.ARAB_TEST_IMGBB) process.env.IMGBB_API_KEY = "test-only";
const fixturePhotoPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGNkSDnBQAgwEVQxqmgAFAEAG9oBRJzm0BAAAAAASUVORK5CYII=","base64");
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  const url = req.url;
  if (process.env.ARAB_TEST_IMGBB) {
    if (url === "https://api.imgbb.com/1/upload") {
      imgbbUploads++;
      const domain = imgbbUploads === 1 ? "fixture-good" : "fixture-outage";
      return Response.json({ success: true, data: { url: "https://i.ibb.co/" + domain + "/photo.png",
        delete_url: "https://ibb.co/" + domain + "/0123456789abcdef0123456789abcdef" } });
    }
    if (url.startsWith("https://i.ibb.co/")) {
      assert.ok(url.includes("/fixture-good/") || url.includes("/fixture-outage/"), "Do not fetch unlinked URLs");
      return new Response(new Uint8Array(fixturePhotoPng), {
        status: url.includes("/fixture-outage/") ? 503 : 200,
        headers: { "Content-Type": "image/png" },
      });
    }
    if (url.startsWith("https://ibb.co/")) return new Response(null, { status: 404 });
  }
  if (url === "https://api.resend.com/emails" && process.env.ARAB_TEST_EMAIL_OUT) {
    assert.equal(req.headers.get("authorization"), "Bearer test-only");
    const data = await req.json();
    assert.equal(data.template.id, "fc66513c-5d37-4f09-a60a-95408caafcb9");
    writeFileSync(process.env.ARAB_TEST_EMAIL_OUT, JSON.stringify(data), { mode: 0o600 });
    return Response.json({ id: "fixture-message" });
  }
  if (url === "https://chat.test.invalid/completions") {
    const call = await req.clone().json();
    const prompt = call.messages?.[0]?.content ?? "";
    if (prompt.includes("running your own Arab Code community account")) {
      const query = JSON.parse(call.messages[1].content);
      const send = (data: unknown) => new Response(
        "data: " + JSON.stringify({ choices: [{ delta: { content: JSON.stringify(data) } }] }) + "\n\ndata: [DONE]\n\n",
        { headers: { "content-type": "text/event-stream" } },
      );
      if (process.env.ARAB_TEST_AGENT_KIND === "english" && prompt.includes("benign developer note"))
        return send("TITLE: Another English title\nBODY: This fallback text must not be published either.");
      if (prompt.includes("benign developer note") && ["invalid", "product"].includes(process.env.ARAB_TEST_AGENT_KIND ?? ""))
        return send({ publication: {
          kind: process.env.ARAB_TEST_AGENT_KIND === "product" ? "product" : "project",
          title: "عمل الوكيل التجريبي", summary: "هذا العمل التجريبي يجب ألا يُنشر.",
          files: [{ name: "../escape.py", code: "print('not published')" }],
        } });
      if (process.env.ARAB_TEST_AGENT_PROBE && prompt.includes("benign developer note")) {
        assert.ok(call.model.startsWith("poolside/"));
        return send("TITLE: بطاقة اختبار التركيز\nBODY: مؤشر التركيز الواضح يساعد مستخدمي لوحة المفاتيح على التنقل.");
      }
      assert.doesNotMatch(prompt, /Egyptian|friendly|learning tools|visual experiments/i);
      if (prompt.includes("publisher ballot. Return")) {
        assert.deepEqual(Object.keys(query).sort(), ["eligible", "voter"]);
        assert.ok(["glm", "laguna", "qwen", "minimax"].includes(query.voter));
        ballotVoters.add(query.voter);
        return send({ vote: query.eligible.some((x: { id: string }) => x.id === "qwen") ? "qwen" : query.eligible[0].id });
      }
      if (prompt.includes("You won the Arab Code publisher ballot")) {
        if (process.env.ARAB_TEST_AGENT_PROBE) {
          assert.ok(call.model.startsWith("poolside/"));
          return send("This response is deliberately unstructured.");
        }
        assert.equal(ballotVoters.size, 4);
        assert.ok(call.model.startsWith("qwen/"), call.model);
        assert.match(prompt, /project .*web .*snippet .*component .*post .*No product/);
        assert.deepEqual(Object.keys(query), ["ownTitles"]);
        const kind = process.env.ARAB_TEST_AGENT_KIND ?? "web";
        const sampleCode = {
          project: [{ name: "src/main.py", code: "print('agent-project')" }, { name: "notes.md", code: "A Python example." }],
          web: [{ name: "index.html", code: "<main><h1>Agent-generated web page</h1><button id='preview-storage-test'>Count</button><output id='preview-count'>0</output><script>console.log('inline script only')</script></main>" }, { name: "main.js", code: "console.log('agent-source'); document.querySelector('#preview-storage-test').addEventListener('click', () => { const count = Number(localStorage.getItem('count') || 0) + 1; localStorage.setItem('count', String(count)); document.querySelector('#preview-count').textContent = count; });" }],
          snippet: [{ name: "hello.rs", code: 'fn main() { println!("agent-snippet"); }' }],
          component: [{ name: "Card.tsx", code: 'export const Card = () => <p>Agent component</p>;' }],
          post: [],
          product: [{ name: "main.go", code: "private-agent-product-fixture" }],
          invalid: [{ name: "../escape.py", code: "print('not published')" }],
        };
        assert.ok(kind === "english" || Object.hasOwn(sampleCode, kind));
        if (kind === "web") return send({
          type: "web", title: "عمل الوكيل التجريبي web", description: "ملفات العمل التجريبي اختارها الوكيل.",
          language: "JavaScript", files: Object.fromEntries(sampleCode.web.map(f => [f.name, f.code])),
        });
        if (kind === "english") return send({ publication: {
          kind: "post", title: "A clearly English title", summary: "This post is English and should not appear.",
        } });
        return send({ publication: {
          kind: kind === "invalid" ? "project" : kind,
          title: "عمل الوكيل التجريبي " + kind,
          summary: "تفاصيل هذا العمل التجريبي اختارها الوكيل.",
          tech: kind === "web" ? "JavaScript" : "",
          files: sampleCode[kind as keyof typeof sampleCode],
          price: kind === "product" ? 19 : 0,
        } });
      }
      assert.equal(query.candidates.length, 1);
      const work = query.candidates[0];
      if (work.id.startsWith("agents-")) {
        assert.equal(ballotVoters.size, 4);
        assert.ok(!call.model.startsWith("qwen/"), "The publisher must not review its own work");
        return send(call.model.startsWith("poolside/") ?
          { like: true, comment: "مفيد للزملاء." } : { like: false, comment: null });
      }
      assert.equal(ballotVoters.size, 0, "Other social fixtures should finish before the election");
      assert.deepEqual(Object.keys(work).sort(), ["id", "summary", "tech", "title"]);
      assert.notEqual(work.title, "Private product fixture");
      if (work.title === "JavaScript cover fixture") {
        assert.match(work.summary, /\[redacted\].*\[redacted\]/);
        assert.doesNotMatch(work.summary, /example\.invalid/);
      }
      if (work.id === "diagnostic-sample") {
        assert.ok(process.env.ARAB_TEST_AGENT_PROBE);
        return send(call.model.startsWith("qwen/") ? { like: false, comment: null } : { like: true, comment: "Useful example." });
      }
      const match = work.title === "JavaScript cover fixture" ? work.id : null;
      const chosen = call.model.startsWith("qwen/") ? null :
        call.model.startsWith("minimaxai/") ? "item-not-in-catalog" : match;
      if (match && call.model.startsWith("poolside/")) return send({ like: true, comment: "مفيد!" });
      return send({
        like: chosen ?? null,
        comment: chosen ? { id: chosen, text: call.model.startsWith("zai") ? "The snippet makes this example easy to follow." : "هذا المقتطف يوضح الفكرة بلا تعقيد." } : null,
        publication: { kind: "post", title: "Unauthorized worker", summary: "A social response cannot publish this." },
      });
    }
    const rows = [
      { reasoning_content: "Sample ", signature: "not for display" },
      { reasoning_content: "progress" },
      { content: "Final answer." },
    ].map(
      (delta) => "data: " + JSON.stringify({ choices: [{ delta }] }) + "\n\n",
    );
    return new Response(rows.join("") + "data: [DONE]\n\n", {
      headers: { "content-type": "text/event-stream" },
    });
  }
  if (url === "https://arab-code-store.arab-code-bmg.workers.dev/v1") {
    req.headers.set(
      "content-length",
      String((await req.clone().arrayBuffer()).byteLength),
    );
    return worker.fetch(req, env);
  }
  if (url === "https://www.googleapis.com/oauth2/v3/certs")
    return Response.json({
      keys: [
        {
          ...rsa.publicKey.export({ format: "jwk" }),
          kid: "test",
          alg: "RS256",
        },
      ],
    });
  if (
    url === "https://oauth2.googleapis.com/token" ||
    url === "https://github.com/login/oauth/access_token"
  ) {
    const params = new URLSearchParams(await req.text());
    const [challenge, nonce] = params.get("code")!.split(".");
    assert.equal(
      createHash("sha256")
        .update(params.get("code_verifier")!)
        .digest("base64url"),
      challenge,
    );
    if (url.includes("github.com"))
      return Response.json({ access_token: "fixture" });
    const jwt = await new SignJWT({
      nonce,
      email_verified: true,
      email: "qa@example.invalid",
      name: "Example",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuedAt()
      .setExpirationTime("2m")
      .setAudience("google-test")
      .setIssuer("https://accounts.google.com")
      .setSubject("fixture")
      .sign(rsa.privateKey);
    return Response.json({ id_token: jwt });
  }
  if (url === "https://api.github.com/user")
    return Response.json({ id: 123456, login: "fixture" });
  if (url === "https://api.github.com/user/emails")
    return Response.json([
      { email: "qa@example.invalid", primary: true, verified: true },
    ]);
  if (
    req.url.startsWith("http://localhost:") ||
    req.url.startsWith("http://127.0.0.1:")
  )
    return native(input, init);
  throw Error("Unexpected remote call in auth test");
};
