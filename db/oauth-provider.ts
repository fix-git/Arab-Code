import { oauthAppLimit } from "../lib/oauth-app-media.ts";
type Row = Record<string,unknown>;
type Statement = { bind(...args:(string|number|null)[]):Statement; first(): Promise<Row|null>; run(): Promise<unknown> };
type Permission = { scope?:string; sharePicture?:boolean };
type SQL = (query:string,...args:(string|number|null)[])=>Statement;
export type OAuthProviderCommand =
 | {op:"oauthApps";session:string}
 | {op:"oauthCreate"|"oauthCreateV2";session:string;id:string;name:string;redirect:string;secret:string;homepage?:string;description?:string}
 | {op:"oauthUpdateApp";session:string;client:string;name:string;redirect:string;homepage:string;description:string}
 | {op:"oauthPresentation";session:string;client:string;show:number}
 | {op:"oauthDelete"|"oauthRevokeGrant";session:string;client:string}
 | {op:"oauthClient";client:string;review?:boolean}
 | {op:"oauthOwnsApp";session:string;client:string}
 | {op:"oauthSetLogo";session:string;client:string;image:string|null;color?:string|null}
 | {op:"oauthLogoColor";session:string;client:string;color:string}
 | {op:"oauthLogoExists";image:string}
 | Permission & {op:"oauthSaveCode";session:string;client:string;redirect:string;hash:string;subject:string;epoch:string;challenge:string;expires:number}
 | {op:"oauthCode"|"oauthConsumeCode"|"oauthIdentity";hash:string}
 | Permission & {op:"oauthSaveToken";hash:string;client:string;uid:string;epoch:string;expires:number};
