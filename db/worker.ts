import { accountEmailRegistry, createAccount, type EmailRegistryCommand } from "./account-email-unique.ts";
import {guardianRetry,readGuardianCoverage,type GuardianRetryCommand} from "./guardian-retry.ts";
import { publicExplorePage, type ExploreCommand } from "./explore.ts";
import {oauthStore,type OAuthProviderCommand} from "./oauth-provider.ts";
import { addGuardianReport, guardianId, mergedReports, reportColumns, type GuardianReportCommand } from "./guardian-reports.ts";
import {supportMail,type SupportCommand} from "./support-mail.ts";
import { analyticsDays, secondsPerDay, type PlatformAnalytics } from "../lib/platform-analytics.ts";
import { databaseHealth } from "./database-health.ts";
import type { DatabaseHealthCommand } from "../lib/database-health.ts";
import {runAppeals,type AppealCommand,type AppealStatement} from "./appeals.ts";
import {featured, type FeaturedStatement} from "./featured.ts";
import type {FeaturedCommand} from "../lib/featured-works.ts";
import { healthSignals, healthWindowHours, type HealthActivity, type HealthSignal } from "../lib/platform-health.ts";
import { moderationId, parseModeration, views, type ModerationView, type ModerationPatch } from "../lib/safety-moderation.ts";
import { photoId, photoIdPattern, photoPath } from "../lib/profile-photo-path.ts";
import { legacyPhotoPattern } from "../lib/profile-photo-path.ts";
import { defaultMemberSettings, parseMemberSettingsPatch, type MemberSettings, type CommentPolicy, type FollowingVisibility } from "../lib/member-settings.ts";
// The Worker accepts only short-lived signed commands, never arbitrary SQL.
type Statement = {
  bind(...args: (string | number | null)[]): Statement;
  first(): Promise<Record<string, unknown> | null>;
  run(): Promise<unknown>;
};
type Bindings = {
  DB: {
    prepare(sql: string): Statement;
    batch(sql: Statement[]): Promise<unknown>;
  };
  VERIFY_KEY: string;
};
type HubAction =
  | { type: "list"; item: string; person: string }
  | {
      type: "write";
      item: string;
      title: string;
      summary: string;
      tech: string;
      kind: string;
      price: number;
      source: string;
      live: number;
      revision: number;
    }
  | { type: "delete"; item: string }
  | {
      type: "profile";
      handle: string;
      bio: string;
      displayName?: string;
      links?: string;
    }
  | { type: "follow"; handle: string; on: boolean }
  | {
      type: "mark";
      item: string;
      kind: "like" | "save" | "comment";
      message: string;
      parent?: string;
      on: boolean;
      key: string;
    }
  | { type: "heart"; key: string; item: string; on: boolean }
  | {
      type: "removeComment";
      key: string;
      item?: string;
      expectedReplies?: number;
    }
  | { type: "read" };
type HubCommand = { op: "hub"; uid: string; alias: string; action: HubAction };
// Used in both the policy check and the insertion so a concurrent privacy
// change applies to new comments, including comments by service accounts.
const commentAllowedSql = `(w.uid IS NULL OR w.uid=? OR
  COALESCE((SELECT comment_policy FROM member_settings WHERE uid=w.uid),'everyone')='everyone' OR
  ((SELECT comment_policy FROM member_settings WHERE uid=w.uid)='followers'
    AND EXISTS(SELECT 1 FROM follows WHERE uid=? AND target=w.uid)))`;

// Native verified email uses its immutable lookup key. A Google identity must
// present the same indexed email on a new, validated OAuth assertion.
const ownerSql = (u: string, session?: string) => `(${u}.email_verified=1 AND (
  (${u}.provider='email' AND ${u}.subject_key=(SELECT owner_key FROM config))
  OR (${u}.provider='google' AND EXISTS(SELECT 1 FROM moderation_google_proof proof
    WHERE proof.uid=${u}.id AND proof.owner_key=(SELECT owner_key FROM config)
    ${session ? "AND proof.token_hash=" + session : ""}))
))`;
const notBanned = (id:string) => `NOT EXISTS(SELECT 1 FROM account_bans b WHERE b.uid=${id} AND (b.until_ms=0 OR b.until_ms>unixepoch()*1000))`;
const actorSql = `SELECT u.id,
  CASE WHEN ${ownerSql("u", "s.token_hash")} THEN 'owner' ELSE m.role END role
  FROM sessions s JOIN users u ON u.id=s.user_id CROSS JOIN config
  LEFT JOIN moderation_access m ON m.uid=u.id
  WHERE s.token_hash=config.hash AND s.expires_at>unixepoch() AND ${notBanned("u.id")}
    AND (${ownerSql("u", "s.token_hash")} OR (m.role='moderator' AND u.email_verified=1))`;
// changes() refers to the immediately preceding statement in this atomic batch.
async function audited(db: Bindings["DB"], write: Statement, cte: string,
 context: readonly [string,string], action: string, target = "", detail = "") {
 const audit = db.prepare(`${cte} INSERT INTO admin_audit(actor_uid,actor_handle,actor_role,action,target,detail,created)
  SELECT actor.id,COALESCE(c.handle,''),actor.role,?,?,?,?
  FROM actor LEFT JOIN creators c ON c.uid=actor.id WHERE changes()=1`)
  .bind(...context,action,target,detail,Date.now());
 const [result] = await db.batch([write,audit]) as [{results?: Record<string,unknown>[]}];
 return result?.results?.[0] ?? null;
}

const badgeSql = (uid: string) => `COALESCE((SELECT verification FROM moderation_access WHERE uid=${uid}),'none')`;

const teamBadgeSql = "COALESCE((SELECT verification FROM official_team_settings WHERE singleton=1),'none')";

