import express from "express";
import session from "express-session";
import { RedisStore } from "connect-redis";
import { createClient } from "redis";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const provider = "https://arabcode.bmg-inc.web.id";
const { ARAB_CLIENT_ID, ARAB_CLIENT_SECRET, ARAB_REDIRECT_URI, SESSION_SECRET, REDIS_URL } = process.env;
const key = /^[A-Za-z0-9_-]{43}$/;
if (!key.test(ARAB_CLIENT_ID || "") || !key.test(ARAB_CLIENT_SECRET || "") ||
    !ARAB_REDIRECT_URI?.startsWith("https://") || !SESSION_SECRET || SESSION_SECRET.length < 32 || !REDIS_URL)
  throw new Error("Missing OAuth or session configuration");

const redis = createClient({ url: REDIS_URL });
redis.on("error", () => console.error("Session store unavailable"));
await redis.connect();
const app = express();
// This example listens on loopback behind a local HTTPS reverse proxy.
app.set("trust proxy", "loopback");
app.use(session({
  store: new RedisStore({ client: redis, prefix: "arab-oauth:" }),
  name: "__Host-app-session", secret: SESSION_SECRET,
  saveUninitialized: false, resave: false,
  cookie: { secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 * 60 * 60 * 1000 },
}));
app.use((_req, res, next) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  next();
});
const save = req => new Promise((resolve, reject) =>
  req.session.save(err => err ? reject(err) : resolve()));
const regenerate = req => new Promise((resolve, reject) =>
  req.session.regenerate(err => err ? reject(err) : resolve()));
const nonce = () => randomBytes(32).toString("base64url");

app.get("/auth/arabcode/start", async (req, res) => {
  const state = nonce(), verifier = nonce();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  req.session.oauth = { state, verifier, expires: Date.now() + 5 * 60_000 };
  await save(req);

  const url = new URL("/ar/oauth/authorize", provider);
  url.search = new URLSearchParams({
    client_id: ARAB_CLIENT_ID, redirect_uri: ARAB_REDIRECT_URI,
    response_type: "code", scope: "read:user", state,
    code_challenge: challenge, code_challenge_method: "S256",
  }).toString();
  res.redirect(302, url.toString());
});

app.get("/auth/arabcode/callback", async (req, res) => {
  const { state, code, error } = req.query;
  const pending = req.session.oauth;
  if (!pending || pending.expires < Date.now() || typeof state !== "string" ||
      !key.test(state) || !timingSafeEqual(Buffer.from(state), Buffer.from(pending.state)))
    return res.status(400).send("Invalid or expired sign-in. Start again.");

  delete req.session.oauth;
  await save(req);
  if (error === "access_denied") return res.status(403).send("Sign-in was cancelled.");
  if (error !== undefined || typeof code !== "string" || !key.test(code))
    return res.status(400).send("No valid authorization code. Start again.");

  try {
    const auth = Buffer.from(ARAB_CLIENT_ID + ":" + ARAB_CLIENT_SECRET).toString("base64");
    const token = await fetch(provider + "/api/oauth/token", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + auth },
      body: new URLSearchParams({
        grant_type: "authorization_code", code, code_verifier: pending.verifier,
        redirect_uri: ARAB_REDIRECT_URI,
      }),
    });
    if (!token.ok) throw new Error();
    const { access_token } = await token.json();
    if (typeof access_token !== "string" || !key.test(access_token)) throw new Error();

    const profile = await fetch(provider + "/api/oauth/userinfo", {
      redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + access_token },
    });
    if (!profile.ok) throw new Error();
    const { id, name, username } = await profile.json();
    if (typeof id !== "string" || !key.test(id) || typeof name !== "string" || typeof username !== "string") throw new Error();

    // In an existing app, look up/create the local user by (provider, client ID, id).
    await regenerate(req);
    req.session.user = { provider, clientId: ARAB_CLIENT_ID, id, name, username };
    await save(req);
    return res.redirect(303, "/me");
  } catch {
    return res.status(502).send("Sign-in could not be completed. Start again.");
  }
});

app.get("/me", (req, res) => req.session.user
  ? res.json(req.session.user) : res.status(401).send("Not signed in"));
app.use((_err, _req, res, _next) => res.status(503).send("Sign-in temporarily unavailable."));
app.listen(Number(process.env.PORT || 3000), "127.0.0.1");
