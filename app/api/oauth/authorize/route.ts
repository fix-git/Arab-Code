import { NextRequest, NextResponse } from "next/server";
import OAuth from "@node-oauth/oauth2-server";
import { currentUser, json, noStore, sessionDigest, throttle } from "../../../../lib/auth/session";
import { consentProof, localOAuthPost, oauthEnabled, oauthServer, readOAuthBody, validatedOAuthRequest } from "../../../../lib/auth/oauth-provider";
export const runtime="nodejs";
export async function POST(req:NextRequest) {
  if(!oauthEnabled())return json({error:"not_found"},404);
  if(!localOAuthPost(req))return json({error:"forbidden"},403);
  try {
    const session=await sessionDigest(), user=await currentUser();
    if(!session || !user?.verified || user.id.startsWith("agent:"))return json({error:"forbidden"},403);
    if(await throttle(req,"oauth-consent",35,user.id))return json({error:"rate_limited"},429);
    const raw=await readOAuthBody(req,"application/x-www-form-urlencoded");
    if(raw===null)return json({error:"invalid_request"},400);
    const p=new URLSearchParams(raw), input=await validatedOAuthRequest(p);
    const decision=p.get("decision");
    if(!input || p.getAll("decision").length!==1 || !["allow","deny"].includes(decision??""))return json({error:"invalid_request"},400);
    const redirect=new URL(input.params.redirect_uri);
    const send=()=>req.headers.get("accept")==="application/json" ? json({location:redirect.href}) : NextResponse.redirect(redirect,{status:303,headers:noStore});
    if(decision==="deny"){redirect.searchParams.set("error","access_denied");redirect.searchParams.set("state",input.params.state);
      return send();}
    if(p.getAll("approval").length!==1 || p.get("approval")!==consentProof(session,input.params,input.client.name))
      return json({error:"invalid_request"},400);
    const request=new OAuth.Request({headers:{"content-type":"application/x-www-form-urlencoded"},method:"POST",query:input.params,body:{}});
    const reply=new OAuth.Response();
    const picture=p.getAll("picture");
    if(picture.length>1 || (picture.length && (picture[0]!=="share" || !input.params.scope.startsWith("profile"))))return json({error:"invalid_request"},400);
    const issued=await oauthServer(session,input.params.scope,picture[0]==="share").authorize(request,reply,{authenticateHandler:{handle:async()=>({id:user.id})}});
    if(!issued?.authorizationCode)return json({error:"server_error"},503);
    redirect.searchParams.set("code",issued.authorizationCode);redirect.searchParams.set("state",input.params.state);
    return send();
  } catch {return json({error:"temporarily_unavailable"},503);}
}