async function hub(db: Bindings["DB"], { uid, alias, action: a }: HubCommand) {
  const sql = (q: string, ...args: (string | number | null)[]) =>
    db.prepare(q).bind(...args);
  const now = Date.now();
  const ok = { ok: true };
  const setup = sql(
    "INSERT OR IGNORE INTO creators(uid,handle) VALUES(?,?)",
    uid,
    alias,
  );
  if (a.type === "list") {
    const identity = `c.handle,c.bio,c.display_name AS displayName,${badgeSql("c.uid")} verification,
      (SELECT url FROM profile_images WHERE uid=c.uid AND slot='avatar') avatar,
      (SELECT url FROM profile_images WHERE uid=c.uid AND slot='cover') cover`;
    const counts = `(SELECT count(*) FROM follows WHERE target=c.uid) followers,
      ((SELECT count(*) FROM follows WHERE uid=c.uid)
       + EXISTS(SELECT 1 FROM team_followers WHERE uid=c.uid)) followingCount`;
    const { item, person } = a;
    const results = (await db.batch([
      uid && alias ? setup : db.prepare("SELECT 1"),
      sql(
        `SELECT ${identity},c.seen,c.profile_links links,${counts} FROM creators c WHERE c.uid=?`,
        uid,
      ),
      sql(
        `WITH pool AS (
       SELECT id FROM (SELECT id FROM works WHERE live=1 ORDER BY pinned DESC,updated DESC LIMIT 100)
       UNION SELECT f.item FROM work_first_publication f JOIN works fresh ON fresh.id=f.item WHERE f.stamp>(unixepoch()-7200)*1000 AND fresh.live=1
       UNION SELECT id FROM works WHERE live=1 AND pinned>0
       UNION SELECT id FROM works WHERE uid=?
       UNION SELECT target FROM interactions WHERE uid=? AND kind='save'
       UNION SELECT id FROM works WHERE id=? OR uid IS NULL OR uid=(SELECT uid FROM creators WHERE handle=?)
     )
     SELECT w.id,w.kind,w.title,w.summary,w.price,w.tech,w.live,w.updated,w.pinned,
       (SELECT stamp FROM work_first_publication WHERE item=w.id) publishedAt,unixepoch()*1000 feedTime,
       COALESCE(c.handle,'arabcode') handle, CASE WHEN w.uid IS NULL THEN ${teamBadgeSql} ELSE ${badgeSql("c.uid")} END verification, COALESCE(w.uid=?,0) mine,
       CASE WHEN w.uid IS NULL THEN 'Arab code' ELSE COALESCE(c.display_name,'') END displayName,
       (SELECT url FROM profile_images WHERE uid=c.uid AND slot='avatar') avatar,
       (SELECT count(*) FROM interactions WHERE target=w.id AND kind='like') likes,
       (SELECT count(*) FROM interactions WHERE target=w.id AND kind='save') saves,
       (SELECT count(*) FROM interactions WHERE target=w.id AND kind='comment') replies,
       EXISTS(SELECT 1 FROM interactions WHERE target=w.id AND uid=? AND kind='like') liked,
       EXISTS(SELECT 1 FROM interactions WHERE target=w.id AND uid=? AND kind='save') saved
     FROM pool JOIN works w ON pool.id=w.id LEFT JOIN creators c ON c.uid=w.uid
     WHERE (w.live=1 OR w.uid=?) AND NOT EXISTS(SELECT 1 FROM work_reviews r WHERE r.item=w.id AND r.state='deleted') ORDER BY w.pinned DESC,w.updated DESC, w.rowid`,
        uid,
        uid,
        item,
        person,
        uid,
        uid,
        uid,
        uid,
      ),
      sql(
        `SELECT ${identity},CASE WHEN c.handle=? THEN c.profile_links END links,${counts},
      EXISTS(SELECT 1 FROM follows WHERE uid=? AND target=c.uid) following
      FROM creators c
      ORDER BY c.uid=? DESC,c.handle=? DESC,following DESC,followers DESC,c.rowid DESC LIMIT 100`,
        person,
        uid,
        uid,
        person,
      ),
      sql(
        `WITH prefs AS (SELECT * FROM member_settings WHERE uid=?)
        SELECT id,handle,kind,message,stamp,target,title FROM (
          SELECT i.id,c.handle,i.kind,i.message,i.stamp,i.target,w.title,i.uid actor FROM interactions i
          JOIN creators c ON c.uid=i.uid JOIN works w ON w.id=i.target
          WHERE w.uid=? AND i.uid<>? AND w.live=1 AND i.kind IN ('like','comment')
          UNION ALL SELECT i.id,c.handle,'reply',i.message,i.stamp,i.target,w.title,i.uid
          FROM comment_links l JOIN interactions parent ON parent.id=l.parent
          JOIN interactions i ON i.id=l.child JOIN creators c ON c.uid=i.uid
          JOIN works w ON w.id=i.target WHERE parent.uid=? AND i.uid<>? AND w.live=1 AND w.uid IS NOT ?
          UNION ALL SELECT 'follow-'||f.stamp||c.handle,c.handle,'follow','',f.stamp,'','',f.uid
          FROM follows f JOIN creators c ON c.uid=f.uid WHERE f.target=?
        ) e
        WHERE (e.kind NOT IN ('comment','reply') OR COALESCE((SELECT notify_replies FROM prefs),1)=1)
          AND (e.kind<>'like' OR COALESCE((SELECT notify_likes FROM prefs),1)=1)
          AND (e.kind<>'follow' OR COALESCE((SELECT notify_follows FROM prefs),1)=1)
          AND (e.actor NOT IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax')
            OR COALESCE((SELECT mute_agents FROM prefs),0)=0)
        ORDER BY stamp DESC LIMIT 50`,
        uid, uid, uid, uid, uid, uid, uid,
      ),
      sql(
        `SELECT i.id,c.handle,${badgeSql("c.uid")} verification,i.kind,i.message,i.stamp,i.target,w.title FROM interactions i
      JOIN creators c ON c.uid=i.uid JOIN works w ON w.id=i.target
      WHERE w.id=? AND (w.live=1 OR w.uid=?) AND i.kind='comment' ORDER BY i.stamp DESC LIMIT 100`,
        item,
        uid,
      ),
      sql(
        "SELECT source FROM works WHERE id=? AND (uid=? OR (live=1 AND price=0)) AND NOT EXISTS(SELECT 1 FROM work_reviews r WHERE r.item=works.id AND r.state IN ('hidden','deleted'))",
        item,
        uid,
      ),
      sql(
        `SELECT count(*) followers, EXISTS(SELECT 1 FROM team_followers WHERE uid=?) following, ${teamBadgeSql} verification FROM team_followers`,
        uid,
      ),
    ])) as { results: Record<string, unknown>[] }[];
    const [, me, works, people, events, comments, doc, team] = results.map(
      (s) => s.results,
    );
    for (const row of [...me, ...people]) {
      if (typeof row.links === "string") row.links = JSON.parse(row.links);
      else delete row.links;
    }
    return {
      team: {
        handle: "arabcode",
        displayName: "Arab code",
        verification: "none",
        bio: "",
        followingCount: 0,
        ...team[0],
      },
      me: uid ? me[0] : { handle: "", bio: "", seen: 0, followers: 0, followingCount: 0 },
      works,
      people,
      events,
      comments,
      source: doc[0]?.source,
    };
  }
  if (!uid) throw new Error("Session required");
  if (!(await sql(`SELECT 1 AS ok WHERE ${notBanned("?")}`,uid).first())) return { banned: true };
  if (a.type !== "mark" || alias) await setup.run();
  switch (a.type) {
    case "profile":
      return sql(
        "UPDATE OR IGNORE creators SET handle=?,bio=?,display_name=COALESCE(?,display_name),profile_links=COALESCE(?,profile_links) WHERE uid=? RETURNING handle",
        a.handle,
        a.bio,
        a.displayName ?? null,
        a.links ?? null,
        uid,
      ).first();
    case "read":
      await sql("UPDATE creators SET seen=? WHERE uid=?", now, uid).run();
      return ok;
    case "write": {
      const fields = [
        a.title,
        a.summary,
        a.kind,
        a.tech,
        a.price,
        a.source,
        a.live,
        now,
      ];
      const saved = !a.revision
        ? await sql(`INSERT OR IGNORE INTO works(title,summary,kind,tech,price,source,live,updated,id,uid)
          SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM works WHERE uid=?)<100 AND ${notBanned("?")} RETURNING id,updated`,
          ...fields,a.item,uid,uid,uid).first()
        : await sql(`UPDATE works SET title=?,summary=?,kind=?,tech=?,price=?,source=?,live=?,updated=?,pinned=0
          WHERE id=? AND uid=? AND updated=? AND ${notBanned("works.uid")}
            AND NOT EXISTS(SELECT 1 FROM work_reviews WHERE item=works.id AND (state IN ('hidden','deleted') OR (state='pending' AND ?=0)))
          RETURNING id,updated`, ...fields,a.item,uid,a.revision,a.live).first();
      if (!saved) return null;
      const review=await sql("SELECT state FROM work_reviews WHERE item=?",a.item).first();
      return review?.state==="pending" ? {...saved,pending:true} : saved;
    }
    case "delete":
      return sql(
        "DELETE FROM works WHERE id=? AND uid=? AND NOT EXISTS(SELECT 1 FROM work_reviews WHERE item=works.id AND state IN ('hidden','deleted')) RETURNING id",
        a.item,
        uid,
      ).first();
    case "follow":
      // Team works have a NULL owner. No fake login or sentinel user is needed.
      if (a.handle === "arabcode") {
        if (a.on)
          await sql(
            "INSERT OR IGNORE INTO team_followers(uid,stamp) VALUES(?,?)",
            uid,
            now,
          ).run();
        else await sql("DELETE FROM team_followers WHERE uid=?", uid).run();
        return ok;
      }
      if (a.on)
        await sql(
          "INSERT OR IGNORE INTO follows SELECT ?,uid,? FROM creators WHERE handle=? AND uid<>?",
          uid,
          now,
          a.handle,
          uid,
        ).run();
      else
        await sql(
          "DELETE FROM follows WHERE uid=? AND target=(SELECT uid FROM creators WHERE handle=?)",
          uid,
          a.handle,
        ).run();
      return ok;
    case "heart":
      if (!a.on) {
        await sql(
          "DELETE FROM comment_hearts WHERE comment=? AND uid=?",
          a.key,
          uid,
        ).run();
        return ok;
      }
      return sql(
        `INSERT INTO comment_hearts(comment,uid)
        SELECT i.id,? FROM interactions i JOIN works w ON w.id=i.target
        WHERE i.id=? AND i.kind='comment' AND w.id=? AND w.live=1
        ON CONFLICT(comment,uid) DO UPDATE SET uid=excluded.uid RETURNING comment`,
        uid,
        a.key,
        a.item,
      ).first();
    case "mark": {
      const comment = a.kind === "comment" && a.on;
      if (comment) {
        const eligible = await sql(
          `SELECT ${commentAllowedSql} allowed FROM works w WHERE w.id=? AND w.live=1`,
          uid, uid, a.item,
        ).first();
        if (eligible && !eligible.allowed) return { commentRestricted: true };
      }
      if (comment) {
        const result = await sql(`INSERT INTO comment_reviews(id,uid,item,parent,message,created,state)
          SELECT ?,?,w.id,?,?,?,CASE WHEN (SELECT premoderation FROM safety_config WHERE singleton=1)=1 THEN 'pending' ELSE 'approved' END
          FROM works w WHERE w.id=? AND w.live=1 AND ${commentAllowedSql} AND ${notBanned("?")}
          AND (?='' OR EXISTS(SELECT 1 FROM interactions i WHERE i.id=? AND i.target=w.id AND i.kind='comment'))
          RETURNING id,created stamp,CASE WHEN state='pending' THEN true END pending`,
          a.key,uid,a.parent||"",a.message,now,a.item,uid,uid,uid,a.parent||"",a.parent||"").first();
        if (!result) return null;
        return result.pending ? {id:result.id,stamp:result.stamp,pending:true} : {id:result.id,stamp:result.stamp};
      }
      if (a.on) {
        const created = await sql(
          `INSERT OR IGNORE INTO interactions SELECT ?,?,w.id,?,?,? FROM works w
          WHERE w.id=? AND w.live=1 ${comment ? "AND " + commentAllowedSql : ""} RETURNING id,stamp`,
          a.key,
          uid,
          a.kind,
          a.message,
          now,
          a.item,
          ...(comment ? [uid, uid] : []),
        ).first();
        if (created) return created;
        return sql(
          "SELECT i.id,i.stamp FROM interactions i JOIN works w ON w.id=i.target WHERE i.id=? AND i.uid=? AND i.target=? AND w.live=1",
          a.key,
          uid,
          a.item,
        ).first();
      }
      await sql(
        "DELETE FROM interactions WHERE uid=? AND target=? AND kind=?",
        uid,
        a.item,
        a.kind,
      ).run();
      return ok;
    }
    case "removeComment": {
      if (a.expectedReplies !== undefined) {
        // Authorize only the root. Resolve all levels within the same live work,
        // and check the confirmed count in the same statement as the deletion.
        const removed = await sql(
          `WITH RECURSIVE thread(id) AS (
            SELECT i.id FROM interactions i JOIN works w ON w.id=i.target
            WHERE i.id=? AND i.kind='comment' AND w.id=? AND w.live=1
              AND (i.uid=? OR w.uid=?)
              AND NOT EXISTS (SELECT 1 FROM comment_links WHERE child=i.id)
            UNION ALL
            SELECT c.id FROM thread t JOIN comment_links l ON l.parent=t.id
            JOIN interactions c ON c.id=l.child
            WHERE c.target=? AND c.kind='comment'
          )
          DELETE FROM interactions WHERE id IN (SELECT id FROM thread)
            AND (SELECT count(*) FROM thread)=?
          RETURNING id`,
          a.key,
          a.item ?? "",
          uid,
          uid,
          a.item ?? "",
          a.expectedReplies + 1,
        ).first();
        return removed ? { id: a.key } : null;
      }
      // A reply is deleted individually. Older clients must never discard
      // or detach a whole top-level conversation without confirmation.
      return sql(
        `DELETE FROM interactions WHERE id=? AND kind='comment'
          AND (uid=? OR target IN (SELECT id FROM works WHERE uid=?))
          AND (EXISTS (SELECT 1 FROM comment_links WHERE child=?)
            OR NOT EXISTS (SELECT 1 FROM comment_links WHERE parent=?))
          RETURNING id`,
        a.key,
        uid,
        uid,
        a.key,
        a.key,
      ).first();
    }
  }
}

export type Command =
  | { op: "agentCommentClaim"; reply: string }
  | { op: "agentCommentAnswer"; reply: string; key: string; message: string }
  | GuardianRetryCommand
  | ExploreCommand
  | OAuthProviderCommand
  | GuardianReportCommand
  | {op:"resetPrepare";subject:string;proof:string}
  | {op:"resetConsume";subject:string;proof:string;password:string}
  | {op:"otpPrepare";subject:string;proof:string}
  | {op:"otpConsume";subject:string;proof:string}
  | {op:"signupOtpPrepare";subject:string;proof:string}
  | {op:"signupOtpConsume";subject:string;proof:string}
  | SupportCommand
  | DatabaseHealthCommand
  | AppealCommand
  | FeaturedCommand
  | { op: "adminPin"; hash: string; ownerKey: string; item: string; on: boolean }
  | { op: "platformHealthRead"; hash: string; ownerKey: string }
  | { op: "platformHealthRecord"; signal: HealthSignal; succeeded: boolean }
  | {op:"adminMailRecipients"; hash:string; ownerKey:string; scope:"all"|"selected"; handles:string[]}
  | { op: "accountDeletionPlan"; hash: string; ownerKey: string; handle: string }
  | { op: "accountDelete"; hash: string; ownerKey: string; handle: string; uid: string }
  | { op: "adminAccess" | "adminSearch" | "adminUpdate"; hash: string; ownerKey: string; term?: string; center?:string; group?:string; state?:string; reverse?:boolean; skip?:number;
      handle?: string; patch?: {role: "moderator"|"member"} | {verification: "none"|"standard"|"pro"} }
  | { op: "followList"; hash: string; handle: string; kind: "followers" | "following"; term: string; after: string; limit: number }
  | {op:"moderationRead";hash:string;ownerKey:string;view:ModerationView;term:string}
  | {op:"moderationWrite";hash:string;ownerKey:string;patch:ModerationPatch}
  | {op:"moderationNotices";hash:string}
  | {op:"safetyReport";source:"agent";item:string;comment?:string;reason:string}
  | { op: "memberSettings"; hash: string; patch?: Partial<MemberSettings> }
  | {
      op: "media";
      uid: string;
      slot: "avatar" | "cover";
      url: string;
      box: string;
      previous: string;
    }
  | { op: "legacyPhotoExists"; url: string }
  | { op: "storedPhotoExists"; id: string }
  | { op: "photoBegin"; hash: string; slot: string; previous: string; next: string; token: string }
  | { op: "photoStage" | "photoCommit" | "photoAbort"; uid: string; slot: string; token: string }
  | { op: "orphan"; box: string; url: string }
  | { op: "cleanup"; box?: string }
  | {
      op: "comments";
      tree?: boolean;
      focus?: string;
      item: string;
      parent: string;
      after: string;
      hash: string;
    }
  | { op: "directory"; term: string; after?: string }
  | { op: "view"; hash: string; item: string; person: string }
  | {
      op: "limitedMark";
      bucket: string;
      uid: string;
      action: Extract<HubAction, { type: "mark" }>;
    }
  | HubCommand
  | { op: "limit"; bucket: string; seconds: number }
  | EmailRegistryCommand
  | { op: "sitemapIndex" }
  | { op: "lookup"; key: string }
  | { op: "verifyEmail"; id: string; password: string }
  | {
      op: "create";
      id: string;
      provider: "google" | "github" | "vanitasx" | "discord" | "vercel" | "email";
      subject: string;
      username: string | null;
      profile: string;
      password: string | null;
      verified: number;
      emailKey?: string;
    }
  | { op: "issue"; id: string; hash: string; previous: string; device?: string; expectedPassword?: string; googleOwnerKey?: string }
  | { op: "deviceSessions" | "passwordRecord"; hash: string }
  | { op: "revokeDevice"; hash: string; target?: string }
  | { op: "changePassword"; hash: string; previousPassword: string; password: string; replacement: string; device: string }
  | { op: "session" | "revoke"; hash: string }
