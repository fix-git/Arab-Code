import assert from "node:assert/strict";
import { deliverRecovery } from "../lib/auth/recovery-delivery.ts";

const original = globalThis.fetch;
const ids = new Set<string>();
try {
  for (const scenario of ["timeout", "unavailable", "forbidden", "malformed", "limited", "success"]) {
    const sent: string[] = [];
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "https://api.resend.com/emails");
      assert.equal(init?.body, "same message");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("authorization"), "Bearer fixture");
      const id = headers.get("idempotency-key");
      assert.ok(id);
      sent.push(id);
      if (scenario === "timeout" && sent.length === 1) throw new TypeError("connection lost");
      if (scenario === "unavailable" && sent.length === 1) return new Response(null,{status:503});
      if (scenario === "forbidden") return new Response(null,{status:403});
      if (scenario === "limited") return new Response(null,{status:429,headers:{"retry-after":"90"}});
      if (scenario === "malformed") return Response.json({});
      return Response.json({id:"accepted"});
    };
    const result = await deliverRecovery("same message", "fixture");
    assert.equal(result.accepted, ["timeout","unavailable","success"].includes(scenario));
    assert.equal(sent.length, ["timeout","unavailable","malformed"].includes(scenario) ? 2 : 1);
    assert.equal(new Set(sent).size, 1);
    ids.add(sent[0]);
  }
  assert.equal(ids.size, 6);
} finally {
  globalThis.fetch = original;
}
console.log("PASS recovery provider acceptance, timeout and transient retry, idempotency and rejection");
