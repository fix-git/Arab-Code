import type { NextRequest } from "next/server";
import { json, sessionDigest, throttle } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
type Notice={id:number;message:string;created:number};
export async function GET(req:NextRequest) {
  try {
    const hash=await sessionDigest();
    if(!hash) return json({error:"session"},401);
    if(await throttle(req,"notices-read",120,hash)) return json({error:"limit"},429);
    const result=await store<{notices:Notice[]}|null>({op:"moderationNotices",hash});
    return result ? json({notices:result.notices.map(n=>({...n,created:n.created<1e12?n.created*1000:n.created}))}) : json({error:"session"},401);
  } catch {return json({error:"service"},503);}
}
