import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";

const issuer = "https://vercel.com";
const authorizeEndpoint = "https://vercel.com/oauth/authorize";
const tokenEndpoint = "https://api.vercel.com/login/oauth/token";
const userInfoEndpoint = "https://api.vercel.com/login/oauth/userinfo";
const jwks = createRemoteJWKSet(new URL("https://vercel.com/.well-known/jwks"));

export type VercelIdentity = {
  subject: string;
  email: string;
  name: string;
};

export function vercelConfig() {
  return {
    id: process.env.NEXT_PUBLIC_VERCEL_APP_CLIENT_ID || process.env.VERCEL_APP_CLIENT_ID,
    secret: process.env.VERCEL_APP_CLIENT_SECRET,
    authorize: authorizeEndpoint,
    token: tokenEndpoint,
    scope: "openid email profile",
  };
}

type VercelTokenResponse = {
  access_token?: unknown;
  id_token?: unknown;
};

type VercelUserInfo = {
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  preferred_username?: unknown;
};

async function providerRequest<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Vercel rejected the authentication request");
  return response.json() as Promise<T>;
}

export async function vercelIdentity(input: {
  clientId: string;
  clientSecret: string;
  code: string;
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
}): Promise<VercelIdentity> {
  const token = await providerRequest<VercelTokenResponse>(tokenEndpoint, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: input.clientId,
      client_secret: input.clientSecret,
      code: input.code,
      redirect_uri: input.redirectUri,
      code_verifier: input.codeVerifier,
    }),
  });

  if (
    typeof token.id_token !== "string" ||
    token.id_token.length > 16384 ||
    typeof token.access_token !== "string" ||
    token.access_token.length < 1 ||
    token.access_token.length > 8192
  ) {
    throw new Error("Vercel returned an invalid token response");
  }

  const { payload } = await jwtVerify(token.id_token, jwks, {
    algorithms: ["RS256"],
    issuer,
    audience: input.clientId,
    requiredClaims: ["exp", "iat", "sub", "nonce"],
    maxTokenAge: "10m",
  });

  if (
    typeof payload.sub !== "string" ||
    !payload.sub ||
    payload.nonce !== input.nonce
  ) {
    throw new Error("Vercel identity token validation failed");
  }

  const profile = await providerRequest<VercelUserInfo>(userInfoEndpoint, {
    method: "GET",
    headers: {
      Authorization: "Bearer " + token.access_token,
      Accept: "application/json",
    },
  });

  const name = [profile.name, profile.preferred_username, payload.name, payload.preferred_username]
    .find((value): value is string => typeof value === "string" && value.trim().length > 0);
  const email = typeof profile.email === "string" ? profile.email : "";
  const tokenEmail = typeof payload.email === "string" ? payload.email : "";

  if (
    profile.sub !== payload.sub ||
    !email.includes("@") ||
    profile.email_verified !== true ||
    (tokenEmail && tokenEmail.toLowerCase() !== email.toLowerCase()) ||
    !name
  ) {
    throw new Error("Vercel did not return a matching verified identity");
  }

  return { subject: payload.sub, email, name: name.trim().slice(0, 80) };
}