const allowed = (uid:string) => `NOT EXISTS(SELECT 1 FROM account_bans b WHERE b.uid=${uid} AND (b.until_ms=0 OR b.until_ms>unixepoch()*1000))`;
const account = `SELECT u.id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>unixepoch() AND u.email_verified=1 AND u.id NOT LIKE 'agent:%' AND ${allowed("u.id")}`;
const grantOK = `g.active=1 AND u.email_verified=1 AND ${allowed("u.id")} AND ${allowed("c.owner_uid")}`;
export async function oauthStore(sql:SQL,batch:(s:Statement[])=>Promise<unknown>,cmd:OAuthProviderCommand):Promise<unknown>{
 switch(cmd.op){
  case "oauthApps": {
   const row=await sql(`WITH me AS (${account}) SELECT
   (SELECT json_group_array(json(x)) FROM (SELECT json_object('id',id,'name',name,'redirect',redirect_uri,'logo',l.image_id,'logoColor',l.color,'homepage',homepage,'description',description,'showDetails',show_details,'createdAt',created_at) x FROM oauth_clients LEFT JOIN oauth_app_logos l ON l.client_id=id WHERE owner_uid=me.id ORDER BY created_at DESC)) own,
   (SELECT json_group_array(json(x)) FROM (SELECT json_object('id',c.id,'name',c.name,'redirect',c.redirect_uri,'logo',l.image_id,'logoColor',l.color) x FROM oauth_grants g JOIN oauth_clients c ON c.id=g.client_id LEFT JOIN oauth_app_logos l ON l.client_id=c.id WHERE g.uid=me.id AND g.active=1 ORDER BY g.granted_at DESC)) approved FROM me`,cmd.session).first();
   return row?{own:JSON.parse(String(row.own)),approved:JSON.parse(String(row.approved))}:null;
  }
  case "oauthCreate": case "oauthCreateV2": {
   // Keep the duplicate check and insert in one write statement. Existing
   // duplicates are deliberately preserved: either client may be in use.
   const created=await sql(`WITH me AS (${account}) INSERT INTO oauth_clients(id,owner_uid,name,redirect_uri,secret_hash,homepage,description)
    SELECT ?,id,?,?,?,?,? FROM me WHERE (SELECT count(*) FROM oauth_clients WHERE owner_uid=me.id)<${oauthAppLimit}
    AND NOT EXISTS(SELECT 1 FROM oauth_clients WHERE owner_uid=me.id AND name=? COLLATE NOCASE AND redirect_uri=?)
    RETURNING id`,cmd.session,cmd.id,cmd.name,cmd.redirect,cmd.secret,cmd.homepage??"",cmd.description??"",cmd.name,cmd.redirect).first();
   if(created || cmd.op==="oauthCreate")return created;
   return sql(`SELECT 1 duplicate FROM oauth_clients WHERE owner_uid=(${account}) AND name=? COLLATE NOCASE AND redirect_uri=? LIMIT 1`,
     cmd.session,cmd.name,cmd.redirect).first();
  }
  case "oauthUpdateApp": {
   const changed=await sql(`UPDATE oauth_clients SET name=?,redirect_uri=?,homepage=?,description=?
    WHERE id=? AND owner_uid=(${account}) AND ((oauth_clients.name=? COLLATE NOCASE AND oauth_clients.redirect_uri=?) OR NOT EXISTS (
      SELECT 1 FROM oauth_clients other WHERE other.owner_uid=oauth_clients.owner_uid
      AND other.id<>oauth_clients.id AND other.name=? COLLATE NOCASE AND other.redirect_uri=?
    )) RETURNING id`,cmd.name,cmd.redirect,cmd.homepage,cmd.description,cmd.client,cmd.session,cmd.name,cmd.redirect,cmd.name,cmd.redirect).first();
   if(changed)return changed;
   return sql(`SELECT 1 duplicate FROM oauth_clients self JOIN oauth_clients other ON other.owner_uid=self.owner_uid
    WHERE self.id=? AND self.owner_uid=(${account}) AND other.id<>self.id AND other.name=? COLLATE NOCASE AND other.redirect_uri=? LIMIT 1`,
    cmd.client,cmd.session,cmd.name,cmd.redirect).first();
  }
  case "oauthPresentation":
   return sql(`UPDATE oauth_clients SET show_details=? WHERE id=? AND owner_uid=(${account}) RETURNING id`,cmd.show,cmd.client,cmd.session).first();
  case "oauthDelete":
   return sql(`DELETE FROM oauth_clients WHERE id=? AND owner_uid=(${account}) RETURNING id`,cmd.client,cmd.session).first();
  case "oauthRevokeGrant":
   return sql(`UPDATE oauth_grants SET active=0 WHERE client_id=? AND uid=(${account}) AND active=1 RETURNING client_id`,cmd.client,cmd.session).first();
  case "oauthClient":
   return sql(`SELECT c.id,c.name,c.redirect_uri,c.secret_hash,c.homepage,c.description,c.show_details,
    l.image_id logo,l.color logo_color,c.created_at,owner.handle owner_handle,owner.display_name owner_name,
    CASE WHEN ? THEN (SELECT count(*) FROM oauth_grants g WHERE g.client_id=c.id AND g.active=1) END active_users
    FROM oauth_clients c LEFT JOIN creators owner ON owner.uid=c.owner_uid
    LEFT JOIN oauth_app_logos l ON l.client_id=c.id WHERE c.id=? AND ${allowed("c.owner_uid")}`,cmd.review?1:0,cmd.client).first();
  case "oauthOwnsApp":
   return sql(`SELECT id FROM oauth_clients WHERE id=? AND owner_uid=(${account})`,cmd.client,cmd.session).first();
  case "oauthSetLogo":
   return sql(`INSERT INTO oauth_app_logos(client_id,image_id,color)
    SELECT id,?,COALESCE(?,'') FROM oauth_clients WHERE id=? AND owner_uid=(${account})
    ON CONFLICT(client_id) DO UPDATE SET image_id=excluded.image_id,color=COALESCE(?,oauth_app_logos.color)
    RETURNING image_id,color`,cmd.image,cmd.color??null,cmd.client,cmd.session,cmd.color??null).first();
  case "oauthLogoColor":
   return sql(`UPDATE oauth_app_logos SET color=? WHERE client_id=? AND image_id IS NOT NULL
    AND EXISTS(SELECT 1 FROM oauth_clients WHERE id=oauth_app_logos.client_id AND owner_uid=(${account})) RETURNING color`,
    cmd.color,cmd.client,cmd.session).first();
  case "oauthLogoExists":
   return sql(`SELECT 1 ok FROM oauth_app_logos l JOIN oauth_clients c ON c.id=l.client_id
     WHERE l.image_id=? AND ${allowed("c.owner_uid")}`,cmd.image).first();
  case "oauthSaveCode": {
   const out=await batch([
    sql("DELETE FROM oauth_codes WHERE expires_at<=unixepoch()"),
    sql("DELETE FROM oauth_tokens WHERE expires_at<=unixepoch()"),
    sql(`WITH me AS (${account}) INSERT INTO oauth_grants(client_id,uid,subject,epoch,active,granted_at)
      SELECT c.id,me.id,?,?,1,unixepoch() FROM me JOIN oauth_clients c ON c.id=? AND c.redirect_uri=? AND ${allowed("c.owner_uid")}
      ON CONFLICT(client_id,uid) DO UPDATE SET epoch=CASE WHEN active=0 THEN excluded.epoch ELSE epoch END, active=1, granted_at=unixepoch()`,
      cmd.session,cmd.subject,cmd.epoch,cmd.client,cmd.redirect),
    sql(`WITH me AS (${account}) INSERT INTO oauth_codes(hash,client_id,uid,epoch,challenge,expires_at,scope,share_picture)
      SELECT ?,c.id,me.id,g.epoch,?,?,?,? FROM me JOIN oauth_clients c ON c.id=? AND c.redirect_uri=? AND ${allowed("c.owner_uid")}
      JOIN oauth_grants g ON g.uid=me.id AND g.client_id=c.id AND g.active=1 RETURNING hash`,
      cmd.session,cmd.hash,cmd.challenge,cmd.expires,cmd.scope??"profile",cmd.sharePicture?1:0,cmd.client,cmd.redirect),
   ]) as {results?:Row[]}[];
   return out[3]?.results?.[0]??null;
  }
  case "oauthCode":
   return sql(`SELECT a.client_id,a.uid,a.epoch,a.challenge,a.expires_at,a.scope,a.share_picture,c.redirect_uri FROM oauth_codes a
     JOIN oauth_clients c ON c.id=a.client_id JOIN users u ON u.id=a.uid
     JOIN oauth_grants g ON g.client_id=a.client_id AND g.uid=a.uid AND g.epoch=a.epoch
     WHERE a.hash=? AND a.expires_at>unixepoch() AND ${grantOK}`,cmd.hash).first();
  case "oauthConsumeCode":
   return sql("DELETE FROM oauth_codes WHERE hash=? AND expires_at>unixepoch() RETURNING hash",cmd.hash).first();
  case "oauthSaveToken":
   return sql(`INSERT INTO oauth_tokens(hash,client_id,uid,epoch,expires_at,scope,share_picture)
    SELECT ?,g.client_id,g.uid,g.epoch,?,?,? FROM oauth_grants g JOIN oauth_clients c ON c.id=g.client_id JOIN users u ON u.id=g.uid
    WHERE g.client_id=? AND g.uid=? AND g.epoch=? AND ${grantOK} RETURNING hash`,
    cmd.hash,cmd.expires,cmd.scope??"profile",cmd.sharePicture?1:0,cmd.client,cmd.uid,cmd.epoch).first();
  case "oauthIdentity":
   return sql(`SELECT g.subject,a.scope,a.share_picture,a.expires_at,
    CASE WHEN a.scope IN ('user:email','read:user user:email','profile user:email') THEN u.profile_box END email_box,
    COALESCE(p.handle,'') handle,COALESCE(p.display_name,'') name,photo.url avatar FROM oauth_tokens a
    JOIN oauth_clients c ON c.id=a.client_id JOIN users u ON u.id=a.uid
    JOIN oauth_grants g ON g.client_id=a.client_id AND g.uid=a.uid AND g.epoch=a.epoch
    LEFT JOIN creators p ON p.uid=a.uid
    LEFT JOIN profile_images photo ON photo.uid=a.uid AND photo.slot='avatar'
    WHERE a.hash=? AND a.expires_at>unixepoch() AND ${grantOK}`,cmd.hash).first();
 }
}
