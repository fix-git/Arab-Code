import { googleOwnerProof } from "./admin";
import "server-only";
import { randomUUID } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { digest, index, random, seal, open } from "./crypto";
import { origin, flags, throttle, issue, json, noStore } from "./session";
import { emailKey, registerAccount } from "./account-email";
import { oauthEnabled, validatedOAuthRequest } from "./oauth-provider";

type Provider = "github" | "google" | "vanitasx";
type Attempt = {
  provider: Provider;
  state: string;
  verifier: string;
  nonce: string;
  lang: "ar" | "en";
  expires: number;
  authorization?: Record<string,string>;
};
const attemptCookie = "__Host-arab-oauth";
const jwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
function config(provider: Provider) {
  return provider === "google"
    ? {
        id: process.env.GOOGLE_CLIENT_ID,
        secret: process.env.GOOGLE_CLIENT_SECRET,
        authorize: "https://accounts.google.com/o/oauth2/v2/auth",
        token: "https://oauth2.googleapis.com/token",
        scope: "openid email profile",
      }
    : provider === "vanitasx"
      ? {
          id: process.env.VANITASX_CLIENT_ID,
          secret: process.env.VANITASX_CLIENT_SECRET,
          authorize: "https://vanitasx.com/oauth/authorize",
          token: "https://vanitasx.com/api/v1/oauth/token",
          scope: "profile email",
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
) {
  const settings = config(provider);
  if (!settings.id || !settings.secret) return json({ error: "provider" }, 503);
  if (await throttle(req, "oauth", 25)) return json({ error: "limit" }, 429);
  const attempt: Attempt = {
    provider,
    lang,
    state: random(),
    verifier: random(),
    nonce: random(),
    expires: Date.now() + 600000,
  };
  // Keep only validated fields in the sealed attempt, never a caller-supplied return URL.
  if (authorization !== undefined) {
    if (!oauthEnabled() || typeof authorization !== "string") return json({error:"invalid"},400);
    const request = await validatedOAuthRequest(new URLSearchParams(authorization));
    if (!request) return json({error:"invalid"},400);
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
  if (provider === "google") params.set("nonce", attempt.nonce);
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
  const token = await request<{ access_token?: string; id_token?: string; data?: { access_token?: string } }>(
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
  const accessToken = token.access_token ?? token.data?.access_token;
  if (!accessToken) throw new Error("Missing provider token");
  if (provider === "vanitasx") {
    // VanitasX (OAuth 2.0 + PKCE): the token endpoint is standard
    // form-encoded authorization_code; identity comes from the OAuth
    // userinfo endpoint, falling back to the session-profile endpoint.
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
    let profile: Record<string, unknown>;
    try {
      profile = unwrap(await request<unknown>("https://vanitasx.com/api/v1/oauth/userinfo", { headers }));
    } catch {
      profile = unwrap(await request<unknown>("https://vanitasx.com/api/v1/auth/me", { headers }));
    }
    const subject = profile.id ?? profile.sub;
    const email = typeof profile.email === "string" ? profile.email : "";
    const emailVerified = profile.emailVerified ?? profile.email_verified ?? profile.verified;
    const name = [profile.name, profile.displayName, profile.display_name, profile.username]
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
  function finish(state: "normal" | "error" | "appeal" | "duplicate") {
    const path = state === "appeal" ? "/appeals"
      : authorization ? "/oauth/authorize?" + authorization + (state === "duplicate" ? "&error=existing" : state === "error" ? "&error=oauth" : "")
      : state === "normal" ? "/home" : "/login?error=" + (state === "duplicate" ? "existing" : "oauth");
    const destination = "/" + lang + path;
    const response = NextResponse.redirect(new URL(destination, origin), {
      status: 303,
      headers: noStore,
    });
    response.cookies.set(attemptCookie, "", { ...flags, maxAge: 0 });
    return response;
  }
  try {
    const a = open<Attempt>(
      "oauth",
      req.cookies.get(attemptCookie)?.value || "",
    );
    lang = a.lang === "en" ? "en" : "ar";
    if (a.authorization && a.provider === provider && a.expires >= Date.now() && params.get("state") === a.state) {
      authorization = new URLSearchParams(a.authorization).toString();
    }
    const code = params.get("code");
    if (
      !code ||
      code.length > 2048 ||
      a.expires < Date.now() ||
      provider !== a.provider ||
      params.get("state") !== a.state ||
      params.has("error")
    )
      return finish("error");
    const { subject, email, name } = await identity(a, code);
    const user = await registerAccount({
      op: "create",
      id: randomUUID(),
      provider,
      subject: index(provider, subject),
      emailKey: emailKey(email),
      username: null,
      profile: seal("profile", { email, name: name.slice(0, 80) }),
      password: null,
      verified: 1,
    });
    if (!user || !("id" in user)) return finish(user?.reason === "email_taken" ? "duplicate" : "error");
    return await issue(req, finish("normal"), user.id, undefined, provider === "google" ? googleOwnerProof(email) : undefined, () => finish("appeal"));
  } catch {
    return finish("error");
  }
}
