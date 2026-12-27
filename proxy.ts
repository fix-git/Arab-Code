import {bioImageOrigins} from "./lib/bio-images";
import { NextRequest, NextResponse } from "next/server";
import { gatewayAddress } from "./lib/gateway";
import { runnerOrigin, runnerPath, siteHost } from "./lib/site";

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const url = req.nextUrl.clone();
  if (
    process.env.VERCEL_ENV === "production" &&
    url.hostname !== siteHost &&
    !gatewayAddress(req)
  ) {
    url.host = siteHost;
    url.port = "";
    url.protocol = "https:";
    // Permanent: consolidates aux hosts (www/preview domains) onto the
    // canonical host so search engines index a single URL per page.
    return NextResponse.redirect(url, 308);
  }
  const prefix = path.split("/")[1];
  const language = req.cookies.get("arab-lang")?.value === "en" ? "en" : "ar";
  if (prefix !== "ar" && prefix !== "en") {
    url.pathname =
      "/" +
      language +
      (path === "/" ? "" : path === "/login.html" ? "/login" : path);
    const res = NextResponse.redirect(url, 307);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  const protectedPage = !/^\/(ar|en)(?:\/privacy)?\/?$/.test(path);
  const headers = new Headers(req.headers);
  const nonce = btoa(crypto.randomUUID());
  headers.set("x-theme-nonce", nonce);
  const runner =
    !process.env.VERCEL && url.hostname === "localhost"
      ? "http://127.0.0.1:" + url.port
      : runnerOrigin;
  const turnstile = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
    ? " https://challenges.cloudflare.com"
    : "";
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "' 'strict-dynamic'" +
      turnstile +
      (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: " + bioImageOrigins.join(" "),
    "frame-src " + runner + runnerPath + " " + url.origin + "/project-thumbnail" + turnstile,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
  // The strict nonce CSP now covers public pages too (landing/privacy were
  // previously left with only the weaker next.config fallback).
  headers.set("Content-Security-Policy", policy);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", policy);
  if (protectedPage) res.headers.set("Cache-Control", "private, no-store");
  if (url.protocol === "https:" || process.env.VERCEL_ENV === "production")
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  if (!req.headers.has("next-router-prefetch") && !req.headers.has("rsc")) {
    res.cookies.set("arab-lang", prefix, {
      path: "/",
      sameSite: "lax",
      secure: req.nextUrl.protocol === "https:",
      maxAge: 31536000,
    });
  }
  return res;
}
export const config = {
  matcher: [
    "/",
    "/login",
    "/signup",
    "/login.html",
    "/account",
    "/activate",
    "/:area(home|explore|community|developers|admin|workspace|saved|marketplace|ai|notifications|appeals|settings|edit-profile|pricing|studio|create|u|work)/:path*",
    "/ar/:path*",
    "/en/:path*",
  ],
};
