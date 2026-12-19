import { moderationId } from "../lib/safety-moderation.ts";

const categories = ["abuse", "threat", "hate", "sexual_exploitation", "fraud", "doxxing"] as const;
export type GuardianReportCommand = {
  op: "guardianReport";
  kind: "work" | "comment" | "chat";
  uid: string;
  item?: string;
  comment?: string;
  fingerprint: string;
  category: typeof categories[number];
  updated?: number;
  variant?: "live" | "pending";
};

type Query = (sql: string, ...args: (string | number | null)[]) => {
  first(): Promise<Record<string, unknown> | null>;
};
const allowedFields = new Set(["op", "kind", "uid", "item", "comment", "fingerprint", "category", "updated", "variant"]);
const uidPattern = /^[a-zA-Z0-9_.:-]{1,96}$/;
const fingerprintPattern = /^[0-9a-f]{64}$/;
export const guardianId = /^guardian-[0-9a-f]{64}$/;

export async function addGuardianReport(sql: Query, cmd: GuardianReportCommand) {
  if (Object.keys(cmd).some(key => !allowedFields.has(key)) ||
      !["work", "comment", "chat"].includes(cmd.kind) ||
      typeof cmd.uid !== "string" || !uidPattern.test(cmd.uid) ||
      typeof cmd.fingerprint !== "string" || !fingerprintPattern.test(cmd.fingerprint) ||
      !categories.includes(cmd.category)) return null;

  const { kind, uid, item, comment, variant, updated } = cmd;
  if (kind === "chat") {
    if (item !== undefined || comment !== undefined || variant !== undefined || updated !== undefined) return null;
  } else {
    if (typeof item !== "string" || !moderationId.test(item)) return null;
    if (kind === "comment") {
      if (typeof comment !== "string" || !moderationId.test(comment) || updated !== undefined ||
          (variant !== undefined && variant !== "live" && variant !== "pending")) return null;
    } else if (comment !== undefined || variant !== undefined ||
      (updated !== undefined && (!Number.isSafeInteger(updated) || updated < 0))) return null;
  }

  // The target/subject in the id namespaces identical payload fingerprints.
  // Repeating an identical report after it was closed will not reopen it.
  const bytes = new TextEncoder().encode(JSON.stringify([kind, uid, item ?? "", comment ?? "", cmd.fingerprint]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const id = "guardian-" + Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  const fields = [id, uid, kind, item ?? "", comment ?? "", cmd.category, Date.now()] as const;
  const insert = `INSERT OR IGNORE INTO guardian_reports(id,uid,kind,item,comment,category,state,created)
    SELECT ?,?,?,?,?,?,'open',?`;
  if (kind === "chat") return sql(`${insert} FROM users u WHERE u.id=? RETURNING id`, ...fields, uid).first();
  if (kind === "work") return sql(`${insert} FROM works w LEFT JOIN work_reviews r ON r.item=w.id
    WHERE w.id=? AND w.uid=? AND (w.live=1 OR r.state='pending') AND (? IS NULL OR w.updated=?) RETURNING id`,
    ...fields, item!, uid, updated ?? null, updated ?? null).first();

  return sql(`${insert} FROM works w LEFT JOIN work_reviews r ON r.item=w.id
    WHERE w.id=? AND (
      (? IS NOT 'pending' AND w.live=1 AND EXISTS(SELECT 1 FROM interactions i
        WHERE i.id=? AND i.target=w.id AND i.kind='comment' AND i.uid=?))
      OR (? IS NOT 'live' AND (w.live=1 OR r.state='pending') AND EXISTS(SELECT 1 FROM comment_reviews p
        WHERE p.id=? AND p.item=w.id AND p.state='pending' AND p.uid=?))
    ) RETURNING id`, ...fields, item!, variant ?? null, comment!, uid, variant ?? null, comment!, uid).first();
}

// Columns exposed to staff are allowlisted separately by the Worker. Keep
// subjectUid internal for dossier matching; chat has no link or content.
export const reportColumns = "id,item,comment,reason,state,created,handle,displayName,commentText,source,kind,category,targetState";
export const mergedReports = `
  SELECT r.id,r.item,NULLIF(r.comment,'') comment,r.reason,r.state,r.created,
    COALESCE(CASE WHEN r.comment<>'' THEN cc.handle ELSE c.handle END,'') handle,
    COALESCE(CASE WHEN r.comment<>'' THEN cc.display_name ELSE c.display_name END,'') displayName,
    CASE WHEN w.live=1 THEN substr(i.message,1,800) END commentText,
    'agent' source,CASE WHEN r.comment='' THEN 'work' ELSE 'comment' END kind,
    NULL category,CASE WHEN w.live=1 THEN 'live' END targetState,
    CASE WHEN r.comment<>'' THEN i.uid ELSE w.uid END subjectUid
  FROM safety_reports r
  LEFT JOIN works w ON w.id=r.item LEFT JOIN creators c ON c.uid=w.uid
  LEFT JOIN interactions i ON i.id=NULLIF(r.comment,'') AND i.target=r.item AND i.kind='comment'
  LEFT JOIN creators cc ON cc.uid=i.uid
  UNION ALL
  SELECT g.id,g.item,NULLIF(g.comment,''),g.category,g.state,g.created,
    COALESCE(c.handle,''),COALESCE(c.display_name,''),
    CASE WHEN w.live=1 AND i.id IS NOT NULL THEN substr(i.message,1,800)
      WHEN (w.live=1 OR r.state='pending') AND p.id IS NOT NULL THEN substr(p.message,1,800) END,
    'guardian',g.kind,g.category,
    CASE WHEN g.kind='work' AND w.uid=g.uid THEN CASE WHEN w.live=1 THEN 'live' WHEN r.state='pending' THEN 'pending' END
      WHEN g.kind='comment' AND w.live=1 AND i.id IS NOT NULL THEN 'live'
      WHEN g.kind='comment' AND (w.live=1 OR r.state='pending') AND p.id IS NOT NULL THEN 'pending' END,
    g.uid
  FROM guardian_reports g LEFT JOIN creators c ON c.uid=g.uid
  LEFT JOIN works w ON w.id=g.item LEFT JOIN work_reviews r ON r.item=w.id
  LEFT JOIN interactions i ON g.kind='comment' AND i.id=g.comment AND i.target=w.id AND i.kind='comment' AND i.uid=g.uid
  LEFT JOIN comment_reviews p ON g.kind='comment' AND p.id=g.comment AND p.item=w.id AND p.uid=g.uid AND p.state='pending'`;
