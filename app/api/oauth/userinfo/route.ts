import { NextRequest } from "next/server";
import { json, throttle } from "../../../../lib/auth/session";
import { publicPicture } from "../../../../lib/auth/oauth-profile";
import { oauthEnabled, oauthIdentity } from "../../../../lib/auth/oauth-provider";
export const runtime="nodejs";
export async function GET(req:NextRequest){
 if(!oauthEnabled())return json({error:"not_found"},404);
 const token=/^Bearer (\S+)$/i.exec(req.headers.get("authorization")??"")?.[1];
 try{
  if(await throttle(req,"oauth-userinfo",120))return json({error:"limit"},429);
  const id=token && await oauthIdentity(token);
  if(!id)return json({error:"invalid_token"},401,{"WWW-Authenticate":'Bearer realm="Arab Code OAuth", error="invalid_token"'});
  return json({id:id.subject,name:id.name,username:id.handle,picture:publicPicture(id.avatar),
    email:id.email,email_verified:id.email?true:undefined},200,{"X-OAuth-Scopes":id.scope.split(" ").join(", ")});
 }catch{return json({error:"temporarily_unavailable"},503);}
}
