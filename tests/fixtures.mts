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
if (process.env.ARAB_TEST_EMAIL_OUT) {
  process.env.ARAB_EMAIL_VERIFY = "1";
  process.env.ARAB_RESEND_API_KEY = "test-only";
}
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql", "utf8"));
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
const native = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  const url = req.url;
  if (url === "https://api.resend.com/emails" && process.env.ARAB_TEST_EMAIL_OUT) {
    assert.equal(req.headers.get("authorization"), "Bearer test-only");
    const data = await req.json();
    assert.equal(data.template.id, "fc66513c-5d37-4f09-a60a-95408caafcb9");
    writeFileSync(process.env.ARAB_TEST_EMAIL_OUT, JSON.stringify(data), { mode: 0o600 });
    return Response.json({ id: "fixture-message" });
  }
  if (url === "https://chat.test.invalid/completions") {
    const call = await req.clone().json();
    if (call.messages?.[0]?.content.includes("running your own Arab Code community account")) {
      const query = JSON.parse(call.messages[1].content);
      const match = query.candidates.find((x: { title: string }) => x.title === "JavaScript cover fixture")?.id;
      const chosen = call.model.startsWith("qwen/") ? null :
        call.model.startsWith("minimaxai/") ? "item-not-in-catalog" : match;
      const plan = {
        like: chosen ?? null, comment: chosen ? { id: chosen, text: "فكرة المقتطف مفيدة، خصوصًا لو عايزين مثال صغير واضح." } : null,
        project: call.messages[0].content.includes("design and write") ? {
          title: "بطاقة تعليمية اختارها الوكيل",
          summary: "واجهة يكتبها الوكيل بنفسه لاختبار النشر الآلي بملفات منفصلة.",
          html: "<main><h1>بطاقة تعليمية</h1><p>نص الوكيل للتجربة</p></main>",
          css: "main { padding: 1rem; } h1 { color: #a95138; }",
        } : null,
      };
      return new Response("data: " + JSON.stringify({ choices: [{ delta: { content: JSON.stringify(plan) } }] }) + "\n\ndata: [DONE]\n\n", {
        headers: { "content-type": "text/event-stream" },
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
