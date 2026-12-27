import {createPrivateKey,sign} from "node:crypto";
import type {NextRequest} from "next/server";
import {currentUser,json,origin,throttle} from "../../../lib/auth/session";

export async function POST(req:NextRequest){
 if(req.headers.get("origin")!==(process.env.VERCEL?origin:req.nextUrl.origin)||
    req.headers.get("content-type")?.split(";")[0]!=="application/json")return json(null,403);
 if(Number(req.headers.get("content-length"))>10000)return json(null,413);
 try{
  const {op,ids=[],on,profile=""}=await req.json();
  if(!["stats","view","repost","list"].includes(op)||!Array.isArray(ids)||ids.length>120||
    !ids.every(x=>typeof x==="string"&&/^[\w-]{1,48}$/.test(x))||
    (op==="repost"&&(ids.length!==1||typeof on!=="boolean"))||
    typeof profile!=="string"||! /^[\w-]{0,64}$/.test(profile))return json(null,400);
  const user=await currentUser();
  if(!user&&op!=="stats")return json(null,401);
  if(await throttle(req,"engagement-"+op,op==="repost"?90:600,user?.id))return json(null,429);
  const body=JSON.stringify({op,ids,uid:user?.id||"",on:on===true,profile});
  const time=String(Date.now());
  const key=createPrivateKey({key:Buffer.from(process.env.ARAB_DB_SIGNING_KEY!,"base64"),format:"der",type:"pkcs8"});
  const signature=sign("sha256",Buffer.from("engagement.v1."+time+"."+body),{key,dsaEncoding:"ieee-p1363"}).toString("base64");
  const res=await fetch("https://arab-code-engagement.arab-code-bmg.workers.dev/v1",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(8000),headers:{"content-type":"application/json","x-time":time,"x-signature":signature},body});
  if(!res.ok)return json(null,503);
  return json(await res.json());
 }catch{return json(null,503)}
}
