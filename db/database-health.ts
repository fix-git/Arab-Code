import type { DatabaseHealth, DatabaseHealthCommand } from "../lib/database-health.ts";

const tables = [
  "users","sessions","creators","works","interactions","follows","profile_images",
  "member_settings","moderation_access","account_bans","private_warnings","work_reviews",
  "comment_reviews","safety_reports","admin_audit","featured_works","appeal_cases",
  "platform_health_hourly","profile_media_ops",
] as const;

const readiness = [
  {key:"member_settings",objects:["member_settings"],column:"following_visibility"},
  {key:"session_security",objects:["sessions","session_devices","sessions_by_user"]},
  {key:"moderation_access",objects:["moderation_access","moderation_google_proof","official_team_settings"]},
  {key:"moderation_review",objects:["account_bans","private_warnings","safety_config","work_reviews","comment_reviews",
    "safety_reports","safety_work_new","safety_comment_approve","safety_revoke_banned_insert","safety_work_notice_update"]},
  {key:"profile_media",objects:["profile_images","profile_removals","profile_media_ops","profile_media_commit"]},
  {key:"audit",objects:["admin_audit","admin_audit_target"]},
  {key:"featured",objects:["featured_works","featured_rank"]},
  {key:"appeals",objects:["appeal_cases","appeal_sessions","appeal_record_ban_insert","appeal_record_work_insert"]},
  {key:"health_history",objects:["platform_health_hourly"]},
] as const;

type Statement = {first():Promise<Record<string,unknown>|null>;run():Promise<unknown>};
type Sql = (statement:string,...bindings:string[])=>Statement;
function rows(data: unknown) { return (data as {results:{name:string}[]}).results; }
const objects = [...new Set([...tables,...readiness.flatMap(r=>r.objects)])];
const placeholders = objects.map(()=>"?").join(",");

export async function databaseHealth(sql:Sql, cmd:DatabaseHealthCommand, actorSql:string):Promise<DatabaseHealth|null> {
  if (!/^[a-zA-Z0-9_-]{43}$/.test(cmd.hash) || !/^[a-zA-Z0-9_-]{43}$/.test(cmd.ownerKey)) return null;
  const owner = await sql(`WITH config AS (SELECT ? owner_key, ? hash), actor AS (${actorSql})
    SELECT 1 AS ok FROM actor WHERE role='owner'`,cmd.ownerKey,cmd.hash).first();
  if (!owner) return null;

  // Only fixed schema probes. Never query table records or return schema SQL.
  const t0=performance.now();
  const schema=rows(await sql(`SELECT name FROM sqlite_schema
    WHERE type IN ('table','index','trigger') AND name IN (${placeholders})`,...objects).run());
  const present=new Set(schema.map(r=>r.name));
  const settings = present.has("member_settings")
    ? new Set(rows(await sql("PRAGMA table_info(member_settings)").run()).map(r=>r.name))
    : new Set<string>();
  return {
    available:true, checkedAt:Date.now(), responseMs:Math.max(0, Math.round(performance.now()-t0)),
    tables:tables.map(name=>({name,state:present.has(name)?"ready":"missing"})),
    migrations:readiness.map(r=>({key:r.key,state:r.objects.every(name=>present.has(name)) &&
      (!("column" in r)||settings.has(r.column)) ? "ready":"missing"})),
  };
}
