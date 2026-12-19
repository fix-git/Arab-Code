import { moderationId } from "../lib/safety-moderation.ts";
export type PublicTarget={kind:"work"|"comment";item:string;comment:string;updated:number};
export type CoverageMetric="checked"|"retrying"|"missed"|"limited";
export type GuardianRetryCommand=
 | {op:"guardianRetryPut";target:PublicTarget;delay:number}
 | {op:"guardianRetryClaim";lease:string}
 | {op:"guardianRetryFinish";lease:string;delay?:number}
 | {op:"guardianCoverage";kind:PublicTarget["kind"]|"chat";metric:CoverageMetric};

type Sql=(statement:string,...args:(string|number|null)[])=>{
  first():Promise<Record<string,unknown>|null>;run():Promise<unknown>;
};
const metrics=["checked","retrying","missed","limited"];
const cap=1000,maxAttempts=4;
const seconds=(value:number)=>Math.floor(Math.max(30,Math.min(21600,Number.isFinite(value)?value:60)));
async function prune(sql:Sql){
  // Retire bounded expired records; expiration is a genuine coverage gap.
  const expired=await sql("DELETE FROM guardian_retry WHERE rowid IN (SELECT rowid FROM guardian_retry WHERE expires<=unixepoch() LIMIT 30) RETURNING kind").run() as {results:{kind:"work"|"comment"}[]};
  for(const kind of ["work","comment"] as const){
    const lost=expired.results.filter(row=>row.kind===kind).length;
    if(lost)await recordCoverage(sql,kind,"missed",lost);
  }
}
async function recordCoverage(sql:Sql,kind:string,metric:CoverageMetric,amount=1){
  if(!["work","comment","chat"].includes(kind)||!metrics.includes(metric))return null;
  const hour=Math.floor(Date.now()/3600000);
  const fields=metrics.map(key=>`${key}=CASE WHEN guardian_coverage.hour<>excluded.hour THEN excluded.${key} ELSE MIN(1000000,guardian_coverage.${key}+excluded.${key}) END`).join(",");
  return sql(`INSERT INTO guardian_coverage(kind,slot,hour,checked,retrying,missed,limited) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(kind,slot) DO UPDATE SET ${fields},hour=excluded.hour
    WHERE guardian_coverage.hour<=excluded.hour RETURNING 1 ok`,kind,hour%24,hour,...metrics.map(key=>key===metric?amount:0)).first();
}
const permitted=`w.live=1 AND NOT EXISTS (SELECT 1 FROM work_reviews r WHERE r.item=w.id AND r.state IN ('pending','hidden','deleted'))`;
export async function guardianRetry(sql:Sql,cmd:GuardianRetryCommand){
  if(cmd.op==="guardianCoverage")return recordCoverage(sql,cmd.kind,cmd.metric);
  if(cmd.op==="guardianRetryPut"){
    const t=cmd.target;
    if(!t||!["work","comment"].includes(t.kind)||!moderationId.test(t.item)||!Number.isSafeInteger(t.updated)||
       (t.kind==="work"?(t.comment!==""||t.updated<0):(!moderationId.test(t.comment)||t.updated!==0)))return null;
    await prune(sql);
    return sql(`INSERT OR IGNORE INTO guardian_retry(kind,item,comment,updated,due,expires)
      SELECT ?,w.id,?,?,unixepoch()+?,unixepoch()+172800 FROM works w
      WHERE w.id=? AND ${permitted} AND
      ((?='work' AND w.updated=?) OR (?='comment' AND EXISTS(SELECT 1 FROM interactions i
      WHERE i.id=? AND i.target=w.id AND i.kind='comment'))) AND (SELECT COUNT(*) FROM guardian_retry)<?
      RETURNING 1 ok`,t.kind,t.comment,t.updated,seconds(cmd.delay),t.item,t.kind,t.updated,t.kind,t.comment,cap).first();
  }
  if(typeof cmd.lease!=="string"||!moderationId.test(cmd.lease))return null;
  if(cmd.op==="guardianRetryFinish"){
    if(cmd.delay!==undefined){
      const retry=await sql("UPDATE guardian_retry SET due=unixepoch()+?,lease=NULL WHERE lease=? AND attempts<? AND expires>unixepoch() RETURNING 1 ok",
       seconds(cmd.delay),cmd.lease,maxAttempts).first();
      if(retry)return {retry:true};
    }
    const done=await sql("DELETE FROM guardian_retry WHERE lease=? RETURNING kind",cmd.lease).first();
    return done?{retry:false}:null;
  }
  await prune(sql);
  const job=await sql(`UPDATE guardian_retry SET attempts=attempts+1,lease=?,due=unixepoch()+90
    WHERE rowid=(SELECT rowid FROM guardian_retry WHERE due<=unixepoch() AND expires>unixepoch()
      ORDER BY due,rowid LIMIT 1) RETURNING kind,item,comment,updated,attempts`,cmd.lease).first();
  if(!job)return null;
  if(typeof job.attempts==="number"&&job.attempts>maxAttempts){
    await sql("DELETE FROM guardian_retry WHERE lease=? RETURNING 1 ok",cmd.lease).first();
    await recordCoverage(sql,String(job.kind),"missed");
    return null;
  }
  if(job.kind==="work"){
    const match=await sql(`SELECT w.uid,w.kind||char(10)||w.title||char(10)||w.summary||char(10)||w.tech||char(10)||
      CASE WHEN w.price=0 AND w.kind NOT IN ('post','product') AND w.source NOT LIKE 'v1:%' THEN substr(w.source,1,5500) ELSE '' END text
      FROM works w WHERE w.id=? AND w.updated=? AND ${permitted}`,String(job.item),Number(job.updated)).first();
    return {...job,...match};
  }
  const match=await sql(`SELECT i.uid,substr(i.message,1,800) text FROM interactions i JOIN works w ON w.id=i.target
    WHERE w.id=? AND i.id=? AND i.kind='comment' AND ${permitted}`,String(job.item),String(job.comment)).first();
  return {...job,...match};
}

export async function readGuardianCoverage(sql:Sql,ctx:string,args:readonly string[],hour:number){
  const {results}=await sql(`${ctx} SELECT kind,SUM(checked) checked,SUM(retrying) retrying,
    SUM(missed) missed,SUM(limited) limited FROM actor CROSS JOIN guardian_coverage
    WHERE hour BETWEEN ? AND ? GROUP BY kind`,...args,hour-23,hour).run() as {results:unknown[]};
  const waiting=await sql(`${ctx} SELECT COUNT(*) total, SUM(CASE WHEN due<=unixepoch() THEN 1 ELSE 0 END) due
    FROM actor CROSS JOIN guardian_retry WHERE expires>unixepoch()`,...args).first();
  return {rows:results,backlog:Number(waiting?.total??0),due:Number(waiting?.due??0)};
}