;

const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const textEncoder = new TextEncoder();
// Re-importing the ECDSA verify key on every request is wasted work in a warm
// isolate; cache the import, keyed by the raw binding value so rotation applies.
let cachedVerifyRaw: string | undefined;
let cachedVerifyKey: Promise<CryptoKey> | undefined;
function importVerifyKey(raw: string) {
  if (raw !== cachedVerifyRaw) {
    cachedVerifyRaw = raw;
    cachedVerifyKey = crypto.subtle.importKey(
      "spki",
      decode(raw) as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
  }
  return cachedVerifyKey!;
}
const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function run(db: Bindings["DB"], cmd: Command): Promise<unknown> {
  const sql = (q: string, ...args: (string | number | null)[]) =>
    db.prepare(q).bind(...args);
  switch (cmd.op) {
    case "oauthApps": case "oauthCreate": case "oauthCreateV2": case "oauthDelete": case "oauthRevokeGrant":
    case "oauthClient": case "oauthSaveCode": case "oauthCode": case "oauthConsumeCode":
    case "oauthUpdateApp": case "oauthPresentation":
    case "oauthOwnsApp": case "oauthSetLogo": case "oauthLogoColor": case "oauthLogoExists":
    case "oauthSaveToken": case "oauthIdentity":
      return oauthStore(sql, statements => db.batch(statements), cmd);
    case "supportIngest":
    case "supportInbox":
      return supportMail(sql,cmd,actorSql);
    case "databaseHealth":
      return databaseHealth(sql,cmd,actorSql);
    case "appealIssue":
    case "appealRevoke":
    case "appealMine":
    case "appealStaff":
      return runAppeals(sql,cmd,{actorSql,ownerSql,notBanned,
        log:(stmt:AppealStatement,ctx,keys,action,target)=>audited(db,stmt,ctx,keys,action,target)});
    case "publicExplorePage":
      return publicExplorePage(sql, cmd, badgeSql("c.uid"), teamBadgeSql);
    case "featuredFeed":
    case "featuredAdmin":
    case "featuredWrite":
      return featured(sql,cmd,actorSql,notBanned,
        (stmt:FeaturedStatement,ctx,keys,action,target,detail)=>audited(db,stmt,ctx,keys,action,target,detail));
    case "platformHealthRecord": {
      if (!healthSignals.includes(cmd.signal) || typeof cmd.succeeded !== "boolean") return null;
      const now = Date.now();
      const hour = Math.floor(now / 3_600_000);
      const failure = cmd.succeeded ? 0 : 1;
      return sql(`INSERT INTO platform_health_hourly(signal,slot,hour,attempts,failures,last_at,last_failure_at)
        VALUES(?,?,?,1,?,?,?)
        ON CONFLICT(signal,slot) DO UPDATE SET
          hour=excluded.hour,
          attempts=CASE WHEN platform_health_hourly.hour=excluded.hour THEN MIN(1000000,platform_health_hourly.attempts+1) ELSE 1 END,
          failures=CASE WHEN platform_health_hourly.hour=excluded.hour THEN MIN(1000000,platform_health_hourly.failures+excluded.failures) ELSE excluded.failures END,
          last_at=CASE WHEN platform_health_hourly.hour=excluded.hour THEN MAX(platform_health_hourly.last_at,excluded.last_at) ELSE excluded.last_at END,
          last_failure_at=CASE
            WHEN platform_health_hourly.hour<>excluded.hour THEN excluded.last_failure_at
            WHEN excluded.last_failure_at IS NULL THEN platform_health_hourly.last_failure_at
            ELSE MAX(COALESCE(platform_health_hourly.last_failure_at,0),excluded.last_failure_at) END
        WHERE platform_health_hourly.hour<=excluded.hour
        RETURNING 1 ok`, cmd.signal, hour % healthWindowHours, hour, failure, now, failure ? now : null).first();
    }
    case "platformHealthRead": {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(cmd.ownerKey) || !/^[a-zA-Z0-9_-]{43}$/.test(cmd.hash)) return null;
      const owner = `WITH config AS (SELECT ? owner_key, ? hash), actor AS (${actorSql})`;
      const context = [cmd.ownerKey, cmd.hash] as const;
      if (!await sql(`${owner} SELECT 1 ok FROM actor`, ...context).first()) return null;
      const observedAt = Date.now();
      const hour = Math.floor(observedAt / 3_600_000);
      const [counts, latestAgentWork, guardian] = await Promise.all([
        sql(`${owner} SELECT h.signal, SUM(h.attempts) attempts, SUM(h.failures) failures,
          MAX(h.last_at) lastAt, MAX(h.last_failure_at) lastFailureAt
          FROM actor CROSS JOIN platform_health_hourly h
          WHERE h.hour BETWEEN ? AND ? GROUP BY h.signal`,
          ...context, hour - healthWindowHours + 1, hour).run() as Promise<{results: (HealthActivity & {signal: HealthSignal})[]}>,
        sql(`${owner} SELECT w.id,w.updated FROM actor CROSS JOIN works w
          WHERE w.live=1
          AND w.uid IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax')
          AND w.id GLOB 'agents-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
          ORDER BY w.id DESC LIMIT 1`, ...context).first(),
        readGuardianCoverage(sql,owner,context,hour),
      ]);
      const empty: HealthActivity = { attempts: 0, failures: 0, lastAt: null, lastFailureAt: null };
      const recent: Record<HealthSignal, HealthActivity> = { activation_email: empty, profile_media: empty };
      for (const { signal, ...activity } of counts.results) if (healthSignals.includes(signal)) recent[signal] = activity;
      return { observedAt, windowHours: healthWindowHours, recent, latestAgentWork, guardian };
    }
    case "adminMailRecipients": {
      const {hash,ownerKey,scope,handles}=cmd;
      if (!/^[a-zA-Z0-9_-]{43}$/.test(ownerKey) || !/^[a-zA-Z0-9_-]{43}$/.test(hash) ||
          (scope!=="all" && scope!=="selected") || !Array.isArray(handles) || handles.length>100 ||
          handles.some(h=>typeof h!=="string" || !/^[a-z][a-z0-9_-]{2,23}$/.test(h))) return null;
      const cte = `WITH config AS (SELECT ? owner_key, ? hash), actor AS (${actorSql})`;
      const checked=await sql(`${cte} SELECT role FROM actor`,ownerKey,hash).first();
      if (!checked) return null;
      const {results}=await sql(`${cte}
        SELECT u.id,COALESCE(u.provider_hint,u.provider) AS provider,u.profile_box,u.email_verified,c.handle
        FROM actor CROSS JOIN users u LEFT JOIN creators c ON u.id=c.uid
        WHERE u.email_verified=1 AND u.id NOT LIKE 'agent:%'
          AND (?='all' OR c.handle IN (SELECT value FROM json_each(?)))
        ORDER BY u.id LIMIT 201`,ownerKey,hash,scope,JSON.stringify(handles)).run() as {results:unknown[]};
      return {rows:results};
    }
    case "accountDeletionPlan":
    case "accountDelete": {
      const {ownerKey,hash,handle}=cmd;
      if (!/^[A-Za-z0-9_-]{43}$/.test(ownerKey) || !/^[A-Za-z0-9_-]{43}$/.test(hash) ||
          !/^[a-z][a-z0-9_-]{2,23}$/.test(handle) || handle==="arabcode") return null;
      // Allow actor parity without letting a moderator destroy the Owner,
      // a system identity, or their own account. The native owner key remains
      // protected even if its email verification were reset.
      const cte=`WITH config AS (SELECT ? owner_key, ? hash), actor AS (${actorSql})`;
      const eligible=`SELECT u.id FROM actor CROSS JOIN creators c JOIN users u ON u.id=c.uid
        WHERE c.handle=? AND u.id<>actor.id AND u.id NOT LIKE 'agent:%'
          AND NOT ${ownerSql("u")}
          AND NOT (u.provider='email' AND u.subject_key=(SELECT owner_key FROM config))`;
      if (cmd.op==="accountDeletionPlan")
        return sql(`${cte}, target AS (${eligible})
          SELECT target.id uid,(SELECT count(*) FROM works WHERE uid=target.id) count FROM target`,
          ownerKey,hash,handle).first();
      if (typeof cmd.uid!=="string" || !cmd.uid || cmd.uid.length>160) return {error:"forbidden"};
      const target=`${cte}, candidate AS (${eligible} AND u.id=?), target AS (
        SELECT id FROM candidate WHERE NOT EXISTS(
          SELECT 1 FROM profile_media_ops m WHERE m.uid=candidate.id AND m.expires>unixepoch()))`;
      const params=[ownerKey,hash,handle,cmd.uid] as const;
      // D1 batches execute sequentially as one transaction. Capture managed
      // photos and expired staged uploads before their rows cascade away.
      // Legacy removal capabilities are queued by profile_after_delete.
      const result=await db.batch([
        sql(`${target} INSERT OR IGNORE INTO profile_removals(box,due)
          SELECT 'supabase:'||substr(p.url,${photoPath("").length+1}),0 FROM target JOIN profile_images p ON p.uid=target.id
          WHERE p.url GLOB '/api/profile/photo/*'`,...params),
        sql(`${target} INSERT OR IGNORE INTO profile_removals(box,due)
          SELECT 'supabase:'||substr(m.next,${photoPath("").length+1}),0 FROM target JOIN profile_media_ops m ON m.uid=target.id
          WHERE m.next GLOB '/api/profile/photo/*'`,...params),
        sql(`${target} DELETE FROM users WHERE id IN (SELECT id FROM target) RETURNING 1 ok`,...params),
        sql(`${cte} INSERT INTO admin_audit(actor_uid,actor_handle,actor_role,action,target,detail,created)
          SELECT actor.id,COALESCE(c.handle,''),actor.role,'account:delete',?,'',?
          FROM actor LEFT JOIN creators c ON c.uid=actor.id WHERE changes()=1`,ownerKey,hash,handle,Date.now()),
      ]) as {results?: Record<string,unknown>[]}[];
      if (result[2]?.results?.length===1) return {ok:true};
      const busy=await sql(`${cte}, candidate AS (${eligible} AND u.id=?)
        SELECT 1 ok FROM candidate JOIN profile_media_ops m ON m.uid=candidate.id AND m.expires>unixepoch()`,...params).first();
      return {error:busy?"busy":"forbidden"};
    }
    case "adminPin": {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(cmd.ownerKey) || !/^[a-zA-Z0-9_-]{43}$/.test(cmd.hash) ||
          typeof cmd.item !== "string" || !/^[a-zA-Z0-9_-]{1,48}$/.test(cmd.item) || typeof cmd.on !== "boolean") return null;
      const cte = `WITH config AS (SELECT ? owner_key, ? hash), actor AS (${actorSql})`;
      return sql(`${cte} UPDATE works SET pinned=?
        WHERE id=? AND live=1 AND EXISTS(SELECT 1 FROM actor)
          AND NOT EXISTS(SELECT 1 FROM work_reviews WHERE item=works.id AND state IN ('hidden','deleted'))
        RETURNING id,pinned`, cmd.ownerKey, cmd.hash, cmd.on ? Date.now() : 0, cmd.item).first();
    }
    case "adminAccess":
    case "adminSearch":
    case "adminUpdate": {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(cmd.ownerKey) || !/^[a-zA-Z0-9_-]{43}$/.test(cmd.hash))
        return cmd.op === "adminUpdate" ? { error: "forbidden" } : null;
      const cte = `WITH config AS (SELECT ? owner_key, ? hash), actor AS (${actorSql})`;
      if (cmd.op === "adminAccess")
        return sql(`${cte} SELECT role FROM actor`, cmd.ownerKey, cmd.hash).first();
      if (cmd.op === "adminSearch") {
        const term = cmd.term ?? "";
        if (typeof term !== "string" || term.length > 80 || /\p{Cc}/u.test(term)) return null;
        if(cmd.center==="overview"){
          const {results}=await sql(`${cte}, events AS (
            SELECT stamp FROM interactions WHERE stamp>=unixepoch('now','start of day','-29 days')*1000
            UNION ALL SELECT stamp FROM post_reposts WHERE stamp>=unixepoch('now','start of day','-29 days')*1000
          ), daily AS (SELECT CAST(stamp/86400000 AS INTEGER) day,count(*) total FROM events GROUP BY 1)
          SELECT (SELECT count(*) FROM support_messages) inbox, unixepoch()/86400 today,
            (SELECT json_group_object(day,total) FROM daily) counts
          FROM actor`,cmd.ownerKey,cmd.hash).run() as {results:Record<string,unknown>[]};
          return results[0]??null;
        }
        if(cmd.center==="directory"){
          const {results}=await sql(`${cte}, matches AS (
            SELECT c.handle,c.display_name displayName,p.url avatar,COALESCE(m.verification,'none') verification,
              CASE WHEN ${ownerSql("u")} THEN 'owner' ELSE COALESCE(m.role,'member') END role,
              CASE WHEN EXISTS(SELECT 1 FROM account_bans b WHERE b.uid=c.uid AND (b.until_ms=0 OR b.until_ms>unixepoch()*1000)) THEN 'banned'
                   WHEN EXISTS(SELECT 1 FROM private_warnings n WHERE n.uid=c.uid) THEN 'warned' ELSE 'clear' END status
            FROM actor CROSS JOIN creators c JOIN users u ON u.id=c.uid
            LEFT JOIN moderation_access m ON m.uid=c.uid
            LEFT JOIN profile_images p ON p.uid=c.uid AND p.slot='avatar'
            WHERE c.handle<>'arabcode' AND (?='' OR instr(c.handle,?) OR instr(lower(c.display_name),?))
            UNION ALL SELECT 'arabcode','Arab code',NULL,${teamBadgeSql},'official','clear' FROM actor
              WHERE ?='' OR instr('arabcode',?) OR instr('arab code',?) OR instr('عرب كود',?)
          ), page AS (SELECT * FROM matches WHERE (?='' OR role=?) AND (?='' OR status=?)
              ORDER BY handle=? DESC,CASE WHEN ?=1 THEN handle END DESC,handle LIMIT 31 OFFSET ?)
          SELECT actor.role actorRole,page.*, 
            (SELECT u.created_at FROM users u JOIN creators c ON c.uid=u.id WHERE c.handle=page.handle) joined,
            (SELECT count(*) FROM works w JOIN creators c ON c.uid=w.uid WHERE c.handle=page.handle) contributions
          FROM actor LEFT JOIN page ON 1
          ORDER BY page.handle=? DESC,CASE WHEN ?=1 THEN page.handle END DESC,page.handle`,
          cmd.ownerKey,cmd.hash,term,term,term,term,term,term,term,cmd.group||'',cmd.group||'',cmd.state||'',cmd.state||'',term,cmd.reverse?1:0,cmd.skip||0,term,cmd.reverse?1:0).run() as {results:Record<string,unknown>[]};
          if(!results.length)return null;
          return {role:results[0].actorRole,more:results.length>30,people:results.slice(0,30).filter(row=>row.handle!=null)};
        }
        const { results } = await sql(
          `${cte}, matches AS (
            SELECT c.handle, c.display_name displayName,
              p.url avatar, COALESCE(m.verification,'none') verification,
              CASE WHEN ${ownerSql("u")} THEN 'owner' ELSE COALESCE(m.role,'member') END role
            FROM actor CROSS JOIN creators c JOIN users u ON u.id=c.uid
            LEFT JOIN moderation_access m ON m.uid=c.uid
            LEFT JOIN profile_images p ON p.uid=c.uid AND p.slot='avatar'
            WHERE ?<>'' AND c.handle<>'arabcode' AND (instr(c.handle,?) OR instr(lower(c.display_name),?))
            UNION ALL
            SELECT 'arabcode','Arab code',NULL,${teamBadgeSql},'official'
            FROM actor WHERE ?<>'' AND (instr('arabcode',?) OR instr('arab code',?) OR instr('عرب كود',?))
          ), people AS (
            SELECT * FROM matches ORDER BY (role='official') DESC, handle=? DESC,handle LIMIT 30
          ) SELECT actor.role actor_role, people.* FROM actor LEFT JOIN people ON 1
            ORDER BY (people.role='official') DESC, people.handle=? DESC, people.handle`,
          cmd.ownerKey, cmd.hash, term, term, term, term, term, term, term, term, term,
        ).run() as { results: Record<string, unknown>[] };
        if (!results.length) return null;
        return { role: results[0].actor_role, people: results.filter(row => row.handle !== null)
          .map(({ handle, displayName, avatar, verification, role }) => ({ handle, displayName, avatar, verification, role })) };
      }

      const patch = cmd.patch;
      if (!patch || typeof cmd.handle !== "string" || !/^[a-z][a-z0-9_-]{2,23}$/.test(cmd.handle))
        return { error: "forbidden" };
      const role = "role" in patch && (patch.role === "member" || patch.role === "moderator") ? patch.role : null;
      const badge = "verification" in patch && ["none","standard","pro"].includes(patch.verification) ? patch.verification : null;
      if ((role === null) === (badge === null)) return { error: "forbidden" };
      if (cmd.handle === "arabcode") {
        if (badge === null || role !== null) return { error: "forbidden" };
        const official = await audited(db,sql(
          `${cte}
          INSERT INTO official_team_settings(singleton,verification)
          SELECT 1,? FROM actor WHERE 1
          ON CONFLICT(singleton) DO UPDATE SET verification=excluded.verification
          RETURNING 1 ok`,
          cmd.ownerKey, cmd.hash, badge,
        ),cte,[cmd.ownerKey,cmd.hash],"badge",cmd.handle,badge);
        return official ? { ok: true } : { error: "forbidden" };
      }
      // Write with live actor/target authorization in the same statement.
      const saved = await audited(db,sql(
        `${cte}
        INSERT INTO moderation_access(uid,role,verification)
        SELECT u.id,COALESCE(?,'member'),COALESCE(?,'none')
        FROM actor JOIN creators c ON c.handle=? JOIN users u ON u.id=c.uid
        WHERE ((? IS NULL AND (actor.role='owner' OR NOT ${ownerSql("u")})) OR
          (? IS NOT NULL AND actor.role='owner' AND NOT ${ownerSql("u")}))
          AND (? IS NOT 'moderator' OR u.email_verified=1)
        ON CONFLICT(uid) DO UPDATE SET role=COALESCE(?,moderation_access.role),
          verification=COALESCE(?,moderation_access.verification)
        RETURNING 1 ok`,
        cmd.ownerKey, cmd.hash, role, badge, cmd.handle, role, role, role, role, badge,
      ),cte,[cmd.ownerKey,cmd.hash],role ? "role" : "badge",cmd.handle,role ?? badge ?? "");
      if (saved) return { ok: true };
      // Explain a denied write only to the same live actor who would be
      // allowed to perform it. The guarded write above remains authoritative.
      const reason = await sql(`${cte}
        SELECT CASE
          WHEN u.id IS NULL THEN 'missing'
          WHEN actor.role='owner' AND ?='moderator' AND NOT ${ownerSql("u")}
            AND u.email_verified<>1 THEN 'target_email_unverified'
          ELSE 'forbidden' END error
        FROM actor LEFT JOIN creators c ON c.handle=?
        LEFT JOIN users u ON u.id=c.uid
        WHERE (? IS NULL OR actor.role='owner')`,
        cmd.ownerKey, cmd.hash, role, cmd.handle, role,
      ).first() as {error?:string}|null;
      return { error: reason?.error ?? "forbidden" };
    }
    case "moderationNotices": {
      const {results}=await sql(`SELECT n.id,n.message,n.created FROM sessions s JOIN private_warnings n ON n.uid=s.user_id
        WHERE s.token_hash=? AND s.expires_at>unixepoch() ORDER BY n.id DESC LIMIT 50`,cmd.hash).run() as {results:unknown[]};
      return {notices:results};
    }
    // The legacy peer-agent command is retained as a disabled compatibility
    // stub; historical reports remain visible and reviewable.
    case "safetyReport": return null;
    case "guardianReport": return addGuardianReport(sql, cmd);
    case "guardianRetryPut":
    case "guardianRetryClaim":
    case "guardianRetryFinish":
    case "guardianCoverage": return guardianRetry(sql,cmd);
    case "moderationRead":
    case "moderationWrite": {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(cmd.ownerKey)||!/^[a-zA-Z0-9_-]{43}$/.test(cmd.hash)) return null;
      const cte=`WITH config AS (SELECT ? owner_key,? hash), actor AS (${actorSql})`;
      const context=[cmd.ownerKey,cmd.hash] as const;
      if (cmd.op==="moderationRead") {
        if(!views.includes(cmd.view)||typeof cmd.term!=="string"||cmd.term.length>80) return null;
        const viewer=await sql(`${cte} SELECT role FROM actor`,...context).first();
        if(!viewer) return null;
        const roles=`CASE WHEN ${ownerSql("u")} THEN 'owner' ELSE COALESCE(m.role,'member') END`;
        if(cmd.view==="overview") {
          const row=await sql(`${cte} SELECT
            (SELECT COUNT(*) FROM users) users,
            (SELECT COUNT(*) FROM works WHERE live=1 OR EXISTS(SELECT 1 FROM work_reviews r WHERE r.item=works.id AND r.state IN ('hidden','pending'))) works,
            (SELECT COUNT(*) FROM works WHERE live=1) live,
            (SELECT COUNT(*) FROM work_reviews WHERE state='pending')+(SELECT COUNT(*) FROM comment_reviews WHERE state='pending') pending,
            (SELECT COUNT(*) FROM safety_reports WHERE state='open')+(SELECT COUNT(*) FROM guardian_reports WHERE state='open') reports,
            (SELECT COUNT(*) FROM account_bans WHERE until_ms=0 OR until_ms>unixepoch()*1000) banned,
            COALESCE((SELECT premoderation FROM safety_config WHERE singleton=1),0) premoderation FROM actor`,...context).first();
          return row ? {role:viewer.role,overview:{...row,premoderation:!!row.premoderation}} : null;
        }
        if (cmd.view === "analytics") {
          // Staff only, aggregate counts only, and exactly seven UTC buckets.
          const now = Math.floor(Date.now() / 1000);
          const today = Math.floor(now / secondsPerDay);
          const earliest = today - analyticsDays + 1;
          const [membership, queues, updates] = await db.batch([
            sql(`${cte} SELECT
              CASE WHEN u.created_at BETWEEN ? AND ? THEN CAST(u.created_at / 86400 AS INTEGER) ELSE -1 END day,
              SUM(u.id NOT LIKE 'agent:%' AND u.email_verified=1) verified,
              SUM(u.id NOT LIKE 'agent:%' AND u.email_verified=0) unverified,
              SUM(u.id LIKE 'agent:%') agents
              FROM actor CROSS JOIN users u GROUP BY day`,
              ...context, earliest * secondsPerDay, now),
            sql(`${cte} SELECT
              (SELECT COUNT(*) FROM work_reviews WHERE state='hidden') hidden,
              (SELECT COUNT(*) FROM work_reviews WHERE state='pending') pendingWorks,
              (SELECT COUNT(*) FROM comment_reviews WHERE state='pending') pendingComments
              FROM actor`, ...context),
            sql(`${cte} SELECT CAST(w.updated / 86400000 AS INTEGER) day, COUNT(*) total
              FROM actor CROSS JOIN works w
              WHERE w.live=1 AND w.updated BETWEEN ? AND ?
              GROUP BY day`, ...context, earliest * secondsPerDay * 1000, now * 1000 + 999),
          ]) as [
            { results: { day: number; verified: number; unverified: number; agents: number }[] },
            { results: PlatformAnalytics["queue"][] },
            { results: { day: number; total: number }[] },
          ];
          // If authorization changed after the initial role lookup, fail closed.
          if (!queues.results[0]) return null;
          const members = { verified: 0, unverified: 0, agents: 0 };
          const registration = new Map<number, number>();
          for (const row of membership.results) {
            members.verified += row.verified;
            members.unverified += row.unverified;
            members.agents += row.agents;
            registration.set(row.day, row.verified + row.unverified);
          }
          const publicUpdates = new Map(updates.results.map(row => [row.day, row.total]));
          const days = Array.from({ length: analyticsDays }, (_, index) => {
            const day = earliest + index;
            return { day: day * secondsPerDay * 1000, registrations: registration.get(day) ?? 0, publicUpdates: publicUpdates.get(day) ?? 0 };
          });
          return { role: viewer.role, analytics: { members, queue: queues.results[0], days } satisfies PlatformAnalytics };
        }
        if(cmd.view==="audit") {
          const {results}=await sql(`${cte} SELECT a.id,a.actor_handle actor,a.actor_role actorRole,
            a.action,a.target,a.detail,a.created FROM actor CROSS JOIN admin_audit a
            WHERE (?='' OR instr(a.actor_handle,?) OR instr(a.target,?) OR instr(a.action,?))
            ORDER BY a.id DESC LIMIT 100`,...context,cmd.term,cmd.term,cmd.term,cmd.term).run() as {results:unknown[]};
          return {role:viewer.role,audit:results};
        }
        if(cmd.view==="account") {
          if(!/^[a-z][a-z0-9_-]{2,23}$/.test(cmd.term)) return null;
          const target=`${cte}, target AS (SELECT u.id,c.handle,c.display_name displayName,${roles} role,
            ${badgeSql("u.id")} verification,b.until_ms banUntil FROM actor JOIN creators c ON c.handle=?
            JOIN users u ON u.id=c.uid LEFT JOIN moderation_access m ON m.uid=c.uid
            LEFT JOIN account_bans b ON b.uid=c.uid AND (b.until_ms=0 OR b.until_ms>unixepoch()*1000))`;
          const args=[...context,cmd.term] as const;
          const results=await db.batch([
            sql(`${target} SELECT handle,displayName,role,verification,banUntil FROM target`,...args),
            sql(`${target} SELECT w.id,w.title,w.kind,w.updated,
              CASE WHEN w.live=1 THEN 'live' ELSE r.state END state
              FROM target JOIN works w ON w.uid=target.id LEFT JOIN work_reviews r ON r.item=w.id
              WHERE w.live=1 OR r.state IN ('pending','hidden','deleted')
              ORDER BY w.updated DESC LIMIT 25`,...args),
            sql(`${target}, merged AS (${mergedReports}) SELECT ${reportColumns}
              FROM merged WHERE subjectUid IN (SELECT id FROM target)
              ORDER BY (state='open') DESC,created DESC LIMIT 25`,...args),
            sql(`${target} SELECT n.id,n.message,n.created FROM target JOIN private_warnings n ON n.uid=target.id
              ORDER BY n.id DESC LIMIT 25`,...args),
            sql(`${target} SELECT a.id,a.actor_handle actor,a.actor_role actorRole,a.action,a.target,a.detail,a.created
              FROM target JOIN admin_audit a ON a.target=target.handle
              WHERE a.action IN ('role','badge','ban','unban','warn')
              ORDER BY a.id DESC LIMIT 25`,...args),
          ]) as {results:unknown[]}[];
          const [account,works,reports,warnings,audit]=results;
          return {role:viewer.role,account:account.results[0]??null,works:works.results,reports:reports.results,
            warnings:warnings.results,audit:audit.results};
        }
        const projections={
          accounts:`SELECT c.handle,c.display_name displayName,${roles} role,b.until_ms banUntil FROM actor CROSS JOIN creators c
            JOIN users u ON u.id=c.uid LEFT JOIN moderation_access m ON m.uid=c.uid
            LEFT JOIN account_bans b ON b.uid=c.uid AND (b.until_ms=0 OR b.until_ms>unixepoch()*1000)
            WHERE (?='' OR instr(c.handle,?) OR instr(lower(c.display_name),?)) ORDER BY c.handle LIMIT 30`,
          works:`SELECT w.id,w.title,substr(w.summary,1,1000) summary,COALESCE(c.handle,'arabcode') handle,w.kind,COALESCE(NULLIF(r.state,'approved'),'live') state,w.updated
            FROM actor CROSS JOIN works w LEFT JOIN work_reviews r ON r.item=w.id LEFT JOIN creators c ON c.uid=w.uid
            WHERE (w.live=1 OR r.state IN ('pending','hidden','deleted')) AND (?='' OR instr(lower(w.title),?) OR instr(c.handle,?))
            ORDER BY (r.state='pending') DESC,w.updated DESC LIMIT 60`,
          reports:`, merged AS (${mergedReports}) SELECT ${reportColumns},
            CASE WHEN comment IS NOT NULL AND EXISTS(SELECT 1 FROM users u CROSS JOIN actor
              WHERE u.id=merged.subjectUid AND u.id<>actor.id AND NOT ${ownerSql("u")}) THEN 1 ELSE 0 END canWarn
            FROM merged WHERE EXISTS(SELECT 1 FROM actor)
            AND (?='' OR instr(lower(reason),?) OR instr(item||' '||handle,?))
            ORDER BY (state='open') DESC,created DESC LIMIT 60`,
          comments:`SELECT p.id,p.item,c.handle,p.message,p.created
            FROM actor CROSS JOIN comment_reviews p JOIN creators c ON c.uid=p.uid WHERE p.state='pending'
            AND (?='' OR instr(lower(p.message),?) OR instr(c.handle,?)) ORDER BY p.created DESC LIMIT 60`,
        };
        const {results}=await sql(`${cte}${cmd.view==="reports"?"":" "}${projections[cmd.view]}`,...context,cmd.term,cmd.term,cmd.term).run() as {results:unknown[]};
        return {role:viewer.role,[cmd.view]:results};
      }

      const p=parseModeration(cmd.patch);
      if(!p) return null;
      const action=p.type==="ban" ? (p.until===null?"unban":"ban") :
        p.type==="reported-comment" ? "comment:"+p.action :
        p.type==="work"||p.type==="comment"||p.type==="report" ? p.type+":"+p.action : p.type;
      const target="handle" in p ? p.handle : "id" in p ? p.id : "";
      const detail=p.type==="premoderation" ? (p.enabled?"on":"off") :
        p.type==="ban"&&p.until!==null ? String(p.until) : "";
      const log=(statement:Statement)=>audited(db,statement,cte,context,action,target,detail);
      const protectedTarget=`NOT ${ownerSql("u")}`;
      if(p.type==="ban"||p.type==="warn") {
        const eligible=`SELECT u.id FROM actor CROSS JOIN creators c JOIN users u ON u.id=c.uid
          WHERE c.handle=? AND u.id<>actor.id AND ${protectedTarget}`;
        if(p.type==="warn") return log(sql(`${cte} INSERT INTO private_warnings(uid,message,created)
          SELECT target.id,?,? FROM (${eligible}) target RETURNING 1 ok`,...context,p.message,Date.now(),p.handle));
        if(p.until===null) return log(sql(`${cte} DELETE FROM account_bans WHERE uid IN (${eligible}) RETURNING 1 ok`,...context,p.handle));
        return log(sql(`${cte} INSERT INTO account_bans(uid,until_ms) SELECT target.id,? FROM (${eligible}) target
          WHERE 1 ON CONFLICT(uid) DO UPDATE SET until_ms=excluded.until_ms RETURNING 1 ok`,...context,p.until,p.handle));
      }
      if(p.type==="premoderation") return log(sql(`${cte} INSERT INTO safety_config(singleton,premoderation)
        SELECT 1,? FROM actor WHERE 1
        ON CONFLICT(singleton) DO UPDATE SET premoderation=excluded.premoderation RETURNING 1 ok`,...context,Number(p.enabled)));
      if(p.type==="report") {
        const table=guardianId.test(p.id)?"guardian_reports":"safety_reports";
        const state=p.action==="close"?"closed":"open";
        return log(sql(`${cte} UPDATE OR IGNORE ${table} SET state=?
          WHERE id=? AND EXISTS(SELECT 1 FROM actor) RETURNING 1 ok`,...context,state,p.id));
      }
      if(p.type==="reported-comment") {
        const guardian=guardianId.test(p.id);
        const table=guardian?"guardian_reports":"safety_reports";
        // Resolve target and author from the existing report inside the write.
        // A raw comment ID, unrelated work/chat report, or stale target cannot authorize an action.
        const scope=`${cte}, reported AS (SELECT item,comment,${guardian?"uid":"NULL"} author
          FROM ${table} WHERE id=? AND comment<>''${guardian?" AND kind='comment'":""})`;
        const match=(row:string,item:string)=>`EXISTS(SELECT 1 FROM reported r
          WHERE r.comment=${row}.id AND r.item=${row}.${item} AND (r.author IS NULL OR r.author=${row}.uid))`;
        const visible="EXISTS(SELECT 1 FROM works w WHERE w.id=interactions.target AND w.live=1)";
        const queued=`EXISTS(SELECT 1 FROM works w WHERE w.id=comment_reviews.item AND (w.live=1 OR
          EXISTS(SELECT 1 FROM work_reviews r WHERE r.item=w.id AND r.state='pending')))`;
        if(p.action==="delete-live") return log(sql(`${scope} DELETE FROM interactions WHERE id=(SELECT comment FROM reported) AND kind='comment'
          AND ${match("interactions","target")} AND ${visible} AND EXISTS(SELECT 1 FROM actor)
          RETURNING 1 ok`,...context,p.id));
        if(p.action==="delete-pending") return log(sql(`${scope} DELETE FROM comment_reviews WHERE id=(SELECT comment FROM reported) AND state='pending'
          AND ${match("comment_reviews","item")} AND ${queued} AND EXISTS(SELECT 1 FROM actor)
          RETURNING 1 ok`,...context,p.id));
        if(p.action==="warn") return log(sql(`${scope} INSERT INTO private_warnings(uid,message,created)
          SELECT u.id,?,? FROM actor CROSS JOIN users u
          WHERE u.id=COALESCE(
            (SELECT uid FROM interactions WHERE id=(SELECT comment FROM reported) AND kind='comment'
              AND ${match("interactions","target")} AND ${visible}),
            (SELECT uid FROM comment_reviews WHERE id=(SELECT comment FROM reported) AND state='pending'
              AND ${match("comment_reviews","item")} AND ${queued}))
          AND u.id<>actor.id AND ${protectedTarget} RETURNING 1 ok`,...context,p.id,p.message,Date.now()));
        return null;
      }
      if(p.type==="comment") {
        if(p.action==="delete") return log(sql(`${cte} DELETE FROM comment_reviews WHERE id=? AND EXISTS(SELECT 1 FROM actor)
          RETURNING 1 ok`,...context,p.id));
        return log(sql(`${cte} UPDATE comment_reviews SET state='approved',parent=CASE WHEN EXISTS(
          SELECT 1 FROM interactions i WHERE i.id=comment_reviews.parent AND i.target=comment_reviews.item AND i.kind='comment'
          ) THEN parent ELSE '' END WHERE id=? AND state='pending'
          AND ${notBanned("comment_reviews.uid")} AND EXISTS(SELECT 1 FROM actor)
          AND EXISTS(SELECT 1 FROM works w WHERE w.id=comment_reviews.item AND w.live=1
            AND ${commentAllowedSql.replaceAll("?", "comment_reviews.uid")})
          RETURNING 1 ok`,...context,p.id));
      }
      if(p.action==="approve"||p.action==="restore") return log(sql(`${cte} UPDATE work_reviews SET state='approved',notice=''
        WHERE item=? AND state=? AND EXISTS(SELECT 1 FROM actor)
          AND EXISTS(SELECT 1 FROM works w WHERE w.id=work_reviews.item AND ${notBanned("w.uid")})
        RETURNING 1 ok`,...context,p.id,p.action==="approve"?"pending":"hidden"));
      return log(sql(`${cte} INSERT INTO work_reviews(item,state,notice)
        SELECT w.id,?,? FROM actor CROSS JOIN works w
        LEFT JOIN work_reviews r ON r.item=w.id
        WHERE w.id=? AND (w.live=1 OR r.state IN ('pending','hidden')) AND COALESCE(r.state,'')<>'deleted'
        AND (?<>'hide' OR COALESCE(r.state,'')<>'pending')
        ON CONFLICT(item) DO UPDATE SET state=excluded.state,notice=excluded.notice RETURNING 1 ok`,
        ...context,p.action==="hide"?"hidden":"deleted",p.message??"",p.id,p.action));
    }
    case "memberSettings": {
      if (cmd.patch !== undefined) {
        const patch = parseMemberSettingsPatch(cmd.patch);
        if (!patch) return null;
        const bit = (v?: boolean) => typeof v === "boolean" ? Number(v) : null;
        const fields = [bit(patch.notifyReplies), bit(patch.notifyLikes), bit(patch.notifyFollows), bit(patch.muteAgents), patch.commentPolicy ?? null, patch.followingVisibility ?? null] as const;
        const saved = await sql(
          `INSERT INTO member_settings(uid,notify_replies,notify_likes,notify_follows,mute_agents,comment_policy,following_visibility)
          SELECT user_id,COALESCE(?,1),COALESCE(?,1),COALESCE(?,1),COALESCE(?,0),COALESCE(?,'everyone'),COALESCE(?,'everyone')
          FROM sessions WHERE token_hash=? AND expires_at>unixepoch()
          ON CONFLICT(uid) DO UPDATE SET
          notify_replies=COALESCE(?,notify_replies),notify_likes=COALESCE(?,notify_likes),
          notify_follows=COALESCE(?,notify_follows),mute_agents=COALESCE(?,mute_agents),comment_policy=COALESCE(?,comment_policy),
          following_visibility=COALESCE(?,following_visibility)
          RETURNING uid`, ...fields, cmd.hash, ...fields,
        ).first();
        if (!saved) return null;
      }
      const row = await sql(
        `SELECT m.notify_replies,m.notify_likes,m.notify_follows,m.mute_agents,m.comment_policy,m.following_visibility
        FROM sessions s LEFT JOIN member_settings m ON m.uid=s.user_id
        WHERE s.token_hash=? AND s.expires_at>unixepoch()`, cmd.hash,
      ).first();
      return row ? {
        notifyReplies: row.notify_replies == null ? defaultMemberSettings.notifyReplies : !!row.notify_replies,
        notifyLikes: row.notify_likes == null ? defaultMemberSettings.notifyLikes : !!row.notify_likes,
        notifyFollows: row.notify_follows == null ? defaultMemberSettings.notifyFollows : !!row.notify_follows,
        muteAgents: !!row.mute_agents,
        commentPolicy: (row.comment_policy || defaultMemberSettings.commentPolicy) as CommentPolicy,
        followingVisibility: (row.following_visibility || defaultMemberSettings.followingVisibility) as FollowingVisibility,
      } : null;
    }
    case "followList": {
      const { hash, handle, kind, term, after, limit } = cmd;
      const validHandle = (h: unknown) => typeof h === "string" && /^[a-z][a-z0-9_-]{2,23}$/.test(h);
      if (!validHandle(handle) || (kind !== "followers" && kind !== "following") ||
          typeof term !== "string" || term.length > 80 || /\p{Cc}/u.test(term) ||
          (after !== "" && !validHandle(after)) ||
          !Number.isInteger(limit) || limit < 1 || limit > 40)
        return { error: "invalid" };
      // Resolve the viewer from a live session and permission-check the page
      // in the same statement; old cursors cannot bypass a privacy toggle.
      const { results } = await sql(
        `WITH viewer AS (
          SELECT user_id uid FROM sessions WHERE token_hash=? AND expires_at>unixepoch()
        ), context AS (
          SELECT ? handle, ? kind, ? term, ? after, (SELECT uid FROM viewer) viewer
        ), profile AS (
          SELECT c.uid, 0 team, context.*,
                 (context.kind='followers' OR c.uid IS context.viewer
                  OR COALESCE(m.following_visibility,'everyone')='everyone') allowed
          FROM context JOIN creators c ON c.handle=context.handle
          LEFT JOIN member_settings m ON m.uid=c.uid
          WHERE context.handle<>'arabcode'
          UNION ALL
          SELECT NULL, 1, context.*, 1 FROM context WHERE context.handle='arabcode'
        ), followers AS (
          SELECT f.uid FROM profile p JOIN follows f ON f.target=p.uid
          WHERE p.kind='followers' AND p.allowed
          UNION ALL
          SELECT f.uid FROM profile p CROSS JOIN team_followers f
          WHERE p.team=1 AND p.kind='followers' AND p.allowed
        ), people AS (
          SELECT c.handle, NULLIF(c.display_name,'') name, img.url avatar, c.uid
          FROM profile p JOIN followers f
          JOIN creators c ON c.uid=f.uid
          LEFT JOIN member_settings m ON m.uid=f.uid
          LEFT JOIN profile_images img ON img.uid=c.uid AND img.slot='avatar'
          WHERE f.uid IS p.viewer OR p.uid IS p.viewer AND p.team=0
             OR COALESCE(m.following_visibility,'everyone')='everyone'
          UNION ALL
          SELECT c.handle, NULLIF(c.display_name,'') name, img.url avatar, c.uid
          FROM profile p JOIN follows f ON f.uid=p.uid
          JOIN creators c ON c.uid=f.target
          LEFT JOIN profile_images img ON img.uid=c.uid AND img.slot='avatar'
          WHERE p.kind='following' AND p.allowed
          UNION ALL
          SELECT 'arabcode', 'Arab code', NULL, NULL
          FROM profile p JOIN team_followers f ON p.uid=f.uid
          WHERE p.kind='following' AND p.allowed
        ), page AS (
          SELECT people.* FROM people CROSS JOIN context q
          WHERE people.handle>q.after AND (
            q.term='' OR instr(people.handle, lower(q.term))>0
            OR instr(lower(people.name),lower(q.term))>0
          )
          ORDER BY people.handle LIMIT ?
        )
        SELECT p.allowed, page.handle, page.name, page.avatar,
               CASE WHEN page.handle='arabcode' THEN ${teamBadgeSql} ELSE ${badgeSql("page.uid")} END verification,
               CASE WHEN p.viewer IS NULL THEN NULL
                    WHEN page.handle='arabcode' THEN EXISTS(SELECT 1 FROM team_followers WHERE uid=p.viewer)
                    ELSE EXISTS(SELECT 1 FROM follows WHERE uid=p.viewer AND target=page.uid)
               END viewer_follows
        FROM profile p LEFT JOIN page ON 1 ORDER BY page.handle`,
        hash, handle, kind, term, after, limit + 1,
      ).run() as { results: Array<{ allowed: number; handle: string | null; name: string | null; avatar: string | null; viewer_follows: number | null; verification: string }> };
      if (!results.length) return { error: "profile_not_found" };
      if (!results[0].allowed) return { error: "private_following" };
      const people = results.filter(row => row.handle != null).slice(0, limit).map(row => ({
        handle: row.handle!, name: row.name ?? row.handle!, avatar: row.avatar,
        ...(row.name && row.verification !== "none" ? { verification: row.verification } : {}),
        ...(row.viewer_follows === null ? {} : { following: !!row.viewer_follows }),
      }));
      return { people, nextAfter: results.length > limit ? people.at(-1)?.handle ?? null : null };
    }
    case "agentCommentClaim":
    case "agentCommentAnswer": {
      if (!moderationId.test(cmd.reply)) return null;
      const source = `FROM agent_comment_replies turn
        JOIN interactions root ON root.id=turn.root AND root.kind='comment'
        JOIN interactions incoming ON incoming.id=turn.first_reply AND incoming.target=root.target AND incoming.kind='comment'
        JOIN comment_links l ON l.child=incoming.id AND l.parent=root.id
        JOIN works w ON w.id=root.target AND w.live=1 AND w.price=0 AND w.kind<>'product'
        WHERE turn.first_reply=? AND root.uid IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax')
          AND incoming.uid NOT LIKE 'agent:%' AND ${notBanned("incoming.uid")} AND ${notBanned("root.uid")}
          AND ${commentAllowedSql.replaceAll("?", "root.uid")}`;
      if (cmd.op==="agentCommentClaim") {
        // Consume the only opportunity before asking the model; no retry even if it declines.
        const claimed=await sql(`UPDATE agent_comment_replies SET state=1
          WHERE first_reply=? AND state=0 AND EXISTS(SELECT 1 ${source}) RETURNING root`,cmd.reply,cmd.reply).first();
        if (!claimed) return null;
        return sql(`SELECT root.uid author, root.message original, incoming.message reply ${source}`,cmd.reply).first();
      }
      if (!moderationId.test(cmd.key) || typeof cmd.message!=="string" || !cmd.message.trim() ||
          cmd.message.length>450 || /[<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]|https?:\/\/|www\.|[^\s@]+@[^\s@]+\.[^\s@]+/i.test(cmd.message)) return null;
      // The insert trigger permanently closes the receipt (even if moderated or deleted later).
      return sql(`INSERT INTO comment_reviews(id,uid,item,parent,message,created,state)
         SELECT ?,root.uid,w.id,incoming.id,?,?,
           CASE WHEN (SELECT premoderation FROM safety_config WHERE singleton=1)=1 THEN 'pending' ELSE 'approved' END
         ${source} AND turn.state=1
         RETURNING id,uid,item,CASE WHEN state='pending' THEN 1 ELSE 0 END pending`,
         cmd.key,cmd.message,Date.now(),cmd.reply).first();
    }
    case "comments": {
      const { item, hash, parent, after } = cmd;
      if(cmd.focus!==undefined) {
        if(!moderationId.test(cmd.focus)||!moderationId.test(item)||parent||after) return null;
        const {results}=await sql(`WITH RECURSIVE chain(id,depth) AS (
          SELECT i.id,0 FROM works w JOIN interactions i ON i.target=w.id
            WHERE w.id=? AND w.live=1 AND i.id=? AND i.kind='comment'
          UNION ALL
          SELECT i.id,chain.depth+1 FROM chain JOIN comment_links l ON l.child=chain.id
            JOIN interactions i ON i.id=l.parent AND i.target=? AND i.kind='comment'
            WHERE chain.depth<30
        ) SELECT i.id,i.message,i.stamp,c.handle,c.display_name displayName,p.url avatar,${badgeSql("c.uid")} verification
          FROM chain JOIN interactions i ON i.id=chain.id JOIN creators c ON c.uid=i.uid
          LEFT JOIN profile_images p ON p.uid=c.uid AND p.slot='avatar' ORDER BY chain.depth DESC`,
          item,cmd.focus,item).run() as {results:Record<string,unknown>[]};
        return results.length ? {rows:results} : null;
      }

      // Each link points to an existing comment on the same work. Use a single
      // indexed traversal for all descendants, independent of nesting depth.
      const subtree = !!cmd.tree && !!parent;
      const limit = subtree ? 80 : 20;
      const descendants = (
        root: "?" | "i.id",
      ) => `WITH RECURSIVE descendants(id,depth) AS (
        SELECT child,1 FROM comment_links WHERE parent=${root}
        UNION ALL
        SELECT l.child,d.depth+1 FROM comment_links l JOIN descendants d ON d.id=l.parent
        WHERE d.depth<30
      )`;
      const replyCount =
        cmd.tree && !parent
          ? `(${descendants("i.id")} SELECT count(*) FROM descendants)`
          : "(SELECT count(*) FROM comment_links r WHERE r.parent=i.id)";
      // Read oldest first for a subtree, so earlier pages already contain parents.
      const direction = subtree ? "ASC" : "DESC";
      const [info, page] = (await db.batch([
        sql(
          `SELECT count(i.id) total FROM works w LEFT JOIN interactions i ON i.target=w.id AND i.kind='comment'
          WHERE w.id=? AND w.live=1 AND (?='' OR EXISTS(
            SELECT 1 FROM interactions WHERE id=? AND kind='comment' AND target=w.id))
          GROUP BY w.id`,
          item,
          parent,
          parent,
        ),
        sql(
          `${subtree ? descendants("?") : ""}
          SELECT i.id,i.message,i.stamp,c.handle,c.display_name displayName,p.url avatar,${badgeSql("c.uid")} verification,
          (SELECT count(*) FROM comment_hearts h WHERE h.comment=i.id) hearts,
          EXISTS(SELECT 1 FROM comment_hearts h WHERE h.comment=i.id AND h.uid=(
            SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>unixepoch())) liked,
          ${replyCount} replies ${subtree ? ", l.parent parent" : ""}
          FROM works w JOIN interactions i ON w.id=i.target
          JOIN creators c ON c.uid=i.uid
          LEFT JOIN profile_images p ON p.uid=c.uid AND p.slot='avatar'
          LEFT JOIN comment_links l ON l.child=i.id
          WHERE w.id=? AND w.live=1 AND i.kind='comment'
          AND ${subtree ? "i.id IN (SELECT id FROM descendants)" : "COALESCE(l.parent,'')=?"}
          AND (?='' OR (i.stamp,i.id)${subtree ? ">" : "<"}(SELECT stamp,id FROM interactions WHERE id=? AND target=? AND kind='comment'))
          ORDER BY i.stamp ${direction},i.id ${direction} LIMIT ?`,
          ...(subtree ? [parent, hash, item] : [hash, item, parent]),
          after,
          after,
          item,
          limit + 1,
        ),
      ])) as { results: Record<string, unknown>[] }[];
      if (!info.results.length) return null;
      return {
        total: info.results[0].total,
        rows: page.results.slice(0, limit),
        more: page.results.length > limit,
      };
    }
    case "directory": {
      if (cmd.after !== undefined) {
        if (cmd.term.length > 60 || (cmd.after && !/^[a-z][a-z0-9_-]{2,23}$/.test(cmd.after)))
          throw Error("Invalid directory page");
        const page = (await sql(
          `SELECT c.handle, c.display_name displayName, p.url avatar, ${badgeSql("c.uid")} verification
           FROM creators c LEFT JOIN profile_images p ON p.uid=c.uid AND p.slot='avatar'
           WHERE c.handle>? AND (instr(c.handle,?) OR instr(lower(c.display_name),?))
           ORDER BY c.handle LIMIT 25`,
          cmd.after, cmd.term, cmd.term,
        ).run()) as { results: { handle: string; displayName: string; avatar: string | null }[] };
        const rows = page.results.slice(0, 24);
        return { rows, next: page.results.length > 24 ? rows.at(-1)!.handle : null };
      }
      const rows = (await sql(
        `SELECT c.handle, c.display_name displayName, p.url avatar, ${badgeSql("c.uid")} verification
       FROM creators c LEFT JOIN profile_images p ON p.uid=c.uid AND p.slot='avatar'
       WHERE instr(c.handle,?) OR instr(lower(c.display_name),?)
       ORDER BY c.handle=? DESC, c.handle LIMIT 25`,
        cmd.term,
        cmd.term,
        cmd.term,
      ).run()) as { results: unknown[] };
      return rows.results;
    }
    case "legacyPhotoExists":
      if (typeof cmd.url !== "string" || cmd.url.length > 512 || !legacyPhotoPattern.test(cmd.url)) return false;
      return !!await sql("SELECT 1 AS ok FROM profile_images WHERE url=?", cmd.url).first();
    case "storedPhotoExists": {
      if (typeof cmd.id !== "string" || !photoIdPattern.test(cmd.id)) return false;
      return !!await sql("SELECT 1 AS ok FROM profile_images WHERE url=? AND delete_box=''", photoPath(cmd.id)).first();
    }
    case "photoBegin": {
      const { hash, slot, previous, next, token } = cmd;
      if ((slot !== "avatar" && slot !== "cover") || !photoIdPattern.test(token) ||
          (next && !photoId(next)) || previous.length > 512) return null;
      // Keep the pending unit of work if its owner timed out; the next visit
      // resumes its cleanup or commit rather than deleting concurrently.
      return sql(
        `INSERT INTO profile_media_ops(uid,slot,token,expires,previous,previous_box,next,state)
         SELECT c.uid,?,?,unixepoch()+120,COALESCE(p.url,''),COALESCE(p.delete_box,''),?,'uploading'
         FROM sessions s JOIN creators c ON c.uid=s.user_id
         LEFT JOIN profile_images p ON p.uid=c.uid AND p.slot=?
         WHERE s.token_hash=? AND s.expires_at>unixepoch() AND COALESCE(p.url,'')=?
         ON CONFLICT(uid,slot) DO UPDATE SET token=excluded.token, expires=excluded.expires
         WHERE profile_media_ops.expires<=unixepoch()
         RETURNING uid,previous,previous_box,next,state`,
        slot, token, next, slot, hash, previous,
      ).first();
    }
    case "photoStage":
    case "photoCommit":
    case "photoAbort": {
      const { uid, slot, token } = cmd;
      if ((slot !== "avatar" && slot !== "cover") || !photoIdPattern.test(token)) return null;
      if (cmd.op === "photoAbort")
        return sql("DELETE FROM profile_media_ops WHERE uid=? AND slot=? AND token=? AND expires>unixepoch() RETURNING 1 ok", uid, slot, token).first();
      return sql(
        `UPDATE profile_media_ops SET state=?,expires=unixepoch()+120
         WHERE uid=? AND slot=? AND token=? AND expires>unixepoch() AND state=?
         AND previous=COALESCE((SELECT url FROM profile_images WHERE uid=? AND slot=?),'')
         RETURNING 1 ok`,
        cmd.op === "photoStage" ? "removing" : "committed", uid, slot, token,
        cmd.op === "photoStage" ? "uploading" : "removing", uid, slot,
      ).first();
    }
    case "media": {
      // Only a signed server command can supply a removal capability. Compare the
      // previous URL so a stale tab cannot replace or remove a newer image.
      const { uid, slot, url, box, previous } = cmd;
      if (!uid || (slot !== "avatar" && slot !== "cover")) throw Error("Invalid media");
      // Older callers cannot change a managed reference or bypass a pending operation.
      if (photoId(previous) || photoId(url)) return null;
      const unlocked = "NOT EXISTS(SELECT 1 FROM profile_media_ops WHERE uid=? AND slot=?)";
      if (!url)
        return sql(
          `DELETE FROM profile_images WHERE uid=? AND slot=? AND url=? AND ${unlocked} RETURNING url`,
          uid, slot, previous, uid, slot,
        ).first();
      if (!box) throw Error("Missing deletion link");
      return previous
        ? sql(
            `UPDATE profile_images SET url=?,delete_box=? WHERE uid=? AND slot=? AND url=? AND ${unlocked} RETURNING url`,
            url, box, uid, slot, previous, uid, slot,
          ).first()
        : sql(
            `INSERT OR IGNORE INTO profile_images(uid,slot,url,delete_box) SELECT ?,?,?,? WHERE ${unlocked} RETURNING url`,
            uid, slot, url, box, uid, slot,
          ).first();
    }
    case "orphan":
      return sql(
        "INSERT OR IGNORE INTO profile_removals(box,due) SELECT ?,unixepoch()+300 WHERE NOT EXISTS (SELECT 1 FROM profile_images WHERE url=?) RETURNING 1 AS ok",
        cmd.box,
        cmd.url,
      ).first();
    case "cleanup": {
      if (cmd.box)
        return sql(
          "DELETE FROM profile_removals WHERE box=? RETURNING 1 AS ok",
          cmd.box,
        ).first();
      // Lease each job while waiting for the host, then allow retries.
      const rows = (await db
        .prepare(
          `UPDATE profile_removals SET due=unixepoch()+300
        WHERE box IN (SELECT box FROM profile_removals WHERE due<=unixepoch() ORDER BY due,rowid LIMIT 8)
        RETURNING box`,
        )
        .run()) as { results: unknown[] };
      return rows.results;
    }
    case "view": {
      // Validate the session on every read. Only an authenticated user can load private rows.
      const user = await sql(
        `SELECT users.id,COALESCE(provider_hint,provider) AS provider,profile_box,email_verified,creators.handle
       FROM sessions JOIN users ON users.id=sessions.user_id LEFT JOIN creators ON creators.uid=users.id
       WHERE token_hash=? AND expires_at>unixepoch()`,
        cmd.hash,
      ).first();
      if (!user) return null;
      const data = user.handle
        ? await hub(db, {
            op: "hub",
            uid: String(user.id),
            alias: "",
            action: { type: "list", item: cmd.item, person: cmd.person },
          })
        : null;
      return { user, data };
    }
    case "limitedMark": {
      const row = (await run(db, {
        op: "limit",
        bucket: cmd.bucket,
        seconds: 900,
      })) as { hits: number };
      if (!row?.hits || row.hits > (cmd.action.kind === "comment" ? 45 : 420))
        return { limited: true };
      return hub(db, {
        op: "hub",
        uid: cmd.uid,
        alias: "",
        action: cmd.action,
      });
    }
    case "hub":
      return hub(db, cmd);
    case "limit": {
      const row = await sql(
        `INSERT INTO request_limits(bucket,hits,expires_at) VALUES(?,1,unixepoch()+?)
      ON CONFLICT(bucket) DO UPDATE SET
      hits=CASE WHEN expires_at<=unixepoch() THEN 1 ELSE hits+1 END,
      expires_at=CASE WHEN expires_at<=unixepoch() THEN excluded.expires_at ELSE expires_at END
      RETURNING hits`,
        cmd.bucket,
        cmd.seconds,
      ).first();
      if (row?.hits === 1) {
        await db.batch([
          db.prepare(
            "DELETE FROM request_limits WHERE bucket IN (SELECT bucket FROM request_limits WHERE expires_at<=unixepoch() LIMIT 100)",
          ),
          db.prepare(
            "DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires_at<=unixepoch() LIMIT 100)",
          ),
        ]);
      }
      return row;
    }
    case "resetPrepare":
    case "resetConsume": {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(cmd.subject)||!/^[a-zA-Z0-9_-]{43}$/.test(cmd.proof)) return null;
      if (cmd.op==="resetPrepare") {
        if (!await sql("SELECT 1 ok FROM users WHERE subject_key=? AND provider='email' AND email_verified=1",cmd.subject).first()) return null;
        await sql("DELETE FROM password_resets WHERE uid IN(SELECT uid FROM password_resets WHERE expires<=unixepoch() ORDER BY expires LIMIT 40)").run();
        return sql(`INSERT INTO password_resets(uid,proof,issued,expires)
          SELECT id,?,unixepoch(),unixepoch()+600 FROM users WHERE subject_key=? AND provider='email' AND email_verified=1
          ON CONFLICT(uid) DO UPDATE SET proof=excluded.proof,issued=excluded.issued,expires=excluded.expires,attempts=0,replacement=NULL
          WHERE password_resets.issued<=unixepoch()-60 RETURNING 1 ok`,cmd.proof,cmd.subject).first();
      }
      if(!/^s1\.[a-zA-Z0-9_-]{43}\.[a-zA-Z0-9_-]{86}$/.test(cmd.password)) return null;
      return sql(`UPDATE password_resets SET attempts=attempts+1,
        replacement=CASE WHEN proof=? THEN ? ELSE NULL END
        WHERE uid=(SELECT id FROM users WHERE subject_key=? AND provider='email' AND email_verified=1)
          AND expires>unixepoch() AND attempts<5 AND replacement IS NULL
        RETURNING replacement IS NOT NULL ok`,cmd.proof,cmd.password,cmd.subject).first();
    }
    case "otpPrepare":
    case "otpConsume": {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(cmd.subject)||!/^[a-zA-Z0-9_-]{43}$/.test(cmd.proof)) return null;
      if (cmd.op==="otpPrepare") {
        if (!await sql("SELECT 1 ok FROM users WHERE subject_key=? AND provider='email' AND email_verified=1",cmd.subject).first()) return null;
        await sql("DELETE FROM otp_codes WHERE uid IN(SELECT uid FROM otp_codes WHERE expires<=unixepoch() ORDER BY expires LIMIT 40)").run();
        return sql(`INSERT INTO otp_codes(uid,proof,issued,expires)
          SELECT id,?,unixepoch(),unixepoch()+600 FROM users WHERE subject_key=? AND provider='email' AND email_verified=1
          ON CONFLICT(uid) DO UPDATE SET proof=excluded.proof,issued=excluded.issued,expires=excluded.expires,attempts=0,consumed=0
          WHERE otp_codes.issued<=unixepoch()-60 RETURNING 1 ok`,cmd.proof,cmd.subject).first();
      }
      return sql(`UPDATE otp_codes SET attempts=attempts+1,
        consumed=CASE WHEN proof=? THEN 1 ELSE consumed END
        WHERE uid=(SELECT id FROM users WHERE subject_key=? AND provider='email' AND email_verified=1)
          AND expires>unixepoch() AND attempts<5 AND consumed=0
        RETURNING uid,consumed ok`,cmd.proof,cmd.subject).first();
    }
    case "signupOtpPrepare":
    case "signupOtpConsume": {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(cmd.subject)||!/^[a-zA-Z0-9_-]{43}$/.test(cmd.proof)) return null;
      if (cmd.op==="signupOtpPrepare") {
        // Never prepare a code for an address that already owns an account.
        if (await sql("SELECT 1 ok FROM users WHERE subject_key=? OR account_email_key=?",cmd.subject,cmd.subject).first()) return null;
        await sql("DELETE FROM signup_otps WHERE subject IN(SELECT subject FROM signup_otps WHERE expires<=unixepoch() ORDER BY expires LIMIT 40)").run();
        return sql(`INSERT INTO signup_otps(subject,proof,issued,expires)
          SELECT ?,?,unixepoch(),unixepoch()+600
          WHERE NOT EXISTS(SELECT 1 FROM users WHERE subject_key=? OR account_email_key=?)
          ON CONFLICT(subject) DO UPDATE SET proof=excluded.proof,issued=excluded.issued,expires=excluded.expires,attempts=0,consumed=0
          WHERE signup_otps.issued<=unixepoch()-60 RETURNING 1 ok`,cmd.subject,cmd.proof,cmd.subject,cmd.subject).first();
      }
      return sql(`UPDATE signup_otps SET attempts=attempts+1,
        consumed=CASE WHEN proof=? THEN 1 ELSE consumed END
        WHERE subject=? AND expires>unixepoch() AND attempts<5 AND consumed=0
        RETURNING consumed ok`,cmd.proof,cmd.subject).first();
    }
    case "sitemapIndex": {
      // Dedicated sitemap feed: the hub "list" snapshot caps works/people at
      // 100, which silently truncates the sitemap. Capped well under the
      // 50,000-URL-per-file sitemap protocol limit.
      const [works, people] = await db.batch([
        sql(`SELECT w.id,w.updated FROM works w WHERE w.live=1
          AND NOT EXISTS(SELECT 1 FROM work_reviews r WHERE r.item=w.id AND r.state='deleted')
          ORDER BY w.updated DESC LIMIT 10000`),
        sql("SELECT handle FROM creators ORDER BY handle LIMIT 10000"),
      ]) as { results: Record<string, unknown>[] }[];
      return { works: works.results, people: people.results };
    }
    case "lookup":
      return sql(
        "SELECT id,password_hash,provider,email_verified,profile_box FROM users WHERE provider='email' AND (subject_key=? OR username_key=?)",
        cmd.key,
        cmd.key,
      ).first();
    case "verifyEmail": {
      // Flip a legacy unverified account after sealed-token + password proof.
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cmd.id) || !/^s1\.[a-zA-Z0-9_-]{43}\.[a-zA-Z0-9_-]{86}$/.test(cmd.password))
        return null;
      return sql(
        `UPDATE users SET email_verified=1 WHERE id=? AND provider='email'
         AND password_hash=? RETURNING id`,
        cmd.id, cmd.password,
      ).first();
    }
    case "accountEmailTaken": case "accountEmailBackfillList": case "accountEmailBackfillSet":
      return accountEmailRegistry(sql, cmd);
    case "create":
      return createAccount(sql, cmd);
    case "issue": {
      // Authenticate the password snapshot again at insertion. An in-flight
      // sign-in using a password just replaced cannot create a fresh session.
      const [added] = (await db.batch([
        sql(
          `INSERT INTO sessions(token_hash,user_id,expires_at)
          SELECT ?,id,unixepoch()+604800 FROM users WHERE id=? AND ${notBanned("users.id")}
          AND (? IS NULL OR (provider='email' AND password_hash=?)) RETURNING token_hash`,
          cmd.hash, cmd.id, cmd.expectedPassword ?? null, cmd.expectedPassword ?? null,
        ),
        sql("DELETE FROM sessions WHERE token_hash=? AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=?)",
          cmd.previous, cmd.hash),
        sql("INSERT INTO session_devices(token_hash,device) SELECT token_hash,? FROM sessions WHERE token_hash=?",
          cmd.device ?? "", cmd.hash),
        ...(cmd.googleOwnerKey === "" ? [
          sql(`DELETE FROM moderation_google_proof WHERE uid IN (
            SELECT u.id FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token_hash=? AND u.provider='google')`, cmd.hash),
        ] : cmd.googleOwnerKey && /^[a-zA-Z0-9_-]{43}$/.test(cmd.googleOwnerKey) ? [
          sql(`INSERT INTO moderation_google_proof(uid,token_hash,owner_key)
            SELECT u.id,s.token_hash,? FROM users u JOIN sessions s ON u.id=s.user_id
            WHERE s.token_hash=? AND u.provider='google' AND u.email_verified=1
            ON CONFLICT(uid) DO UPDATE SET token_hash=excluded.token_hash,owner_key=excluded.owner_key`, cmd.googleOwnerKey, cmd.hash),
        ] : []),
      ])) as { results: unknown[] }[];
      return added.results.length ? { ok: true } : null;
    }
    case "deviceSessions": {
      const current = await sql(
        "SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>unixepoch()", cmd.hash,
      ).first();
      if (!current) return null;
      const rows = (await sql(
        `SELECT s.token_hash,s.created_at,s.expires_at,COALESCE(d.device,'') device
        FROM sessions s LEFT JOIN session_devices d ON d.token_hash=s.token_hash
        WHERE s.user_id=? AND s.expires_at>unixepoch() AND EXISTS (
          SELECT 1 FROM sessions WHERE token_hash=? AND expires_at>unixepoch())
        ORDER BY s.token_hash=? DESC,s.created_at DESC,s.rowid DESC LIMIT 100`,
        String(current.user_id), cmd.hash, cmd.hash,
      ).run()) as { results: unknown[] };
      return rows.results;
    }
    case "revokeDevice": {
      const row = await sql(
        "SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>unixepoch()", cmd.hash,
      ).first();
      if (!row) return null;
      const result = (await sql(
        `DELETE FROM sessions WHERE user_id=? AND token_hash<>?
        AND (? IS NULL OR token_hash=?)
        AND EXISTS (SELECT 1 FROM sessions WHERE token_hash=? AND expires_at>unixepoch())
        RETURNING token_hash`,
        String(row.user_id), cmd.hash, cmd.target ?? null, cmd.target ?? null, cmd.hash,
      ).run()) as { results: unknown[] };
      return { count: result.results.length };
    }
    case "passwordRecord":
      return sql(
        `SELECT u.id,COALESCE(u.provider_hint,u.provider) AS provider,u.password_hash FROM users u JOIN sessions s ON s.user_id=u.id
        WHERE s.token_hash=? AND s.expires_at>unixepoch()`,
        cmd.hash,
      ).first();
    case "changePassword": {
      const [, created] = (await db.batch([
        sql(
          `UPDATE users SET password_hash=? WHERE provider='email' AND password_hash=?
          AND id=(SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>unixepoch())
          RETURNING id`,
          cmd.password, cmd.previousPassword, cmd.hash,
        ),
        sql(
          `INSERT INTO sessions(token_hash,user_id,expires_at)
          SELECT ?,u.id,unixepoch()+604800 FROM sessions s JOIN users u ON u.id=s.user_id
          WHERE s.token_hash=? AND s.expires_at>unixepoch() AND u.provider='email'
          AND u.password_hash=? RETURNING token_hash`,
          cmd.replacement, cmd.hash, cmd.password,
        ),
        sql("INSERT INTO session_devices(token_hash,device) SELECT token_hash,? FROM sessions WHERE token_hash=?",
          cmd.device, cmd.replacement),
        sql(
          `DELETE FROM sessions WHERE token_hash<>? AND user_id=(
            SELECT user_id FROM sessions WHERE token_hash=?)`,
          cmd.replacement, cmd.replacement,
        ),
      ])) as { results: unknown[] }[];
      return created.results.length ? { ok: true } : null;
    }
    case "session":
      return sql(
        `SELECT users.id,COALESCE(provider_hint,provider) AS provider,profile_box,email_verified,creators.handle FROM sessions
     JOIN users ON users.id=sessions.user_id LEFT JOIN creators ON creators.uid=users.id
     WHERE token_hash=? AND expires_at>unixepoch()`,
        cmd.hash,
      ).first();
    case "revoke":
      await sql("DELETE FROM sessions WHERE token_hash=?", cmd.hash).run();
      return { ok: true };
    default:
      throw new Error("Unknown operation");
  }
}
export default {
  async fetch(request: Request, env: Bindings) {
    if (
      request.method !== "POST" ||
      new URL(request.url).pathname !== "/v1" ||
      !env.VERIFY_KEY
    )
      return response(null, 404);
    const length = Number(request.headers.get("content-length"));
    if (!(length > 0 && length <= 160000)) return response(null, 413);
    const signature = request.headers.get("x-signature");
    const time = request.headers.get("x-time");
    if (
      !signature ||
      !time ||
      !/^\d{13}$/.test(time) ||
      Math.abs(Date.now() - Number(time)) > 30000
    )
      return response(null, 403);
    let stage = "read_body";
    try {
      const text = await request.text();
      stage = "import_verify_key";
      const key = await importVerifyKey(env.VERIFY_KEY);
      stage = "verify_signature";
      if (
        !(await crypto.subtle.verify(
          { name: "ECDSA", hash: "SHA-256" },
          key,
          decode(signature),
          textEncoder.encode(time + "." + text),
        ))
      )
        return response(null, 403);
      stage = "parse_command";
      const command = JSON.parse(text);
      stage = "execute_command";
      return response(await run(env.DB, command));
    } catch (error) {
      // Never log request bodies, signatures, keys, identities, or raw error messages.
      console.error("store_request_failed", {
        event: "store_request_failed",
        stage,
        errorName: error instanceof Error ? error.name : "unknown",
      });
      return response(null, 500);
    }
  },
};