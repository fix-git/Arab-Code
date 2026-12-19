import { NextRequest } from "next/server";
import { json } from "../../../../lib/auth/session";
import { oauthEnabled, oauthIdentity } from "../../../../lib/auth/oauth-provider";
export const runtime="nodejs";
export async function GET(req:NextRequest){
 if(!oauthEnabled())return json({error:"not_found"},404);
 const token=/^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.get("authorization")??"")?.[1];
 try{
  const id=token && await oauthIdentity(token);
  if(!id)return json({error:"invalid_token"},401,{"WWW-Authenticate":'Bearer realm="Arab Code OAuth", error="invalid_token"'});
  return json({id:id.subject,name:id.name,username:id.handle});
 }catch{return json({error:"temporarily_unavailable"},503);}
}
