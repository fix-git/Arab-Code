import { appealHash, appealId, appealText, type AppealScope, type AppealDecision } from "../lib/appeals.ts";

export type AppealStatement = {
  bind(...args:(string|number|null)[]):AppealStatement;
  first(): Promise<Record<string, unknown> | null>;
  run(): Promise<unknown>;
};
type Sql = (q: string, ...args: (string | number | null)[]) => AppealStatement;
type UserProof = { hash: string; limited: boolean };
export type AppealCommand =
  | { op: "appealIssue"; uid: string; hash: string; expectedPassword?: string; previous?: string }
  | { op: "appealRevoke"; hash: string }
  | ({ op: "appealMine"; id?: string; message?: string } & UserProof)
  | { op: "appealStaff"; hash: string; ownerKey: string; scope: AppealScope; decision?: AppealDecision; id?: string; reply?: string };
type Rights = {
  actorSql: string;
  ownerSql: (u: string) => string;
  notBanned: (id: string) => string;
  log: (stmt:AppealStatement,ctx:string,keys:readonly [string,string],action:string,target:string)=>Promise<Record<string,unknown>|null>;
};

export async function runAppeals(sql: Sql, cmd: AppealCommand, rights: Rights) {
  if (!appealHash.test(cmd.hash)) return null;
  if (cmd.op === "appealIssue") {
    const row = await sql(
      `INSERT INTO appeal_sessions(token_hash,uid,expires_at)
       SELECT ?,u.id,unixepoch()+900 FROM users u WHERE u.id=? AND NOT ${rights.notBanned("u.id")}
       AND ((? IS NULL AND u.provider IN ('google','github') AND u.email_verified=1)
          OR (u.provider='email' AND u.password_hash=?))
       RETURNING 1 ok`,
      cmd.hash, cmd.uid, cmd.expectedPassword ?? null, cmd.expectedPassword ?? null,
    ).first();
    if (row) {
      await sql(`DELETE FROM appeal_sessions WHERE token_hash IN (
        SELECT token_hash FROM appeal_sessions WHERE expires_at<=unixepoch() LIMIT 100)`).run();
      if (cmd.previous && appealHash.test(cmd.previous)) {
        await sql("DELETE FROM appeal_sessions WHERE token_hash=? AND token_hash<>?", cmd.previous, cmd.hash).run();
      }
    }
    return row;
  }
  if (cmd.op === "appealRevoke") {
    return sql("DELETE FROM appeal_sessions WHERE token_hash=? RETURNING 1 ok", cmd.hash).first();
  }
  const eligible = `a.active=1 AND ((a.scope='account' AND NOT ${rights.notBanned("a.uid")}) OR
    (a.scope='work' AND EXISTS(SELECT 1 FROM work_reviews r WHERE r.item=a.target AND r.state=a.action)))`;
  const summary = `a.id,a.scope,a.title,a.action,a.created,a.filed,a.message,a.decision,a.reply,a.resolved,CASE WHEN ${eligible} THEN 1 ELSE 0 END eligible`;
  if (cmd.op === "appealStaff") {
    if (!appealHash.test(cmd.ownerKey) || (cmd.scope!=="account" && cmd.scope!=="work")) return null;
    const cte = `WITH config AS (SELECT ? owner_key,? hash), actor AS (${rights.actorSql})`;
    const access = `(actor.role='owner' OR (NOT ${rights.ownerSql("u")} AND NOT EXISTS(
      SELECT 1 FROM moderation_access m WHERE m.uid=u.id AND m.role='moderator')))`;
    if (cmd.id !== undefined) {
      const reply = appealText(cmd.reply, 720);
      if (!appealId.test(cmd.id) || !reply || (cmd.decision!=="upheld" && cmd.decision!=="reconsidered")) return null;
      return rights.log(sql(`${cte} UPDATE appeal_cases AS a SET decision=?,reply=?,resolved=?,resolver=(SELECT id FROM actor)
        WHERE a.id=? AND a.scope=? AND a.filed IS NOT NULL AND a.decision IS NULL
        AND EXISTS(SELECT 1 FROM actor JOIN users u ON u.id=a.uid WHERE ${access})
        RETURNING 1 ok`, cmd.ownerKey, cmd.hash, cmd.decision, reply, Date.now(), cmd.id, cmd.scope),cte,[cmd.ownerKey,cmd.hash],
        cmd.decision==="upheld"?"appeal:reject":"appeal:accept",cmd.id);
    }
    const allowed = await sql(`${cte} SELECT 1 ok FROM actor`, cmd.ownerKey, cmd.hash).first();
    if (!allowed) return null;
    const rows = await sql(`${cte} SELECT ${summary}, CASE WHEN a.scope='work' THEN a.target ELSE NULL END item,
      c.handle FROM actor CROSS JOIN appeal_cases a JOIN users u ON u.id=a.uid LEFT JOIN creators c ON c.uid=a.uid
      WHERE a.scope=? AND a.filed IS NOT NULL AND ${access} ORDER BY (a.decision IS NULL) DESC,a.filed DESC,a.id DESC LIMIT 60`,
      cmd.ownerKey,cmd.hash,cmd.scope).run() as {results:unknown[]};
    return { appeals: rows.results };
  }
  const cte = cmd.limited
    ? "WITH self AS (SELECT uid FROM appeal_sessions WHERE token_hash=? AND expires_at>unixepoch())"
    : `WITH self AS (SELECT user_id uid FROM sessions WHERE token_hash=? AND expires_at>unixepoch() AND ${rights.notBanned("user_id")})`;
  if (cmd.id !== undefined) {
    const message = appealText(cmd.message, 1200);
    if (!appealId.test(cmd.id) || !message) return null;
    return sql(`${cte} UPDATE appeal_cases AS a SET message=?,filed=?
      WHERE a.id=? AND a.uid=(SELECT uid FROM self) AND a.filed IS NULL AND ${eligible}
      AND (?=0 OR a.scope='account') RETURNING 1 ok`, cmd.hash, message, Date.now(),cmd.id,Number(cmd.limited)).first();
  }
  const allowed = await sql(`${cte} SELECT 1 ok FROM self`, cmd.hash).first();
  if (!allowed) return null;
  const rows = await sql(`${cte} SELECT ${summary} FROM self JOIN appeal_cases a ON a.uid=self.uid
    WHERE (?=0 OR a.scope='account') AND (a.filed IS NOT NULL OR ${eligible})
    ORDER BY (a.decision IS NULL) DESC,a.created DESC,a.id DESC LIMIT 40`,cmd.hash,Number(cmd.limited)).run() as {results:unknown[]};
  return { appeals: rows.results, limited: cmd.limited };
}
