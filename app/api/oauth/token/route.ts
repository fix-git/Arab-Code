import { NextRequest } from "next/server";
import OAuth from "@node-oauth/oauth2-server";
import { json, throttle } from "../../../../lib/auth/session";
import { callbackURL, oauthCredential, oauthEnabled, oauthServer, readOAuthBody } from "../../../../lib/auth/oauth-provider";
export const runtime="nodejs";
export async function POST(req:NextRequest){
 if(!oauthEnabled())return json({error:"not_found"},404);
 try {
  const raw=await readOAuthBody(req,"application/x-www-form-urlencoded");
  if(raw===null)return json({error:"invalid_request"},400);
  const params=new URLSearchParams(raw);
  if([...params.keys()].some(k=>params.getAll(k).length!==1))return json({error:"invalid_request"},400);
  // The authorization code fixes the scope. The exchange cannot renegotiate it.
  if(params.has("scope"))return json({error:"invalid_scope"},400);
  if(params.get("grant_type")!=="authorization_code")return json({error:"unsupported_grant_type"},400);
  if(!oauthCredential.test(params.get("code")??"") || !/^[A-Za-z0-9._~-]{43,128}$/.test(params.get("code_verifier")??"") || !callbackURL(params.get("redirect_uri")??""))
    return json({error:"invalid_request"},400);
  const authorization=req.headers.get("authorization");
  if(authorization && (authorization.length>512 || params.has("client_secret") || params.has("client_id")))return json({error:"invalid_request"},400);
  if(await throttle(req,"oauth-token",100))return json({error:"rate_limited"},429);
  const headers:Record<string,string>={"content-type":"application/x-www-form-urlencoded","content-length":String(Buffer.byteLength(raw))};
  if(authorization)headers.authorization=authorization;
  const request=new OAuth.Request({headers,method:"POST",query:{},body:Object.fromEntries(params)});
  const response=new OAuth.Response();
  const token=await oauthServer().token(request,response);
  return json({access_token:token.accessToken,token_type:"Bearer",expires_in:900,scope:token.scope?.join(" ")});
 } catch(e) {
  const kind=e instanceof Error?e.name:"";
  if(kind==="invalid_client")return json({error:kind},401,{"WWW-Authenticate":'Basic realm="Arab Code OAuth"'});
  if(["invalid_grant","invalid_request","invalid_scope","unauthorized_client"].includes(kind))return json({error:kind},400);
  return json({error:"temporarily_unavailable"},503);
 }
}
