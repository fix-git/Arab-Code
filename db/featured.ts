import { parseFeatured, type FeaturedCommand } from "../lib/featured-works.ts";
export type FeaturedStatement={bind(...args:(string|number|null)[]):FeaturedStatement;first():Promise<Record<string,unknown>|null>;run():Promise<unknown>};
type Sql=(q:string,...params:(string|number|null)[])=>FeaturedStatement;
type Log=(stmt:FeaturedStatement,ctx:string,keys:readonly [string,string],action:string,target:string,detail?:string)=>Promise<Record<string,unknown>|null>;

export async function featured(sql:Sql, cmd:FeaturedCommand, actorSql:string, notBanned:(uid:string)=>string, log:Log) {
  const now=Date.now();
  const permitted=`w.live=1 AND w.kind IN ('component','project','snippet','web','post','product')
    AND NOT EXISTS(SELECT 1 FROM work_reviews x WHERE x.item=w.id AND x.state IN ('pending','hidden','deleted'))
    AND ${notBanned("w.uid")}`;
  const identity="w.id,w.title,COALESCE(c.handle,'arabcode') handle,w.kind";
  const table="works w LEFT JOIN creators c ON c.uid=w.uid";
  if(cmd.op==="featuredFeed") {
    const {results}=await sql(`SELECT ${identity},f.rank,f.expires_at expiresAt FROM featured_works f JOIN works w ON w.id=f.item
      LEFT JOIN creators c ON c.uid=w.uid WHERE f.expires_at>? AND ${permitted}
      ORDER BY f.rank,w.id LIMIT 20`,now).run() as {results:unknown[]};
    return {works:results};
  }
  if(!/^[a-zA-Z0-9_-]{43}$/.test(cmd.ownerKey)||!/^[a-zA-Z0-9_-]{43}$/.test(cmd.hash)) return null;
  const conf=`WITH config AS (SELECT ? owner_key,? hash), actor AS (${actorSql})`;
  const keys=[cmd.ownerKey,cmd.hash] as const;
  if(cmd.op==="featuredAdmin") {
    if(typeof cmd.term!=="string"||cmd.term.length>80||/\p{Cc}/u.test(cmd.term)) return null;
    if(!await sql(`${conf} SELECT 1 ok FROM actor`,...keys).first())return null;
    const {results}=await sql(`${conf}
      SELECT w.id,CASE WHEN ${permitted} THEN w.title ELSE '' END title,COALESCE(c.handle,'arabcode') handle,w.kind,f.rank,f.expires_at expiresAt,CASE WHEN ${permitted} THEN 1 ELSE 0 END eligible FROM actor CROSS JOIN ${table}
      LEFT JOIN featured_works f ON f.item=w.id AND f.expires_at>?
      WHERE f.item IS NOT NULL OR (${permitted} AND (?='' OR instr(lower(w.title),?) OR instr(c.handle,?) OR w.id=?))
      ORDER BY f.rank IS NULL,f.rank,w.updated DESC LIMIT 70`,...keys,now,cmd.term,cmd.term,cmd.term,cmd.term).run() as {results:unknown[]};
    return {works:results};
  }
  const patch=parseFeatured(cmd.patch);
  if(!patch) return {error:"invalid"};
  if(!await sql(`${conf} SELECT 1 ok FROM actor`,...keys).first())return null;
  if("remove" in patch) {
    const changed=await log(sql(`${conf} DELETE FROM featured_works WHERE item=? AND EXISTS(SELECT 1 FROM actor) RETURNING item`,...keys,patch.id),conf,keys,"feature:remove",patch.id);
    return changed ? {ok:true} : {error:"missing"};
  }
  const saved=await log(sql(`${conf} INSERT INTO featured_works(item,rank,expires_at)
    SELECT w.id,?,? FROM actor CROSS JOIN works w WHERE w.id=? AND ${permitted}
    AND NOT EXISTS(SELECT 1 FROM featured_works f WHERE f.rank=? AND f.item<>w.id AND f.expires_at>?)
    ON CONFLICT(item) DO UPDATE SET rank=excluded.rank,expires_at=excluded.expires_at RETURNING item`,
    ...keys,patch.rank,patch.expiresAt,patch.id,patch.rank,now),conf,keys,"feature:save",patch.id);
  return saved ? {ok:true} : {error:"conflict"};
}
