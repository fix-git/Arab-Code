import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const ACCOUNT = process.env.CF_ACCOUNT_ID;
const DATABASE = process.env.CF_D1_ID;
const WORKER = "arab-code-store";
const EXPECTED_SHA = process.env.WORKER_SOURCE_SHA;
const OLD_VERSION = process.env.WORKER_PREVIOUS_VERSION;
const ARTIFACT_DIR = process.env.WORKER_ARTIFACT_DIR;
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;

function assert(ok, message) {
  if (!ok) throw new Error(message);
}
function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}
async function api(path, init = {}) {
  const response = await fetch("https://api.cloudflare.com/client/v4" + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + TOKEN,
      ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...init.headers,
    },
  });
  const body = await response.json().catch(() => null);
  assert(response.ok && body?.success === true,
    "Cloudflare API " + response.status + " failed: " +
    JSON.stringify(body?.errors ?? body ?? "non-JSON response").slice(0, 1200));
  return body.result;
}
const base = "/accounts/" + ACCOUNT;
const deploymentPath = base + "/workers/scripts/" + WORKER + "/deployments";
const versionPath = base + "/workers/workers/" + WORKER + "/versions";

function assertActive(deployments, expected) {
  const latest = deployments?.deployments?.[0];
  assert(latest?.versions?.length === 1 &&
    latest.versions[0].version_id === expected &&
    latest.versions[0].percentage === 100,
    "Production Worker changed or has split traffic; refusing release.");
}

