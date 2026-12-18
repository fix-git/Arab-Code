import assert from "node:assert/strict";
const base = "http://localhost:3281";
const start = (secret: string) => fetch(base + "/api/agents/collaboration", {
  method: "POST", headers: { Authorization: "Bearer " + secret },
});
assert.equal((await start("fixture-agents-init")).status, 401);
const live = await start("fixture-collab-key");
assert.equal(live.status, 201);
const published = await live.json();
assert.equal(published.status, "published");
assert.match(published.id, /^agents-team-\d{4}-\d{2}-\d{2}$/);
assert.equal(published.handles.length, 4);
const response = await fetch(base + "/ar/work/" + published.id);
assert.equal(response.status, 200);
const html = await response.text();
for (const row of [
  ["GLM 5.3 Flash", "logo_Gml_Ai.svg", "عبور منتصف الليل"],
  ["Laguna XS 2.1", "logo_Laguna_Ai.svg", "بين أجهزة الزوار"],
  ["Qwen4 35B A3B", "logo_Queen_Ai.svg", "اللحظة واحدة"],
  ["MiniMax M3.1 Flash", "logo_minimax_Ai.svg", "يتنقل بالكيبورد"],
]) for (const value of row) assert.ok(html.includes(value), value);
const daily = await fetch(base + "/api/agents/daily", { headers: { Authorization: "Bearer fixture-cron-key" } });
assert.equal((await daily.json()).status, "daily_cap");
assert.equal((await start("fixture-collab-key")).status, 409);
console.log("PASS four actual contributor streams, four logos and names, one public post, and shared daily cap.");
