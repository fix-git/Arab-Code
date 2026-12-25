// Builds and verifies offline. Does not read deployment credentials or make API requests.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { build, version as esbuildVersion } from "esbuild";

const sha = data => createHash("sha256").update(data).digest("hex");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const parse = async file => JSON.parse(await readFile(file, "utf8"));
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const commitId = /^[a-f\d]{40}$/;
const config = {
  main_module: "worker.js",
  compatibility_date: "2026-06-01",
  compatibility_flags: [],
};
const mime = "application/javascript+module";
function check(condition, message) {
  if (!condition) throw Error(message);
}
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);

async function artifact(commit) {
  check(commitId.test(commit) && git("rev-parse","HEAD") === commit, "Expected full commit does not equal checkout HEAD");
  check(git("status","--porcelain","--untracked-files=no") === "", "Tracked checkout is dirty");
  const tracked = new Set(git("ls-files").split("\n"));
  const result = await build({entryPoints:["db/worker.ts"], outfile:config.main_module,
    format:"esm", platform:"browser", target:"es2022", bundle:true, minify:true,
    charset:"utf8", legalComments:"none", sourcemap:false, metafile:true, write:false});
  check(Object.keys(result.metafile.inputs).every(p => tracked.has(p)), "Worker imports a non-versioned input");
  check(Object.values(result.metafile.outputs).every(o => o.imports.length === 0),
    "Unexpected extra runtime imports in Worker");
  check(result.outputFiles.length === 1 && basename(result.outputFiles[0].path) === config.main_module,
    "Expected one self-contained Worker module");
  const bytes = result.outputFiles[0].contents;
  const files = [...tracked].filter(file => /^db\/[^/]+\.sql$/.test(file)).sort();
  const sql = Object.fromEntries(await Promise.all(files.map(async file => [file, sha(await readFile(file))])));
  const manifest = { format:1, commit, esbuild:esbuildVersion, ...config,
    module_type:mime, module_sha256:sha(bytes), sql };
  return {manifest,bytes};
}

async function verify(commit,dir) {
  const {manifest,bytes} = await artifact(commit);
  const stored = await parse(join(dir,"manifest.json"));
  const upload = await readFile(join(dir,config.main_module));
  check(same(manifest,stored) && sha(upload) === sha(bytes), "Artifact differs from a fresh exact-commit build");
  return manifest;
}

export function activeVersion(response, expectedVersion) {
  check(uuid.test(expectedVersion), "Expected an independent full Worker version ID");
  const deployment = response?.success === true && response.result?.deployments?.[0];
  const versions = deployment?.versions;
  check(Array.isArray(versions) && versions.length === 1 && versions[0]?.percentage === 100 &&
    versions[0].version_id === expectedVersion, "Worker deployment drift: active version is missing, split, or unexpected");
}

export function compareVersion(manifest,response,expectedVersion,databaseId) {
  check(uuid.test(expectedVersion), "Expected an independent full Worker version ID");
  check(uuid.test(databaseId), "Expected the configured D1 database ID");
  const version = response?.success === true && response.result;
  // The deprecated /workers/scripts/.../versions response provides only
  // resources.script.etag, not the exact version's upload bytes. Never trust
  // that ETag or download an unversioned/latest script as a substitute.
  check(!(version?.resources && !version.modules),
    "Version response has legacy metadata only; use /workers/workers/{worker_id}/versions/{version_id}?include=modules");
  const flags = version?.compatibility_flags === undefined ? [] : version.compatibility_flags;
  check(version?.id === expectedVersion && version.main_module === manifest.main_module &&
    version.compatibility_date === manifest.compatibility_date &&
    same(flags,manifest.compatibility_flags), "Worker version or runtime settings differ");
  const modules = version.modules;
  const workerModule = modules?.[0];
  check(Array.isArray(modules) && modules.length === 1 && workerModule?.name === manifest.main_module &&
    workerModule.content_type === manifest.module_type && typeof workerModule.content_base64 === "string" &&
    sha(Buffer.from(workerModule.content_base64,"base64")) === manifest.module_sha256,
    "Worker deployed module differs from verified upload artifact");
  const bindings = version.bindings;
  check(Array.isArray(bindings) && bindings.length === 2 &&
    bindings.some(b => b.name === "DB" && b.type === "d1" &&
      (b.database_id ?? b.id) === databaseId && (b.id === undefined || b.id === databaseId)) &&
    bindings.some(b => b.name === "VERIFY_KEY" && ["secret_text","plain_text"].includes(b.type)),
    "Worker bindings are missing or different from the expected database and inherited key binding");
}

async function cli(args) {
  const [cmd,commit,dir,deployment,versionFile,version,database] = args;
  if (cmd === "expect-active" && args.length === 3) {
    activeVersion(await parse(commit),dir);
    console.log("Expected Worker version carries 100% of traffic.");
  } else if (cmd === "bundle" && args.length === 3) {
    const {manifest,bytes} = await artifact(commit);
    await mkdir(dir,{mode:0o700}); // do not overwrite an earlier candidate
    await writeFile(join(dir,config.main_module),bytes,{flag:"wx"});
    await writeFile(join(dir,"manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx"});
    console.log("Built exact commit "+commit+" ("+manifest.module_sha256+").");
  } else if (cmd === "verify" && args.length === 3) {
    const manifest = await verify(commit,dir);
    console.log("Verified "+manifest.commit+" ("+manifest.module_sha256+").");
  } else if (cmd === "compare" && args.length === 7) {
    const manifest = await verify(commit,dir);
    activeVersion(await parse(deployment),version);
    compareVersion(manifest,await parse(versionFile),version,database);
    console.log("Verified exact Worker bundle, active version and bindings. Check D1 migration evidence before frontend promotion.");
  } else throw Error("Usage: worker-release.mjs bundle|verify FULL_SHA ARTIFACT_DIR; expect-active DEPLOYMENTS_JSON VERSION_ID; compare FULL_SHA ARTIFACT_DIR DEPLOYMENTS_JSON VERSION_JSON VERSION_ID D1_ID");
}
if (import.meta.main) {
  try { await cli(process.argv.slice(2)); }
  catch (error) { console.error(error instanceof Error ? error.message : "Worker verification failed"); process.exitCode=1; }
}