async function main() {
  assert(TOKEN && ACCOUNT && DATABASE && EXPECTED_SHA && OLD_VERSION && ARTIFACT_DIR,
    "Required release configuration is missing.");
  const manifest = JSON.parse(await readFile(join(ARTIFACT_DIR, "manifest.json"), "utf8"));
  const workerBytes = await readFile(join(ARTIFACT_DIR, "worker.js"));
  assert(manifest.commit === EXPECTED_SHA, "Artifact commit does not match the approved source SHA.");
  assert(manifest.main_module === "worker.js" &&
    manifest.module_type === "application/javascript+module" &&
    digest(workerBytes) === manifest.module_sha256,
    "Worker module does not match its verified manifest.");
  assert(manifest.compatibility_date === "2026-06-01" &&
    Array.isArray(manifest.compatibility_flags) && manifest.compatibility_flags.length === 0,
    "Unexpected Worker runtime configuration.");

  // Read-only preflight: verify every additive prerequisite without reading account data.
  const migration = await api(base + "/d1/database/" + DATABASE + "/query", {
    method: "POST",
    body: JSON.stringify({ sql:
      "PRAGMA table_info(users); PRAGMA index_list(users); " +
      "PRAGMA table_info(oauth_codes); PRAGMA table_info(oauth_tokens);" }),
  });
  const [userColumns, userIndexes, codeColumns, tokenColumns] = migration;
  const has = (rows, name) => rows?.results?.some(row => row.name === name);
  assert(has(userColumns, "provider_hint") && has(userColumns, "account_email_key"),
    "D1 is missing the approved additive account columns.");
  assert(has(userIndexes, "users_oauth_email_key") &&
    has(userIndexes, "users_pending_oauth_email_key"),
    "D1 account-email indexes are missing.");
  for (const [label, rows] of [["oauth_codes", codeColumns], ["oauth_tokens", tokenColumns]]) {
    const scope = rows?.results?.find(row => row.name === "scope");
    const picture = rows?.results?.find(row => row.name === "share_picture");
    assert(scope?.dflt_value === "'profile'" && picture?.dflt_value === "0",
      "D1 " + label + " OAuth scope columns are missing or have unexpected defaults.");
  }

  const before = await api(deploymentPath + "?per_page=1");
  assertActive(before, OLD_VERSION);
  const old = await api(versionPath + "/" + OLD_VERSION + "?include=modules");
  assert(old?.id === OLD_VERSION && old.main_module === "worker.js" &&
    old.bindings?.some(b => b.name === "DB" && b.type === "d1" &&
      (b.database_id ?? b.id) === DATABASE) &&
    old.bindings?.some(b => b.name === "VERIFY_KEY"),
    "Recorded rollback version is incomplete or does not match production bindings.");

  const metadata = {
    main_module: manifest.main_module,
    compatibility_date: manifest.compatibility_date,
    compatibility_flags: manifest.compatibility_flags,
    annotations: { "workers/message": "Arab Code provider compatibility release " + EXPECTED_SHA.slice(0, 12) },
    bindings: [
      { type: "d1", name: "DB", id: DATABASE },
      { type: "inherit", name: "VERIFY_KEY", version_id: OLD_VERSION },
    ],
  };
  // Upload an immutable candidate through the JSON-based Workers Versions API.
  const versionPayload = {
    ...metadata,
    modules: [{
      name: manifest.main_module,
      content_type: manifest.module_type,
      content_base64: workerBytes.toString("base64"),
    }],
  };
  const candidate = await api(versionPath, {
    method: "POST",
    body: JSON.stringify(versionPayload),
  });
  const candidateId = candidate?.id;
  assert(typeof candidateId === "string" && candidateId !== OLD_VERSION,
    "Cloudflare did not return a new candidate version ID.");

  const readback = await api(versionPath + "/" + candidateId + "?include=modules");
  const workerModule = readback?.modules?.find(m => m.name === manifest.main_module);
  assert(readback.id === candidateId && readback.main_module === manifest.main_module &&
    readback.compatibility_date === manifest.compatibility_date &&
    JSON.stringify(readback.compatibility_flags ?? []) === JSON.stringify(manifest.compatibility_flags) &&
    workerModule?.content_type === manifest.module_type &&
    typeof workerModule.content_base64 === "string" &&
    digest(Buffer.from(workerModule.content_base64, "base64")) === manifest.module_sha256 &&
    readback.bindings?.length === 2 &&
    readback.bindings.some(b => b.name === "DB" && b.type === "d1" &&
      (b.database_id ?? b.id) === DATABASE) &&
    readback.bindings.some(b => b.name === "VERIFY_KEY"),
    "Uploaded candidate differs from the verified artifact or expected bindings.");

  // Refuse to promote if another deployment appeared while the candidate was uploaded.
  const immediatelyBeforePromotion = await api(deploymentPath + "?per_page=1");
  assertActive(immediatelyBeforePromotion, OLD_VERSION);

  let promoted = false;
  try {
    await api(deploymentPath, {
      method: "POST",
      body: JSON.stringify({
        strategy: "percentage",
        versions: [{ version_id: candidateId, percentage: 100 }],
        annotations: { "workers/message": "Arab Code verified provider compatibility release" },
      }),
    });
    promoted = true;
    const after = await api(deploymentPath + "?per_page=1");
    assertActive(after, candidateId);
    console.log(JSON.stringify({
      status: "deployed",
      source_sha: EXPECTED_SHA,
      previous_version: OLD_VERSION,
      active_version: candidateId,
      traffic_percent: 100,
      module_sha256: manifest.module_sha256,
      d1_binding_verified: true,
      verify_key_inherited: true,
    }));
  } catch (error) {
    if (promoted) {
      const current = await api(deploymentPath + "?per_page=1").catch(() => null);
      const latest = current?.deployments?.[0];
      if (latest?.versions?.some(v => v.version_id === candidateId)) {
        await api(deploymentPath, {
          method: "POST",
          body: JSON.stringify({
            strategy: "percentage",
            versions: [{ version_id: OLD_VERSION, percentage: 100 }],
            annotations: { "workers/message": "Automatic rollback after failed release verification" },
          }),
        });
        const restored = await api(deploymentPath + "?per_page=1");
        assertActive(restored, OLD_VERSION);
        console.error("Candidate verification failed; previous Worker version restored.");
      }
    }
    throw error;
  }
}
main().catch(error => {
  console.error(error instanceof Error ? error.message : "Worker release failed.");
  process.exitCode = 1;
});
