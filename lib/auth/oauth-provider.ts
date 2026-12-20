import "server-only";
import OAuth from "@node-oauth/oauth2-server";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { digest, index, open, random } from "./crypto";
import { origin } from "./session";
import { store } from "./store";
export const oauthEnabled = () => process.env.ARAB_OAUTH_PROVIDER === "1";
export const key = /^[A-Za-z0-9_-]{43}$/;
// Older picture-only approvals used a prefix. New permissions live on the code and token.
const pictureTag = "pic.";
export const oauthCredential = /^(?:pic\.)?[A-Za-z0-9_-]{43}$/;
const statePattern = /^[\x21-\x7e]{16,240}$/;
const scopes = ["profile","profile user:email","read:user","read:user user:email","user:email"] as const;
type Scope = typeof scopes[number];
function parseScope(value:string):Scope|undefined {
  const normalized=value.split(" ").sort().join(" ");
  return scopes.find(scope=>scope===normalized);
}
export function permissions(scope:Scope) {
  const names=scope.split(" ");
  return {email:names.includes("user:email"),profile:scope!=="user:email",picture:names.includes("read:user")};
}
export const callbackURL = (value: string) => {
  if (!value || value.length > 512 || !/^[\x21-\x7e]+$/.test(value) || value.includes("#") || value.includes("\\")) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.origin===origin ||
        !url.hostname.includes(".") || /^\d+(\.\d+){3}$/.test(url.hostname) ||
        url.hostname.endsWith(".localhost") || url.hostname.endsWith(".local") ||
        ["code","state","error","error_description"].some(k=>url.searchParams.has(k))) return null;
    return url.href===value ? url : null;
  } catch {return null;}
};
export function appName(value:string) {
  const name=value.trim().normalize("NFKC");
  return name.length>=2 && name.length<=64 && /^[\p{L}\p{M}\p{N} ._+-]+$/u.test(name) &&
    !/(arab[\s_.+-]*code|عرب[\s_.+-]*كود)/iu.test(name) ? name : null;
}
export function appHomepage(value:unknown):string|null {
 if(value===undefined || value==="")return "";
 if(typeof value!=="string" || value.length>512 || !/^[\x21-\x7e]+$/.test(value) || value.includes("\\"))return null;
 try {
  const url=new URL(value);
  return url.protocol==="https:" && !url.username && !url.password && !url.port && !url.hash &&
   url.hostname.includes(".") && !/^\d+(\.\d+){3}$/.test(url.hostname) &&
   !url.hostname.endsWith(".localhost") && !url.hostname.endsWith(".local") && url.href.length<=512 ? url.href : null;
 } catch {return null;}
}
export function appDescription(value:unknown):string|null {
 if(value===undefined || value==="")return "";
 if(typeof value!=="string" || value.length>320 || /[\p{Cc}\p{Cf}]/u.test(value.replace(/[\t\r\n]/g," ")))return null;
 return value.trim();
}
type Row = {id:string; name:string; redirect_uri:string; secret_hash:string; logo:string|null; logo_color:string|null; homepage:string;description:string;show_details:number;
  created_at:number;owner_handle:string|null;owner_name:string|null;active_users:number|null};
export const getOAuthClient = (client:string,review=false) => key.test(client)
  ? store<Row|null>({op:"oauthClient",client,review}) : Promise.resolve(null);
