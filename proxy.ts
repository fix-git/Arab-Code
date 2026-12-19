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
    return NextResponse.redirect(url, 307);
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
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "' 'strict-dynamic'" +
      (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: " + bioImageOrigins.join(" "),
    "frame-src " + runner + runnerPath + " " + url.origin + "/project-thumbnail",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
  if (protectedPage) headers.set("Content-Security-Policy", policy);
  const res = NextResponse.next({ request: { headers } });
  if (protectedPage) {
    res.headers.set("Content-Security-Policy", policy);
    res.headers.set("Cache-Control", "private, no-store");
  }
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
    "/login.html",
    "/account",
    "/activate",
    "/:area(home|explore|community|developers|admin|workspace|saved|marketplace|ai|notifications|appeals|settings|edit-profile|pricing|studio|create|u|work)/:path*",
    "/ar/:path*",
    "/en/:path*",
  ],
};
