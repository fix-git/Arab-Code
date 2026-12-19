// Exercise the Pages gateway offline using an intercepted origin request.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import gateway from "../edge/gateway.ts";
import { createHmac } from "node:crypto";
const key = randomBytes(32).toString("hex");
const env = { ARAB_EDGE_KEY: key };
const origin = "https://arabcode.bmg-inc.web.id";
const ip = "192.0.2.8";
const native = globalThis.fetch;
try {
  globalThis.fetch = async (resource, init) => {
    const target = new URL(String(resource));
    assert.equal(target.origin, "https://arab-code-beta.vercel.app");
    assert.equal(target.pathname, "/login");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("x-arab-client"), ip);
    assert.equal(headers.get("cookie"), "arab-lang=en; bmg-theme=dark");
    const data = [
      new URL(origin).hostname,
      init?.method,
      headers.get("x-arab-time"),
      ip,
      "/login",
    ].join("\n");
    assert.equal(
      headers.get("x-arab-proof"),
      createHmac("sha256", key).update(data).digest("hex"),
    );
    assert.equal(init?.redirect, "manual");
    return Response.redirect(
      "https://arab-code-beta.vercel.app/en/login?error=oauth",
      307,
    );
  };
  const response = await gateway.fetch(
    new Request(origin + "/login", {
      headers: {
        "cf-connecting-ip": ip,
        "x-arab-client": "203.0.113.5",
        cookie: "arab-lang=en; parent=ignore; bmg-theme=dark",
      },
    }),
    env,
  );
  assert.equal(
    response.headers.get("location"),
    origin + "/en/login?error=oauth",
  );
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal((await gateway.fetch(new Request(origin), env)).status, 503);
  console.log(
    "PASS fixed origin, client signature, cookie filtering, safe redirects",
  );
} finally {
  globalThis.fetch = native;
}
