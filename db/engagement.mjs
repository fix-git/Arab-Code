// Dedicated D1 module. Accept only signed, domain-separated requests from the app.
const decode=s=>Uint8Array.from(atob(s), c=>c.charCodeAt(0))
const live="w.live=1 AND NOT EXISTS(SELECT 1 FROM work_reviews a WHERE a.item=w.id AND a.state IN ('pending','hidden','deleted'))"
const active="NOT EXISTS(SELECT 1 FROM account_bans b WHERE b.uid=? AND (b.until_ms=0 OR b.until_ms>unixepoch()*1000))"
const fields=`(SELECT COUNT(*) FROM post_views v WHERE v.item=w.id) views,
 (SELECT COUNT(*) FROM post_reposts r WHERE r.item=w.id) reposts,
 EXISTS(SELECT 1 FROM post_reposts r WHERE r.item=w.id AND r.uid=?) reposted`
export async function execute(db,{op,uid,ids,on,profile}){
 const sql=(query,...params)=>db.prepare(query).bind(...params)
 if(op==='list'){
  // Reuse public work fields only. Never include source or private account data.
  return (await sql(`WITH recent AS (
   SELECT r.item,MAX(r.stamp) stamp,c.handle via FROM post_reposts r JOIN creators c ON c.uid=r.uid
   WHERE (?='' OR c.handle=?) AND NOT EXISTS(SELECT 1 FROM account_bans b WHERE b.uid=r.uid AND (b.until_ms=0 OR b.until_ms>unixepoch()*1000))
   GROUP BY r.item ORDER BY stamp DESC LIMIT 50)
   SELECT w.id,w.kind,w.title,w.summary,w.price,w.tech,w.live,w.updated,w.pinned,
    COALESCE(c.handle,'arabcode') handle,COALESCE(w.uid=?,0) mine,
    CASE WHEN w.uid IS NULL THEN 'Arab code' ELSE COALESCE(c.display_name,'') END displayName,
    CASE WHEN w.uid IS NULL THEN COALESCE((SELECT verification FROM official_team_settings WHERE singleton=1),'none')
      ELSE COALESCE((SELECT verification FROM moderation_access WHERE uid=w.uid),'none') END verification,
    (SELECT url FROM profile_images WHERE uid=c.uid AND slot='avatar') avatar,
    (SELECT COUNT(*) FROM interactions WHERE target=w.id AND kind='like') likes,
    (SELECT COUNT(*) FROM interactions WHERE target=w.id AND kind='save') saves,
    (SELECT COUNT(*) FROM interactions WHERE target=w.id AND kind='comment') replies,
    EXISTS(SELECT 1 FROM interactions WHERE target=w.id AND uid=? AND kind='like') liked,
    EXISTS(SELECT 1 FROM interactions WHERE target=w.id AND uid=? AND kind='save') saved,
    recent.via,recent.stamp AS repostTime,${fields}
    FROM recent JOIN works w ON w.id=recent.item LEFT JOIN creators c ON c.uid=w.uid
    WHERE ${live} ORDER BY recent.stamp DESC`,profile,profile,uid,uid,uid,uid).all()).results
 }
 const args=JSON.stringify(ids)
 const batch=[]
 if(op==='view'&&uid)batch.push(sql(`INSERT OR IGNORE INTO post_views(item,viewer,day)
  SELECT w.id,?,unixepoch()/86400 FROM works w WHERE w.id IN (SELECT value FROM json_each(?)) AND ${live} AND ${active}`,uid,args,uid))
 if(op==='repost'&&uid)batch.push(on?
  sql(`INSERT OR IGNORE INTO post_reposts(item,uid,stamp) SELECT w.id,?,? FROM works w WHERE w.id=? AND ${live} AND ${active}`,uid,Date.now(),ids[0],uid):
  sql("DELETE FROM post_reposts WHERE item=? AND uid=?",ids[0],uid))
 batch.push(sql(`SELECT w.id,${fields} FROM works w WHERE w.id IN (SELECT value FROM json_each(?)) AND ${live}`,uid,args))
 return (await db.batch(batch)).at(-1).results
}
export default {
 async fetch(req,env){
  const time=req.headers.get("x-time"),sig=req.headers.get("x-signature")
  if(req.method!=='POST'||new URL(req.url).pathname!=='/v1'||!sig||!/^\d{13}$/.test(time)||Math.abs(Date.now()-Number(time))>30000||!(Number(req.headers.get('content-length'))>0&&Number(req.headers.get('content-length'))<=12000))return new Response(null,{status:403})
  try{
   const body=await req.text()
   const key=await crypto.subtle.importKey('spki',decode(env.VERIFY_KEY),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
   if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(sig),new TextEncoder().encode('engagement.v1.'+time+'.'+body)))return new Response(null,{status:403})
   return Response.json(await execute(env.DB,JSON.parse(body)),{headers:{'cache-control':'no-store'}})
  }catch{return new Response(null,{status:503})}
 }
}
