// Preload only into a local Next test process. Never use deployment credentials.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync } from "node:fs";
import { generateKeyPairSync, randomBytes, createHash } from "node:crypto";
import { SignJWT } from "jose";
import sourceWorker from "../db/worker.ts";
import assert from "node:assert/strict";

if (
  process.env.VERCEL ||
  process.env.ARAB_AUTH_KEY ||
  process.env.ARAB_DB_SIGNING_KEY
)
  throw Error("Use an isolated test environment");
const worker = process.env.ARAB_TEST_WORKER_BUNDLE
  ? (await import(process.env.ARAB_TEST_WORKER_BUNDLE)).default as typeof sourceWorker
  : sourceWorker;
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
  VANITASX_CLIENT_ID: "vanitasx-test",
  VANITASX_CLIENT_SECRET: "test-only",
  DISCORD_CLIENT_ID: "discord-test",
  DISCORD_CLIENT_SECRET: "test-only",
  VERCEL_APP_CLIENT_ID: "vercel-test",
  VERCEL_APP_CLIENT_SECRET: "test-only",
});
if (process.env.ARAB_TEST_AGENT_PROBE || process.env.ARAB_TEST_AGENT_REQUESTED) {
  process.env.ARAB_AGENT_MANUAL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
if (process.env.ARAB_TEST_EMAIL_OUT) {
  if (!process.env.ARAB_TEST_ROLE_REVERIFY) process.env.ARAB_EMAIL_VERIFY = "1";
  process.env.ARAB_RESEND_API_KEY = "test-only";
}
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql", "utf8"));
if (process.env.ARAB_OAUTH_PROVIDER === "1") {
  db.exec(`CREATE TRIGGER oauth_author_fixture AFTER INSERT ON users WHEN NEW.provider='google' BEGIN
    INSERT INTO creators(uid,handle,display_name) VALUES (NEW.id,'studio-demo','Studio Demo');
  END;
  CREATE TRIGGER oauth_fixture AFTER INSERT ON users WHEN NEW.provider='github' BEGIN
    INSERT INTO creators(uid,handle,display_name) VALUES (NEW.id,'member-demo','Demo Member');
    INSERT INTO profile_images(uid,slot,url,delete_box)
      VALUES (NEW.id,'avatar','/api/profile/photo/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','fixture-avatar');
  END;`);
}
if (process.env.ARAB_TEST_DEVICE_PREVIEW) {
  db.exec(`INSERT INTO users(id,provider,subject_key,profile_box,email_verified)
    VALUES ('preview-fixture','github','preview-fixture','fixture',1);
    INSERT INTO creators(uid,handle,display_name) VALUES ('preview-fixture','preview-fixture','Preview fixture author');`);
  const insert = db.prepare("INSERT INTO works(id,uid,kind,title,tech,source,live,updated) VALUES (?,'preview-fixture',?,?, 'HTML',?,1,?)");
  insert.run("device-preview", "web", "Preview dimensions fixture", JSON.stringify([{ name: "index.html", code: `
    <!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
    <style>#desktop-only{display:none} @media(min-width:1600px){#desktop-only{display:block}} body{height:1400px}</style></head>
    <body><h1>Preview dimensions fixture</h1><p id="desktop-only">Desktop navigation</p><output id="counter">0</output>
    <script>addEventListener('click',()=>{const counter=document.querySelector('#counter');counter.textContent=Number(counter.textContent)+1;});</script></body></html>`
  }]), Date.now());
  insert.run("code-preview-fallback", "snippet", "Code cover fixture", JSON.stringify([{ name: "main.js", code: "console.log('fixture');" }]), Date.now() - 1);
}

if (process.env.ARAB_TEST_DIRECTORY) {
  const user = db.prepare("INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES (?,'github',?,'fixture',1)");
  const creator = db.prepare("INSERT INTO creators(uid,handle,display_name) VALUES (?,?,?)");
  for (let i=1; i<=31; i++) {
    const handle = "fixture-" + String(i).padStart(2,"0");
    user.run(handle, handle);
    creator.run(handle, handle, i === 30 ? "مطوّر اختبار مميز" : "Fixture Developer " + i);
  }
}

if (process.env.ARAB_TEST_IMGBB) {
  db.exec(`INSERT INTO users(id,provider,subject_key,profile_box,email_verified)
    VALUES ('legacy-fixture','github','legacy-fixture','fixture',1);
    INSERT INTO creators(uid,handle,display_name) VALUES ('legacy-fixture','legacy-fixture','Legacy fixture');
    INSERT INTO profile_images(uid,slot,url,delete_box) VALUES
      ('legacy-fixture','cover','https://i.ibb.co/fixture-good/photo.png','fixture-cover'),
      ('legacy-fixture','avatar','https://i.ibb.co/fixture-outage/photo.png','fixture-avatar');`);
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
const fixtureStorage = new Map<string,Uint8Array>();
let fixtureDeletes = 0;
if (process.env.ARAB_TEST_SUPABASE) {
  process.env.SUPABASE_MEDIA_GATEWAY_URL = "https://fixture.supabase.co/functions/v1/profile-media";
  process.env.SUPABASE_MEDIA_GATEWAY_KEY = "only-a-test";
}
const fixturePhotoPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGNkSDnBQAgwEVQxqmgAFAEAG9oBRJzm0BAAAAAASUVORK5CYII=","base64");
if (process.env.ARAB_TEST_ADMIN_MAIL) {
  process.env.ARAB_RESEND_API_KEY = "test-only";
  process.env.ARAB_ADMIN_MAIL_SENDERS = JSON.stringify([
    {id:"legacy",label:"Legacy",from:"NO-REPLY@mail.arabcode.bmg-inc.web.id"},
    {id:"second",label:"Second",from:"operator@example.invalid",replyTo:"untrusted@example.invalid"},
  ]);
}
if (process.env.ARAB_TEST_SAFETY_REPORTS) process.env.GROQ_API_KEY = "synthetic-guardian-key";
if (process.env.ARAB_TEST_TURNSTILE) process.env.TURNSTILE_SECRET_KEY="fixture-turnstile-only";
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  const url = req.url;
  if (process.env.ARAB_TEST_TURNSTILE && url==="https://challenges.cloudflare.com/turnstile/v0/siteverify") {
    const payload=await req.json() as {secret:string;response:string};
    assert.equal(payload.secret,"fixture-turnstile-only");
    const action=payload.response==="fixture-registration-proof"?"signup":"reset_password";
    return Response.json({success:["fixture-registration-proof","fixture-recovery-proof"].includes(payload.response),
      hostname:"localhost",action});
  }

  if (process.env.ARAB_TEST_SUPABASE && url.startsWith("https://fixture.supabase.co/")) {
    const id = /^https:\/\/fixture\.supabase\.co\/functions\/v1\/profile-media\/([A-Za-z0-9_-]{32})$/.exec(url)?.[1];
    assert.ok(id);
    assert.equal(req.headers.get("authorization"), "Bearer only-a-test");
    if (req.method === "POST") {
      assert.equal(req.headers.get("content-type"), "image/webp");
      assert.equal(req.headers.get("x-upsert"), "false");
      if (fixtureStorage.has(id)) return new Response(null, { status: 409 });
      fixtureStorage.set(id, new Uint8Array(await req.arrayBuffer()));
      return new Response(null, { status: 201 });
    }
    if (req.method === "DELETE") {
      if (++fixtureDeletes === 3) return new Response(null, { status: 503 });
      fixtureStorage.delete(id);
      if (process.env.ARAB_TEST_ACCOUNT_MEDIA_OUT)
        writeFileSync(process.env.ARAB_TEST_ACCOUNT_MEDIA_OUT,id);
      return new Response(null, { status: 204 });
    }
    assert.equal(req.method, "GET");
    const bytes = fixtureStorage.get(id);
    return bytes ? new Response(new Uint8Array(bytes), { headers: { "Content-Type":"image/webp" } })
      : new Response(null, { status: 404 });
  }
  if (process.env.ARAB_TEST_IMGBB) {
    assert.notEqual(url, "https://api.imgbb.com/1/upload", "New uploads must not use ImgBB");
    if (url.startsWith("https://i.ibb.co/")) {
      assert.ok(url.includes("/fixture-good/") || url.includes("/fixture-outage/"), "Do not fetch unlinked URLs");
      return new Response(new Uint8Array(fixturePhotoPng), {
        status: url.includes("/fixture-outage/") ? 503 : 200,
        headers: { "Content-Type": "image/png" },
      });
    }
    if (url.startsWith("https://ibb.co/")) return new Response(null, { status: 404 });
  }
  if (url === "https://api.resend.com/emails/batch" && process.env.ARAB_TEST_ADMIN_MAIL) {
    assert.equal(req.headers.get("authorization"), "Bearer test-only");
    assert.match(req.headers.get("idempotency-key") || "", /^arab-admin\/[a-f0-9-]{36}$/);
    const records = await req.json();
    assert.deepEqual(records, [{from:"Arab Code Alerts <alerts@mail.arabcode.bmg-inc.web.id>",to:["qa@example.invalid"],subject:"Synthetic notice",text:"Testing verified delivery.\n\nهذا العنوان لا يستقبل الردود. للمساعدة، أرسل رسالة جديدة إلى support@mail.arabcode.bmg-inc.web.id.\nThis address does not accept replies. For support, send a new email to support@mail.arabcode.bmg-inc.web.id."}]);
    return Response.json({data:[{id:"fixture-admin-notice"}]});
  }
  if (url === "https://api.resend.com/emails" && process.env.ARAB_TEST_EMAIL_OUT) {
    assert.equal(req.headers.get("authorization"), "Bearer test-only");
    const data = await req.json();
    assert.equal(data.from, "Arab Code <accounts@mail.arabcode.bmg-inc.web.id>");
    assert.equal(data.reply_to, undefined);
    assert.match(data.text, /support@mail\.arabcode\.bmg-inc\.web\.id/);
    assert.match(data.html, /mailto:support@mail\.arabcode\.bmg-inc\.web\.id/);
    if (/\/activate#/.test(data.text)) assert.match(data.html, /\/activate#/);
    else {
      assert.ok(process.env.ARAB_TEST_PASSWORD_RESET, "Unexpected inline mail");
      assert.ok(req.headers.get("idempotency-key"));
      assert.match(data.html,/#cc785c/i);
      assert.match(data.html,/dir="ltr"[^>]*>\d{8}</);
      assert.match(data.text,/^\d{8}$/m);
      assert.match(data.html,/\d{8}/);
    }
    writeFileSync(process.env.ARAB_TEST_EMAIL_OUT, JSON.stringify(data), { mode: 0o600 });
    return Response.json({ id: "fixture-message" });
  }
  if (url === "https://api.groq.com/openai/v1/chat/completions" && process.env.ARAB_TEST_SAFETY_REPORTS) {
    assert.equal(req.headers.get("authorization"),"Bearer synthetic-guardian-key");
    const call=await req.json();
    assert.equal(call.messages.length,2);
    const {surface,untrusted_excerpt:sample}=JSON.parse(call.messages[1].content);
    assert.ok(["work","comment","chat"].includes(surface));
    assert.doesNotMatch(sample,/PRIOR-TURN-NEVER-SCREEN|GUARD_TEST_PROTECTED_PRIVATE_CODE|guard-hidden@example\.invalid/);
    if(sample.includes("synthetic-guardian-provider-503"))return new Response(null,{status:503});
    if(sample.includes("synthetic-guardian-provider-429"))return new Response(null,{status:429});
    assert.equal(call.model,surface==="comment"?"qwen/qwen3.8-27b":"openai/gpt-oss-safeguard-20b");
    assert.equal(call.reasoning_effort,surface==="comment"?"none":"low");
    if(surface==="comment")assert.equal(call.response_format.type,"json_object");
    else assert.equal(call.response_format.json_schema.strict,false);
    if(surface==="comment")assert.match(call.messages[0].content,/explicit profanity.*even if it is not directed at a person/);
    else assert.match(call.messages[0].content,/do not flag profanity on its own/);
    const flagged=sample.includes("synthetic-flag-marker")||(surface==="comment" && sample==="هو إيه المنيكة دي؟");
    const content=sample.includes("synthetic-guardian-invalid-output")?'{"category":"abuse","extra":"not allowed"}':
      JSON.stringify({category:flagged?"abuse":"none"});
    return Response.json({choices:[{finish_reason:"stop",message:{content}}]});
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
    if (process.env.ARAB_TEST_ROLE_REVERIFY && process.env.ARAB_TEST_EMAIL_OUT) {
      const fixture=await req.clone().json();
      if (fixture.op==="adminSearch" && fixture.term==="fixture-turn-on-verification") process.env.ARAB_EMAIL_VERIFY="1";
    }
    return worker.fetch(req, env);
  }
  if (url === "https://vercel.com/.well-known/jwks" || url === "https://www.googleapis.com/oauth2/v3/certs")
    return Response.json({
      keys: [
        {
          ...rsa.publicKey.export({ format: "jwk" }),
          kid: "test",
          alg: "RS256",
        },
      ],
    });
  if (url === "https://api.vercel.com/login/oauth/token") {
    const params = new URLSearchParams(await req.text());
    assert.equal(params.get("grant_type"), "authorization_code");
    assert.equal(params.get("client_id"), "vercel-test");
    assert.equal(params.get("client_secret"), "test-only");
    assert.equal(params.get("redirect_uri"), "https://arabcode.bmg-inc.web.id/api/auth/callback/vercel");
    const [challenge, nonce] = params.get("code")!.split(".");
    assert.equal(createHash("sha256").update(params.get("code_verifier")!).digest("base64url"), challenge);
    const email = ["1", "vercel"].includes(process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS ?? "")
      ? "qa-vercel@example.invalid" : "qa@example.invalid";
    const jwt = await new SignJWT({
      nonce, email, email_verified: true, name: "Vercel Fixture", preferred_username: "vercelfixture",
    }).setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuedAt().setExpirationTime("2m").setAudience("vercel-test")
      .setIssuer("https://vercel.com").setSubject(process.env.ARAB_TEST_EMAIL_COLLISION ? "vercel-collision-fixture" : "vercel-fixture").sign(rsa.privateKey);
    return Response.json({ access_token: "vercel-fixture", id_token: jwt, token_type: "Bearer" });
  }
  if (url === "https://api.vercel.com/login/oauth/userinfo") {
    assert.equal(req.headers.get("authorization"), "Bearer vercel-fixture");
    return Response.json({
      sub: process.env.ARAB_TEST_EMAIL_COLLISION ? "vercel-collision-fixture" : "vercel-fixture",
      email: ["1", "vercel"].includes(process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS ?? "")
        ? "qa-vercel@example.invalid" : "qa@example.invalid",
      email_verified: true,
      name: "Vercel Fixture",
      preferred_username: "vercelfixture",
    });
  }
  if (url === "https://vanitasx.com/api/v1/oauth/token") {
    // VanitasX documents a JSON token exchange (not form-encoded).
    const params = JSON.parse(await req.text()) as Record<string, string>;
    assert.equal(params.grant_type, "authorization_code");
    assert.equal(params.client_id, "vanitasx-test");
    assert.equal(params.client_secret, "test-only");
    const [challenge] = params.code!.split(".");
    assert.equal(
      createHash("sha256").update(params.code_verifier!).digest("base64url"),
      challenge,
    );
    return Response.json({ access_token: "vanitasx-fixture", token_type: "Bearer", expires_in: 3600 });
  }
  if (url === "https://vanitasx.com/api/v1/oauth/userinfo") {
    assert.equal(req.headers.get("authorization"), "Bearer vanitasx-fixture");
    return Response.json({
      ok: true,
      data: {
        id: process.env.ARAB_TEST_EMAIL_COLLISION ? "vx-collision-fixture" : "vx-fixture-1",
        email: ["1","vanitasx"].includes(process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS ?? "") ? "qa-vanitasx@example.invalid" : "qa@example.invalid",
        name: "Vanitas Fixture",
        username: "vanitasfixture",
        email_verified: true,
      },
    });
  }
  if (
    url === "https://discord.com/api/users/@me"
  ) {
    assert.equal(req.headers.get("authorization"), "Bearer fixture");
    return Response.json({ id: process.env.ARAB_TEST_EMAIL_COLLISION ? "223456789012345678" : "123456789012345678", username: "fixture", global_name: "Fixture", email: ["1","discord"].includes(process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS ?? "") ? "qa-discord@example.invalid" : "qa@example.invalid", verified: true });
  }
  if (
    url === "https://oauth2.googleapis.com/token" ||
    url === "https://github.com/login/oauth/access_token" ||
    url === "https://discord.com/api/oauth2/token"
  ) {
    const params = new URLSearchParams(await req.text());
    const [challenge, nonce] = params.get("code")!.split(".");
    assert.equal(
      createHash("sha256")
        .update(params.get("code_verifier")!)
        .digest("base64url"),
      challenge,
    );
    if (url.includes("github.com") || url.includes("discord.com"))
      return Response.json({ access_token: "fixture" });
    const jwt = await new SignJWT({
      nonce,
      email_verified: true,
      email: ["1","google"].includes(process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS ?? "") ? "qa-google@example.invalid" : "qa@example.invalid",
      name: "Example",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuedAt()
      .setExpirationTime("2m")
      .setAudience("google-test")
      .setIssuer("https://accounts.google.com")
      .setSubject(process.env.ARAB_TEST_EMAIL_COLLISION ? "google-collision-fixture" : "fixture")
      .sign(rsa.privateKey);
    return Response.json({ id_token: jwt });
  }
  if (url === "https://api.github.com/user")
    return Response.json({ id: process.env.ARAB_TEST_EMAIL_COLLISION ? 223456 : 123456, login: "fixture" });
  if (url === "https://api.github.com/user/emails")
    return Response.json([
      { email: ["1","github"].includes(process.env.ARAB_TEST_SEPARATE_PROVIDER_EMAILS ?? "") ? "qa-github@example.invalid" : "qa@example.invalid", primary: true, verified: true },
    ]);
  if (
    req.url.startsWith("http://localhost:") ||
    req.url.startsWith("http://127.0.0.1:")
  )
    return native(input, init);
  throw Error("Unexpected remote call in auth test");
};
