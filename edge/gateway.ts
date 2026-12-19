// Cloudflare Pages advanced mode. Only the public Arab code domain can proxy
// requests, and the upstream is fixed even for paths beginning with "//".
const domain = "arabcode.bmg-inc.web.id";
const upstream = "arab-code-beta.vercel.app";
export default {
  async fetch(req: Request, env: { ARAB_EDGE_KEY: string }) {
    const url = new URL(req.url);
    if (url.hostname !== domain || url.protocol !== "https:") {
      url.hostname = domain;
      url.protocol = "https:";
      url.port = "";
      return Response.redirect(url, 307);
    }
    if (!["GET", "HEAD", "POST"].includes(req.method))
      return new Response(null, { status: 405 });
    url.hostname = upstream;
    const headers = new Headers();
    for (const name of [
      "accept",
      "accept-language",
      "user-agent",
      "content-type",
      "origin",
      "range",
      "if-none-match",
      "if-modified-since",
      "if-range",
      "sec-fetch-site",
      "sec-fetch-mode",
      "sec-fetch-dest",
      "rsc",
      "next-router-state-tree",
      "next-router-prefetch",
      "next-url",
    ]) {
      const value = req.headers.get(name);
      if (value) headers.set(name, value);
    }
    const cookies = (req.headers.get("cookie") || "")
      .split(/; */)
      .filter((c) =>
        /^(?:__Host-arab-(?:session|oauth)|arab-lang|bmg-theme)=/.test(c),
      );
    if (cookies.length) headers.set("cookie", cookies.join("; "));
    const ip = req.headers.get("cf-connecting-ip");
    if (!ip || !env.ARAB_EDGE_KEY) return new Response(null, { status: 503 });
    const timestamp = String(Date.now());
    const bytes = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      bytes.encode(env.ARAB_EDGE_KEY),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const proof = await crypto.subtle.sign(
      "HMAC",
      key,
      bytes.encode([domain, req.method, timestamp, ip, url.pathname].join("\n")),
    );
    headers.set("x-arab-client", ip);
    headers.set("x-arab-time", timestamp);
    headers.set(
      "x-arab-proof",
      Array.from(new Uint8Array(proof), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join(""),
    );
    const response = await fetch(url, {
      method: req.method,
      headers,
      body: req.body,
      redirect: "manual",
      cache: "no-store",
    });
    const out = new Response(response.body, response);
    const location = out.headers.get("location");
    if (location) {
      const redirect = new URL(location, url);
      if (redirect.hostname === upstream) redirect.hostname = domain;
      out.headers.set("location", redirect.toString());
    }
    if (
      !url.pathname.startsWith("/_next/static/") &&
      !url.pathname.startsWith("/tour/") &&
      !url.pathname.startsWith("/services/")
    ) {
      out.headers.set("cache-control", "private, no-store");
    }
    return out;
  },
};
