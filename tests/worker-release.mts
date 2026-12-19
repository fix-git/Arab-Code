import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { activeVersion, compareVersion } from "../scripts/worker-release.mjs";

const id = "12121212-3434-5656-7878-909090909090";
const database = "00000000-1111-2222-3333-444444444444";
const bytes = "export default {fetch(){return new Response('fixture')}}";
const manifest = { main_module:"worker.js", compatibility_date:"2026-06-01", compatibility_flags:[],
  module_type:"application/javascript+module", module_sha256:createHash("sha256").update(bytes).digest("hex") };
const version = { success:true, result: {
  id, main_module:manifest.main_module, compatibility_date:manifest.compatibility_date, compatibility_flags:[],
  modules:[{name:manifest.main_module,content_type:manifest.module_type,content_base64:Buffer.from(bytes).toString("base64")}],
  bindings:[{name:"DB",type:"d1",database_id:database},{name:"VERIFY_KEY",type:"secret_text"}],
} };
const live = {success:true,result:{deployments:[{versions:[{version_id:id,percentage:100}]}]}};
activeVersion(live,id);
compareVersion(manifest,version,id,database);
const noFlags = structuredClone(version);
Reflect.deleteProperty(noFlags.result,"compatibility_flags");
compareVersion(manifest,noFlags,id,database);
const legacy = {success:true,result:{id,number:1,resources:{
  bindings:version.result.bindings,
  script:{etag:manifest.module_sha256},
  script_runtime:{compatibility_date:manifest.compatibility_date},
}}};
assert.throws(()=>compareVersion(manifest,legacy,id,database), /legacy metadata only/);
assert.throws(()=>activeVersion({success:false,result:live.result},id), /drift/);
assert.throws(()=>activeVersion(live,database), /drift/);
assert.throws(()=>activeVersion(live,"latest"), /version ID/);
const split = structuredClone(live); split.result.deployments[0].versions.push({version_id:database,percentage:1});
assert.throws(()=>activeVersion(split,id), /drift/);
assert.throws(()=>compareVersion(manifest,version,id,id), /bindings/);
const conflicting = structuredClone(version);
Object.assign(conflicting.result.bindings[0],{id});
assert.throws(()=>compareVersion(manifest,conflicting,id,database), /bindings/);
const drift = structuredClone(version); drift.result.modules[0].content_base64=Buffer.from("changed").toString("base64");
assert.throws(()=>compareVersion(manifest,drift,id,database), /module/);
drift.result.compatibility_flags.push("nodejs_compat");
assert.throws(()=>compareVersion(manifest,drift,id,database), /settings/);
console.log("PASS Worker release comparison rejects version, rollout, bundle, binding, and compatibility drift");
