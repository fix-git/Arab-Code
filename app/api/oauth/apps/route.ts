import { drainImages } from "../../../../lib/profile-images";
import { after,NextRequest } from "next/server";
import { currentUser,json,sessionDigest,throttle } from "../../../../lib/auth/session";
import { digest,random } from "../../../../lib/auth/crypto";
import { store } from "../../../../lib/auth/store";
import { appName,callbackURL,key,localOAuthPost,oauthEnabled,readOAuthBody } from "../../../../lib/auth/oauth-provider";
export const runtime="nodejs";
async function account(){
 const session=await sessionDigest(), user=session&&await currentUser();
 return session && user && user.verified && !user.id.startsWith("agent:")?{session,user}:null;
}
export async function GET(){
 if(!oauthEnabled())return json({error:"not_found"},404);
 try{const a=await account();if(!a)return json({error:"forbidden"},403);
  const data=await store({op:"oauthApps",session:a.session});return data?json(data):json({error:"forbidden"},403);
 }catch{return json({error:"temporarily_unavailable"},503);}
}
export async function POST(req:NextRequest){
 if(!oauthEnabled())return json({error:"not_found"},404);
 if(!localOAuthPost(req))return json({error:"forbidden"},403);
 try{
  const a=await account();if(!a)return json({error:"forbidden"},403);
  if(await throttle(req,"oauth-apps",30,a.user.id))return json({error:"rate_limited"},429);
  const raw=await readOAuthBody(req,"application/json");
  if(raw===null)return json({error:"invalid"},400);
  let v;try{v=JSON.parse(raw);}catch{return json({error:"invalid"},400);}
  if(!v || typeof v!=="object")return json({error:"invalid"},400);
  if(v.action==="create"){
   const name=typeof v.name==="string"?appName(v.name):null;
   const redirect=typeof v.redirect==="string"?callbackURL(v.redirect):null;
   if(!name || !redirect)return json({error:"invalid_app"},400);
   const id=random(), secret=random();
   const result=await store<{id?:string;duplicate?:number}|null>({op:"oauthCreateV2",session:a.session,id,name,redirect:redirect.href,secret:digest(secret)});
   if(result?.duplicate===1)return json({error:"duplicate_app"},409);
   return result?.id===id?json({id,secret},201):json({error:"limit_or_forbidden"},409);
  }
  if((v.action==="delete"||v.action==="revoke")&&typeof v.id==="string"&&key.test(v.id)){
   const ok=await store({op:v.action==="delete"?"oauthDelete":"oauthRevokeGrant",session:a.session,client:v.id});
   if(ok && v.action==="delete")after(async()=>{try{await drainImages();}catch{/* Durable cleanup retries. */}});
   return ok?json({ok:true}):json({error:"not_found"},404);
  }
  return json({error:"invalid"},400);
 }catch{return json({error:"temporarily_unavailable"},503);}
}
