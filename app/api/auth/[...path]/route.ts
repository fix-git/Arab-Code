import { requestReset, finishReset } from "../../../../lib/auth/password-reset";
import { requestOtp, verifyOtp } from "../../../../lib/auth/otp";
import { requestSignupOtp, verifySignupOtp } from "../../../../lib/auth/signup-otp";
import { NextRequest, NextResponse } from "next/server";
import { begin, complete } from "../../../../lib/auth/oauth";
import { emailAuth } from "../../../../lib/auth/email";
import { confirmSignup, signupStatus } from "../../../../lib/auth/email-verification";
import { json, logout, origin } from "../../../../lib/auth/session";

export const runtime = "nodejs";
type Context = { params: Promise<{ path: string[] }> };
export async function GET(req: NextRequest, ctx: Context) {
  const { path } = await ctx.params;
  // Direct OAuth entry link: begins the flow and
  // redirects to the provider consent screen. Cross-site initiations are
  // rejected so a third-party page cannot start a login flow in a victim's
  // browser (login CSRF); the sealed state/PKCE cookie is still required
  // by the callback exactly as with the POST flow.
  if (
    path.length === 2 &&
    path[0] === "start" &&
    (path[1] === "google" || path[1] === "github" || path[1] === "vanitasx" || path[1] === "discord" || path[1] === "vercel")
  ) {
    const lang = req.cookies.get("arab-lang")?.value === "en" ? "en" : "ar";
    const loginError = () => NextResponse.redirect(new URL(`/${lang}/login?error=oauth`, req.nextUrl.origin), 303);
    const fetchSite = req.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site") return loginError();
    const begun = await begin(req, path[1], lang);
    if (begun.status !== 200) return loginError();
    const { url } = await begun.json() as { url: string };
    let target: URL;
    try {
      target = new URL(url);
    } catch {
      return loginError();
    }
    if (target.protocol !== "https:" ||
        !["accounts.google.com", "github.com", "vanitasx.com", "discord.com", "vercel.com"].includes(target.hostname)) {
      return loginError();
    }
    const response = NextResponse.redirect(target, 302);
    for (const cookie of begun.headers.getSetCookie()) response.headers.append("set-cookie", cookie);
    return response;
  }
  if (
    path.length === 2 &&
    path[0] === "callback" &&
    (path[1] === "google" || path[1] === "github" || path[1] === "vanitasx" || path[1] === "discord" || path[1] === "vercel")
  ) {
    return complete(req, path[1]);
  }
  return json({ error: "missing" }, 404);
}
export async function POST(req: NextRequest, ctx: Context) {
  const allowed = process.env.VERCEL ? origin : req.nextUrl.origin;
  if (
    req.headers.get("origin") !== allowed ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    (req.headers.has("sec-fetch-site") &&
      req.headers.get("sec-fetch-site") !== "same-origin")
  )
    return json({ error: "invalid" }, 403);
  if (!req.body || Number(req.headers.get("content-length")) > 4096)
    return json({ error: "invalid" }, 413);
  const { path } = await ctx.params;
  let data;
  try {
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return json({ error: "invalid" }, 413);
      }
      chunks.push(value);
    }
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return json({ error: "invalid" }, 400);
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    return json({ error: "invalid" }, 400);
  try {
    if (path.length === 1) {
      if (path[0] === "signup-otp-request") return await requestSignupOtp(req,data);
      if (path[0] === "signup-otp-verify") return await verifySignupOtp(req,data);
      if (path[0] === "otp-request") return await requestOtp(req,data);
      if (path[0] === "otp-login") return await verifyOtp(req,data);
      if (path[0] === "reset-request") return await requestReset(req,data);
      if (path[0] === "reset-password") return await finishReset(req,data);
      if (path[0] === "signup-status") return await signupStatus(req, data);
      if (path[0] === "activate") return await confirmSignup(req, data);
      if (path[0] === "logout") return await logout(req);
      if (path[0] === "login" || path[0] === "register")
        return await emailAuth(req, data, path[0] === "register");
    }
    if (
      path.length === 2 &&
      path[0] === "start" &&
      (path[1] === "google" || path[1] === "github" || path[1] === "vanitasx" || path[1] === "discord" || path[1] === "vercel")
    )
      return await begin(req, path[1], data.lang === "en" ? "en" : "ar", data.authorization);
    return json({ error: "missing" }, 404);
  } catch {
    return json({ error: "service" }, 503);
  }
}
