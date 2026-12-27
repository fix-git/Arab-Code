import { exploreCriteria, explorePageSize, parseExploreCursor, type ExploreCriteria, type ExplorePage } from "../lib/explore.ts";

export type ExploreCommand = { op: "publicExplorePage"; hash: string } & ExploreCriteria;
type Query = (sql: string, ...args: (string | number | null)[]) => {
  first(): Promise<Record<string, unknown> | null>;
  run(): Promise<unknown>;
};

const arabicTitles = `CASE w.id WHEN 'dunes' THEN 'كثبان متحرّكة' WHEN 'orbit' THEN 'صفحة أوربت'
  WHEN 'timer' THEN 'مؤقّت التركيز' WHEN 'palette' THEN 'مولّد الألوان'
  WHEN 'journal' THEN 'دفتر الرحلات' WHEN 'currency' THEN 'تنسيق العملات' ELSE '' END`;
const kindAliases = `CASE w.kind WHEN 'project' THEN 'مشروع' WHEN 'web' THEN 'موقع صفحة ويب'
  WHEN 'snippet' THEN 'مقتطف كود' WHEN 'component' THEN 'مكوّن واجهة'
  WHEN 'post' THEN 'منشور نقاش' WHEN 'product' THEN 'منتج' ELSE '' END`;

export async function publicExplorePage(sql: Query, cmd: ExploreCommand, personBadge: string, teamBadge: string): Promise<ExplorePage | null> {
  const input = exploreCriteria(cmd.q, cmd.kind, cmd.sort, cmd.after);
  if (!input || typeof cmd.hash !== "string" || !/^[a-zA-Z0-9_-]{43}$/.test(cmd.hash)) return null;
  const viewer = `SELECT s.user_id id FROM sessions s
    WHERE s.token_hash=? AND s.expires_at>unixepoch()
      AND NOT EXISTS(SELECT 1 FROM account_bans b WHERE b.uid=s.user_id AND (b.until_ms=0 OR b.until_ms>unixepoch()*1000))`;
  if (!await sql(viewer, cmd.hash).first()) return null;
  const cursor = input.after ? parseExploreCursor(input.after) : null;
  const score = input.sort === "top"
    ? "(SELECT count(*) FROM interactions i WHERE i.target=w.id AND i.kind IN ('like','save'))"
    : "0";
  const rows = await sql(`WITH viewer AS (${viewer}), pool AS (
      SELECT w.id,w.updated,${score} AS score
      FROM works w LEFT JOIN creators c ON c.uid=w.uid
      WHERE w.live=1 AND (?='all' OR w.kind=?)
        AND NOT EXISTS(SELECT 1 FROM work_reviews r WHERE r.item=w.id AND r.state IN ('pending','hidden','deleted'))
        AND (?='' OR instr(lower(w.title||' '||w.tech||' '||w.summary||' '||
              COALESCE(c.handle,'arabcode')||' '||COALESCE(c.display_name,'')||' '||
              w.kind||' '||(${arabicTitles})||' '||(${kindAliases})),?))
    ), page AS (
      SELECT pool.id,updated,score FROM pool CROSS JOIN viewer
      WHERE (? IS NULL OR (score,updated,pool.id) < (?,?,?))
      ORDER BY score DESC,updated DESC,pool.id DESC LIMIT ?
    )
    SELECT w.id,w.kind,w.title,w.summary,w.price,w.tech,w.live,w.updated,w.pinned,page.score,
      COALESCE(c.handle,'arabcode') handle,
      CASE WHEN w.uid IS NULL THEN ${teamBadge} ELSE ${personBadge} END verification,
      COALESCE(w.uid=viewer.id,0) mine,
      CASE WHEN w.uid IS NULL THEN 'Arab code' ELSE COALESCE(c.display_name,'') END displayName,
      (SELECT p.url FROM profile_images p WHERE p.uid=c.uid AND p.slot='avatar') avatar,
      (SELECT count(*) FROM interactions i WHERE i.target=w.id AND i.kind='like') likes,
      (SELECT count(*) FROM interactions i WHERE i.target=w.id AND i.kind='save') saves,
      (SELECT count(*) FROM interactions i WHERE i.target=w.id AND i.kind='comment') replies,
      EXISTS(SELECT 1 FROM interactions i WHERE i.target=w.id AND i.uid=viewer.id AND i.kind='like') liked,
      EXISTS(SELECT 1 FROM interactions i WHERE i.target=w.id AND i.uid=viewer.id AND i.kind='save') saved
    FROM page JOIN works w ON w.id=page.id CROSS JOIN viewer LEFT JOIN creators c ON c.uid=w.uid
    ORDER BY page.score DESC,page.updated DESC,page.id DESC`,
    cmd.hash, input.kind,input.kind,input.q,input.q,cursor?.score ?? null,cursor?.score ?? 0,
    cursor?.updated ?? 0,cursor?.id ?? "",explorePageSize + 1).run() as { results: (ExplorePage["items"][number] & { score: number })[] };
  const selected = rows.results.slice(0, explorePageSize);
  const last = selected.at(-1);
  return {
    items: selected.map(({ score: _score, ...item }) => item),
    next: rows.results.length > explorePageSize && last ? `${last.score}.${last.updated}.${last.id}` : null,
  };
}
