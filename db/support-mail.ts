import {supportHandle,supportId,supportStatuses,type SupportStatus} from "../lib/support-mail.ts";
type Sql = (statement:string,...params:(string|number|null)[])=>{
  first():Promise<Record<string,unknown>|null>;run():Promise<unknown>;
};
type Guard = {hash:string;ownerKey:string};
export type SupportCommand =
 | {op:"supportIngest";id:string;summaryBox:string;messageBox:string}
 | ({op:"supportInbox";mode:"access"|"list"|"detail"|"status"|"team"|"grant";id?:string;after?:number;
     status?:SupportStatus;staffHandle?:string;enabled?:boolean} & Guard);

export async function supportMail(sql:Sql,cmd:SupportCommand,actorSql:string) {
  if(cmd.op==="supportIngest") {
    if(!supportId.test(cmd.id)||typeof cmd.summaryBox!=="string"||cmd.summaryBox.length>8_000||
       typeof cmd.messageBox!=="string"||cmd.messageBox.length>80_000||
       !/^[a-zA-Z0-9_-]+$/.test(cmd.summaryBox)||!/^[a-zA-Z0-9_-]+$/.test(cmd.messageBox)) return null;
    await sql(`INSERT INTO support_messages(id,summary_box,message_box,received) VALUES(?,?,?,?)
      ON CONFLICT(id) DO NOTHING`,cmd.id,cmd.summaryBox,cmd.messageBox,Date.now()).run();
    return {ok:true};
  }
  if(!supportId.test(cmd.hash)||!supportId.test(cmd.ownerKey))return null;
  const cte=`WITH config AS (SELECT ? owner_key, ? hash), actor AS (${actorSql}), staff AS (
    SELECT actor.id,actor.role FROM actor
    WHERE actor.role='owner' OR EXISTS(SELECT 1 FROM support_staff s WHERE s.uid=actor.id))`;
  const args=[cmd.ownerKey,cmd.hash] as const;
  if(cmd.mode==="access")return sql(`${cte} SELECT 1 AS ok FROM staff`,...args).first();
  if(cmd.mode==="team") {
    if(!await sql(`${cte} SELECT 1 ok FROM staff WHERE role='owner'`,...args).first())return null;
    return sql(`${cte} SELECT c.handle,c.display_name displayName,CASE WHEN s.uid IS NOT NULL THEN 1 ELSE 0 END enabled
      FROM staff CROSS JOIN moderation_access m JOIN users u ON u.id=m.uid JOIN creators c ON c.uid=u.id
      LEFT JOIN support_staff s ON s.uid=u.id WHERE staff.role='owner' AND m.role='moderator'
      AND u.email_verified=1 ORDER BY c.handle LIMIT 100`,...args).run();
  }
  if(cmd.mode==="grant") {
    if(typeof cmd.staffHandle!=="string"||!supportHandle.test(cmd.staffHandle)||typeof cmd.enabled!=="boolean")return null;
    const eligible=`SELECT u.id FROM staff JOIN creators c ON c.handle=? JOIN users u ON u.id=c.uid
       JOIN moderation_access m ON m.uid=u.id WHERE staff.role='owner' AND m.role='moderator'
       AND u.email_verified=1 AND staff.id<>u.id`;
    return cmd.enabled ? sql(`${cte} INSERT INTO support_staff(uid,added)
      SELECT id,? FROM (${eligible}) WHERE 1 ON CONFLICT(uid) DO UPDATE SET added=excluded.added RETURNING 1 ok`,
      ...args,Date.now(),cmd.staffHandle).first() :
      sql(`${cte} DELETE FROM support_staff WHERE uid IN (${eligible}) RETURNING 1 ok`,...args,cmd.staffHandle).first();
  }
  if(cmd.mode==="list") {
    const after=cmd.after??Number.MAX_SAFE_INTEGER;
    if(!Number.isSafeInteger(after)||after<=0)return null;
    if(!await sql(`${cte} SELECT 1 ok FROM staff`,...args).first())return null;
    return sql(`${cte} SELECT seq,support_messages.id,summary_box summaryBox,received,status FROM staff CROSS JOIN support_messages
      WHERE seq<? ORDER BY seq DESC LIMIT 26`,...args,after).run();
  }
  if(typeof cmd.id!=="string"||!supportId.test(cmd.id))return null;
  if(cmd.mode==="detail")return sql(`${cte} SELECT support_messages.id,summary_box summaryBox,message_box messageBox,received,status
    FROM staff CROSS JOIN support_messages WHERE support_messages.id=?`,...args,cmd.id).first();
  if(cmd.mode==="status"&&cmd.status&&supportStatuses.includes(cmd.status))
    return sql(`${cte} UPDATE support_messages SET status=? WHERE id=? AND EXISTS(SELECT 1 FROM staff)
      RETURNING 1 ok`,...args,cmd.status,cmd.id).first();
  return null;
}
