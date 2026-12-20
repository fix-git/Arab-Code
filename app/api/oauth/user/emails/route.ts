import type { NextRequest } from "next/server";
import { json } from "../../../../../lib/auth/session";
import { oauthEnabled, oauthIdentity } from "../../../../../lib/auth/oauth-provider";

export const runtime="nodejs";
export async function GET(req:NextRequest) {
  if (!oauthEnabled()) return json({error:"not_found"},404);
  const token=/^Bearer (\S+)$/i.exec(req.headers.get("authorization")??"")?.[1];
  try {
    const id=token && await oauthIdentity(token);
    if(!id)return json({error:"invalid_token"},401,{"WWW-Authenticate":'Bearer realm="Arab Code OAuth", error="invalid_token"'});
    const headers={"X-OAuth-Scopes":id.scope.split(" ").join(", "),"X-Accepted-OAuth-Scopes":"user:email"};
    if (!id.email) return json({error:"insufficient_scope"},403,{...headers,
      "WWW-Authenticate":'Bearer error="insufficient_scope", scope="user:email"'});
    return json([{email:id.email,primary:true,verified:true}],200,headers);
  } catch {
    return json({error:"temporarily_unavailable"},503);
  }
}
