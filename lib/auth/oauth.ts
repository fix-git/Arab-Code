import { googleOwnerProof } from "./admin";
import { linkedAccount, offerLink, pendingDigest, rememberLink } from "./vanitas-link";
import "server-only";
import { randomUUID } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { vercelConfig, vercelIdentity } from "./vercel";
import { NextRequest, NextResponse } from "next/server";
import { digest, index, random, seal, open } from "./crypto";
import { origin, flags, throttle, issue, json, noStore } from "./session";
import { emailKey, registerAccount } from "./account-email";
import { oauthEnabled, validatedOAuthRequest } from "./oauth-provider";
import { securityEvent } from "../security-log";

// Controlled, secret-free failure detail for the audit log: our own thrown
// messages are plain words ("Missing verified identity"); anything with
// punctuation/URLs/tokens from libraries or providers is reduced to the error
// class name.
function failureDetail(err: unknown) {
  if (err instanceof Error) {
    if (/^[A-Za-z][A-Za-z ]{0,47}$/.test(err.message)) return err.message;
    return err.name;
  }
  return "unknown";
}

type Provider = "github" | "google" | "vanitasx" | "discord" | "vercel";
type Attempt = {
  provider: Provider;
  state: string;
  verifier: string;
  nonce: string;
  lang: "ar" | "en";
  expires: number;
  authorization?: Record<string,string>;
  linkConsent?: string;
};
const attemptCookie = "__Host-arab-oauth";
// RFC 9207 callback issuer identification. Providers that implement it send
// `iss` on the redirect; Google sends https://accounts.google.com. Providers
// without an entry stay strict: an unexpected `iss` is still rejected.
const callbackIssuers: Partial<Record<Provider, readonly string[]>> = {
  google: ["https://accounts.google.com", "accounts.google.com"],
  vercel: ["https://vercel.com"],
};
const jwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
function config(provider: Provider) {
  return provider === "vercel"
    ? vercelConfig()
    : provider === "google"
    ? {
        id: process.env.GOOGLE_CLIENT_ID,
        secret: process.env.GOOGLE_CLIENT_SECRET,
        authorize: "https://accounts.google.com/o/oauth2/v2/auth",
        token: "https://oauth2.googleapis.com/token",
        scope: "openid email profile",
      }
    : provider === "vanitasx"
      ? {
          // The existing Vercel project has a non-renamable sensitive key missing its initial V.
          id: process.env.VANITASX_CLIENT_ID || process.env.ANITASX_CLIENT_ID,
          secret: process.env.VANITASX_CLIENT_SECRET,
          authorize: "https://vanitasx.com/oauth/consent",
          token: "https://vanitasx.com/api/v1/oauth/token",
          scope: "profile email",
        }
    : provider === "discord"
      ? {
          id: process.env.DISCORD_CLIENT_ID,
          secret: process.env.DISCORD_CLIENT_SECRET,
          authorize: "https://discord.com/oauth2/authorize",
          token: "https://discord.com/api/oauth2/token",
          scope: "identify email",
        }
      : {
          id: process.env.GITHUB_CLIENT_ID,
          secret: process.env.GITHUB_CLIENT_SECRET,
          authorize: "https://github.com/login/oauth/authorize",
          token: "https://github.com/login/oauth/access_token",
          scope: "read:user user:email",
        };
}
function callback(provider: Provider) {
  return origin + "/api/auth/callback/" + provider;
}
export function configured(provider: Provider) {
  const { id, secret } = config(provider);
  return !!(id && secret);
}
export async function begin(
  req: NextRequest,
  provider: Provider,
  lang: "ar" | "en",
  authorization?: unknown,
  linkVanitas = false,
) {
  const settings = config(provider);
  if (!settings.id || !settings.secret) {
    securityEvent("oauth_start_failed", { provider, reason: "not_configured" });
    return json({ error: "provider" }, 503);
  }
  if (await throttle(req, "oauth", 25)) {
    securityEvent("oauth_start_failed", { provider, reason: "rate_limited" });
    return json({ error: "limit" }, 429);
  }
  const attempt: Attempt = {
    provider,
    lang,
    state: random(),
    verifier: random(),
    linkConsent: linkVanitas && provider !== "vanitasx" && authorization === undefined ? pendingDigest(req) : undefined,
    nonce: random(),
    expires: Date.now() + 600000,
  };
  // Keep only validated fields in the sealed attempt, never a caller-supplied return URL.
  if (authorization !== undefined) {
    if (!oauthEnabled() || typeof authorization !== "string") {
      securityEvent("oauth_start_failed", { provider, reason: "invalid_authorization" });
      return json({error:"invalid"},400);
    }
    const request = await validatedOAuthRequest(new URLSearchParams(authorization));
    if (!request) {
      securityEvent("oauth_start_failed", { provider, reason: "invalid_authorization" });
      return json({error:"invalid"},400);
    }
    attempt.authorization = request.params;
  }
  const params = new URLSearchParams({
    client_id: settings.id,
    scope: settings.scope,
    redirect_uri: callback(provider),
    state: attempt.state,
    response_type: "code",
    code_challenge: digest(attempt.verifier),
    code_challenge_method: "S256",
  });
  if (provider === "google" || provider === "vercel") params.set("nonce", attempt.nonce);
  const result = json({ url: settings.authorize + "?" + params });
  result.cookies.set(attemptCookie, seal("oauth", attempt), {
    ...flags,
    maxAge: 600,
  });
  return result;
}
async function request<T>(url: string, opts: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...opts,
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Provider rejected request");
  return res.json();
}
async function identity(attempt: Attempt, code: string) {
  const { provider, verifier, nonce } = attempt;
  const settings = config(provider);
  if (!settings.secret || !settings.id) throw new Error("Provider disabled");
  if (provider === "vanitasx") {
    // VanitasX documents a JSON token exchange (dashboard curl example):
    // { grant_type, client_id, client_secret, code, redirect_uri, code_verifier }
    // -> { access_token, token_type, expires_in }. Identity is read from
    // the OAuth userinfo endpoint ({ sub, name, preferred_username, ... }),
    // falling back to the session-profile endpoint when it lacks an email.
    const tokenResponse = await fetch(settings.token, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        client_id: settings.id,
        client_secret: settings.secret,
        code,
        redirect_uri: callback(provider),
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(8000),
      redirect: "error",
      cache: "no-store",
    });
    if (!tokenResponse.ok) throw new Error("Provider rejected request");
    const tokenBody = (await tokenResponse.json()) as { access_token?: string; data?: { access_token?: string } };
    const accessToken = tokenBody.access_token ?? tokenBody.data?.access_token;
    if (!accessToken) throw new Error("Missing provider token");
    const headers = {
      Authorization: "Bearer " + accessToken,
      Accept: "application/json",
      "User-Agent": "Arab-code-auth",
    };
    const unwrap = (body: unknown): Record<string, unknown> => {
      const boxed = body as { data?: unknown; user?: unknown } | null;
      const value = boxed?.data ?? boxed?.user ?? body;
      return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
    };
    const readProfile = async (url: string) => unwrap(await request<unknown>(url, { headers }));
    let profile: Record<string, unknown> = {};
    try {
      profile = await readProfile("https://vanitasx.com/api/v1/oauth/userinfo");
    } catch {}
    if (typeof profile.email !== "string" || !profile.email.includes("@")) {
      try {
        const mine = await readProfile("https://vanitasx.com/api/v1/auth/me");
        for (const [field, value] of Object.entries(mine))
          if (profile[field] === undefined) profile[field] = value;
      } catch {}
    }
    const subject = profile.id ?? profile.sub;
    const email = typeof profile.email === "string" ? profile.email : "";
    const emailVerified = profile.emailVerified ?? profile.email_verified ?? profile.verified;
    const name = [profile.name, profile.displayName, profile.display_name, profile.preferred_username, profile.username]
      .find((value): value is string => typeof value === "string" && value.length > 0);
    if (
      (typeof subject !== "string" && typeof subject !== "number") ||
      !String(subject) ||
      !email.includes("@") ||
      emailVerified === false ||
      !name
    ) throw new Error("Missing verified identity");
    return { subject: String(subject), email, name };
  }
  if (provider === "vercel") {
    if (!settings.id || !settings.secret) throw new Error("Vercel provider disabled");
    return vercelIdentity({
      clientId: settings.id,
      clientSecret: settings.secret,
      code,
      codeVerifier: verifier,
      nonce,
      redirectUri: callback(provider),
    });
  }
  const token = await request<{ access_token?: string; id_token?: string }>(
    settings.token,
    {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        client_id: settings.id,
        client_secret: settings.secret,
        code,
        redirect_uri: callback(provider),
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
    },
  );
  if (provider === "google") {
    if (!token.id_token) throw new Error("Missing ID token");
    const { payload } = await jwtVerify(token.id_token, jwks, {
      algorithms: ["RS256"],
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: settings.id,
      requiredClaims: ["exp", "iat", "sub", "nonce"],
      maxTokenAge: "10m",
    });
    if (
      !payload.sub ||
      payload.nonce !== nonce ||
      payload.email_verified !== true ||
      typeof payload.email !== "string" ||
      !payload.email ||
      (payload.azp && payload.azp !== settings.id)
    )
      throw new Error("Invalid identity");
    return {
      subject: payload.sub,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "Google",
    };
  }
  const accessToken = token.access_token;
  if (!accessToken) throw new Error("Missing provider token");
  if (provider === "discord") {
    const user = await request<{
      id?: unknown; username?: unknown; global_name?: unknown;
      email?: unknown; verified?: unknown;
    }>("https://discord.com/api/users/@me", {
      headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" },
    });
    const name = [user.global_name, user.username].find(
      (value): value is string => typeof value === "string" && value.length > 0,
    );
    if (
      typeof user.id !== "string" || !/^\d{10,32}$/.test(user.id) ||
      typeof user.email !== "string" || !user.email.includes("@") ||
      user.verified !== true || !name
    ) throw new Error("Missing verified identity");
    return { subject: user.id, email: user.email, name };
  }
  const headers = {
    Authorization: "Bearer " + accessToken,
    Accept: "application/vnd.github+json",
    "User-Agent": "Arab-code-auth",
  };
  const [user, emails] = await Promise.all([
    request<{ id: number; login: string }>("https://api.github.com/user", {
      headers,
    }),
    request<Array<{ email: string; verified: boolean; primary: boolean }>>(
      "https://api.github.com/user/emails",
      { headers },
    ),
  ]);
  const email = emails.find((x) => x.primary && x.verified)?.email;
  if (
    !email ||
    typeof email !== "string" ||
    !Number.isSafeInteger(user.id) ||
    !user.login
  )
    throw new Error("Missing verified identity");
  return { subject: String(user.id), email, name: user.login };
}
export async function complete(req: NextRequest, provider: Provider) {
  const params = req.nextUrl.searchParams;
  let lang = "ar";
  let authorization: string | undefined;
  function finish(state: "normal" | "error" | "appeal" | "duplicate" | "link") {
    const path = state === "appeal" ? "/appeals"
      : authorization ? "/oauth/authorize?" + authorization + (state === "duplicate" ? "&error=existing" : state === "error" ? "&error=oauth" : "")
      : state === "normal" ? "/home" : state === "link" ? "/login?error=existing&link=vanitasx"
      : "/login?error=" + (state === "duplicate" ? "existing" : "oauth");
    const destination = "/" + lang + path;
    const response = NextResponse.redirect(new URL(destination, origin), {
      status: 303,
      headers: noStore,
    });
    response.cookies.set(attemptCookie, "", { ...flags, maxAge: 0 });
    return response;
  }
  let stage = "attempt";
  try {
    const rawAttempt = req.cookies.get(attemptCookie)?.value || "";
    let a: Attempt;
    try {
      a = open<Attempt>("oauth", rawAttempt);
    } catch {
      securityEvent("oauth_failed", {
        provider,
        stage,
        reason: rawAttempt ? "invalid_attempt_cookie" : "missing_attempt_cookie",
      });
      return finish("error");
    }
    lang = a.lang === "en" ? "en" : "ar";
    if (a.authorization && a.provider === provider && a.expires >= Date.now() && params.get("state") === a.state) {
      authorization = new URLSearchParams(a.authorization).toString();
    }
    const code = params.get("code");
    const issuer = params.get("iss");
    const issuerMismatch =
      issuer !== null && !(callbackIssuers[provider] ?? []).includes(issuer);
    const failureReason =
      !code
        ? "missing_authorization_code"
        : code.length > 2048
          ? "oversized_authorization_code"
          : a.expires < Date.now()
            ? "expired_attempt"
            : provider !== a.provider
              ? "provider_mismatch"
              : params.get("state") !== a.state
                ? "state_mismatch"
                : issuerMismatch
                  ? "issuer_mismatch"
                  : params.has("error")
                    ? "provider_error"
                    : null;
    if (failureReason) {
      const rawDetail =
        failureReason === "provider_error"
          ? params.get("error")
          : failureReason === "issuer_mismatch"
            ? issuer
            : null;
      const detail =
        rawDetail && /^[a-z0-9:._/-]{1,64}$/i.test(rawDetail) ? rawDetail : null;
      securityEvent("oauth_failed", {
        provider,
        stage,
        reason: failureReason,
        ...(detail ? { detail } : {}),
      });
      return finish("error");
    }
    stage = "identity";
    if (!code) return finish("error");
    const { subject, email, name } = await identity(a, code);
    const key = index(provider, subject);
    const mailbox = emailKey(email);
    stage = "account";
    const user = await registerAccount({
      op: "create",
      id: randomUUID(),
      provider,
      subject: key,
      emailKey: mailbox,
      username: null,
      profile: seal("profile", { email, name: name.slice(0, 80) }),
      password: null,
      verified: 1,
    });
    if (!user || !("id" in user)) {
      if (user?.reason !== "email_taken") {
        securityEvent("oauth_failed", {
          provider,
          stage,
          reason: user?.reason === "index_pending" ? "email_registry_pending" : "account_rejected",
        });
        return finish("error");
      }
      if (provider !== "vanitasx") return finish("duplicate");
      const id = linkedAccount(req, key, mailbox);
      if (id) return await issue(req, finish("normal"), id, undefined, undefined, () => finish("appeal"));
      if (authorization) return finish("duplicate");
      return offerLink(finish("link"), key, mailbox);
    }
    stage = "issue";
    const response = await issue(req, finish("normal"), user.id, undefined, provider === "google" ? googleOwnerProof(email) : undefined, () => finish("appeal"));
    return rememberLink(req, response, a.linkConsent, user.id, mailbox);
  } catch (err) {
    securityEvent("oauth_failed", { provider, stage, reason: failureDetail(err) });
    return finish("error");
  }
}