type Inputs = { client_id:string;redirect_uri:string;response_type:"code";scope:Scope;state:string;code_challenge:string;code_challenge_method:"S256" };
export function authorizeInputs(p:URLSearchParams):Inputs|null {
  const names=["client_id","redirect_uri","response_type","scope","state","code_challenge","code_challenge_method"] as const;
  if(names.some(n=>p.getAll(n).length!==1))return null;
  const v=Object.fromEntries(names.map(n=>[n,p.get(n)!])) as Inputs;
  const scope=parseScope(v.scope);
  if(!scope)return null;
  v.scope=scope;
  return key.test(v.client_id) && !!callbackURL(v.redirect_uri) && v.response_type==="code" &&
    statePattern.test(v.state) && key.test(v.code_challenge) && v.code_challenge_method==="S256" ? v : null;
}
// Bind the form to the account, app and permissions the user saw.
export function consentProof(session:string,params:Inputs,name:string) {
  return index("oauth-consent",JSON.stringify([session,params,name]));
}
export async function validatedOAuthRequest(p:URLSearchParams,review=false) {
  const params=authorizeInputs(p);
  if(!params)return null;
  const client=await getOAuthClient(params.client_id,review);
  if(!client?.created_at)return null; // Require the scope-aware Worker before accepting requests.
  return client.redirect_uri===params.redirect_uri ? {params,client}:null;
}
export function localOAuthPost(req:NextRequest) {
  return req.headers.get("origin") === (process.env.VERCEL ? origin : req.nextUrl.origin) &&
    (!req.headers.has("sec-fetch-site") || req.headers.get("sec-fetch-site")==="same-origin");
}
export async function readOAuthBody(req:NextRequest,mime:string,max=4096) {
  if(req.headers.get("content-type")?.split(";")[0]!==mime || !req.body || Number(req.headers.get("content-length"))>max)return null;
  const reader=req.body.getReader(); const data:Uint8Array[]=[]; let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
    if(size>max){await reader.cancel();return null;}data.push(value);}
  return Buffer.concat(data).toString("utf8");
}
type CodeRow={scope:string;share_picture:number;client_id:string;uid:string;epoch:string;challenge:string;redirect_uri:string;expires_at:number};
const clientInfo=(row:Row):OAuth.Client=>({id:row.id,grants:["authorization_code"],redirectUris:[row.redirect_uri]});
const seconds=(d:Date)=>Math.floor(d.getTime()/1000);
export function oauthServer(session?:string, approved?:Scope, sharePicture=false) {
 const model: OAuth.AuthorizationCodeModel={
  async getClient(id,secret) {
    if(!session && (typeof secret!=="string" || !key.test(secret)))return false;
    const row=await getOAuthClient(id);
    if(!row)return null;
    if(secret!=null && (!key.test(secret) || !key.test(row.secret_hash) ||
      !timingSafeEqual(Buffer.from(digest(secret)),Buffer.from(row.secret_hash))))return null;
    return clientInfo(row);
  },
  async validateScope(user,_client,wanted){
    // The library revalidates during exchange. Only the stored code supplies
    // the approved scope at that point, never fields from the token request.
    const expected=session ? approved : user.approved;
    return wanted?.length && wanted.join(" ")===expected ? wanted : false;
  },
  async generateAuthorizationCode(){return random();},
  async generateAccessToken(){return random();},
  async saveAuthorizationCode(code,client,user) {
    if(!session || !approved || !code.codeChallenge || code.codeChallengeMethod!=="S256")return false;
    const ok=await store({op:"oauthSaveCode",session,scope:approved,sharePicture,client:client.id,redirect:code.redirectUri,hash:digest(code.authorizationCode),
      subject:random(),epoch:random(),challenge:code.codeChallenge,expires:seconds(code.expiresAt)});
    return ok ? {...code,client,user}:false;
  },
  async getAuthorizationCode(code){
    if(!oauthCredential.test(code))return false;
    const row=await store<CodeRow|null>({op:"oauthCode",hash:digest(code)});
    if(!row)return false;
    const scope=parseScope(row.scope);
    if(!scope)return false;
    return {authorizationCode:code,expiresAt:new Date(row.expires_at*1000),redirectUri:row.redirect_uri,scope:scope.split(" "),
      client:{id:row.client_id,grants:["authorization_code"],redirectUris:[row.redirect_uri]},
      user:{id:row.uid,epoch:row.epoch,approved:scope,sharePicture:!!row.share_picture||code.startsWith(pictureTag)},codeChallenge:row.challenge,codeChallengeMethod:"S256"};
  },
  async revokeAuthorizationCode(code){return !!(await store({op:"oauthConsumeCode",hash:digest(code.authorizationCode)}));},
  async saveToken(token,client,user){
    if(!token.accessTokenExpiresAt)return false; // Intentionally do not persist or return the library-generated refresh token.
    const scope=parseScope(user.approved);
    if(!scope)return false;
    const ok=await store({op:"oauthSaveToken",scope,sharePicture:user.sharePicture,client:client.id,uid:user.id,epoch:user.epoch,hash:digest(token.accessToken),expires:seconds(token.accessTokenExpiresAt)});
    return ok?{accessToken:token.accessToken,accessTokenExpiresAt:token.accessTokenExpiresAt,scope:scope.split(" "),client,user}:false;
  },
  async getAccessToken(){return false;}, // userinfo uses the revocable, scoped D1 lookup below.
 };
 return new OAuth({model,allowEmptyState:false,authorizationCodeLifetime:180,accessTokenLifetime:900,requirePKCE:true});
}
export async function oauthIdentity(token:string){
  if (!oauthCredential.test(token)) return null;
  const row = await store<{subject:string;name:string;handle:string;avatar:string|null;
    email_box:string|null;scope:string;share_picture:number}|null>({op:"oauthIdentity",hash:digest(token)});
  if(!row)return null;
  const scope=parseScope(row.scope);
  if(!scope)return null;
  const rights=permissions(scope);
  // The Worker has already checked verification, grant epoch, expiry and revocation.
  const email=rights.email && row.email_box ? open<{email:string}>("profile",row.email_box).email : undefined;
  if(rights.email && !email)throw Error("Verified email unavailable");
  return {
    subject:row.subject, scope, email,
    name:rights.profile ? row.name : undefined,
    handle:rights.profile ? row.handle : undefined,
    avatar:rights.profile && (rights.picture || row.share_picture || token.startsWith(pictureTag)) ? row.avatar : undefined,
  };
}
