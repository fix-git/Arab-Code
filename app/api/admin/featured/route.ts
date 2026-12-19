import type {NextRequest} from "next/server";
import {adminGate} from "../../../../lib/auth/admin";
import {json,origin} from "../../../../lib/auth/session";
import {store} from "../../../../lib/auth/store";
import {parseFeatured} from "../../../../lib/featured-works";
export async function GET(req:NextRequest) {
  const term=(req.nextUrl.searchParams.get("q")??"").trim().replace(/^@/,"").toLowerCase();
  if(term.length>80||/\p{Cc}/u.test(term))return json({error:"invalid"},400);
  try {
    const {ctx,limited}=await adminGate(req);
    if(limited)return json({error:"limit"},429);
    const found=ctx&&await store({op:"featuredAdmin",...ctx,term});
    return found?json(found):json({error:"forbidden"},403);
  } catch {return json({error:"service"},503);}
}
export async function PATCH(req:NextRequest) {
  if(req.headers.get("origin")!==(process.env.VERCEL?origin:req.nextUrl.origin)||
     req.headers.get("content-type")?.split(";")[0]!=="application/json"||
     (req.headers.has("sec-fetch-site")&&req.headers.get("sec-fetch-site")!=="same-origin"))return json({error:"origin"},403);
  try {
    const {ctx,limited}=await adminGate(req,"admin-write");
    if(limited)return json({error:"limit"},429);
    if(!ctx)return json({error:"forbidden"},403);
    const reader=req.body?.getReader();
    if(!reader||Number(req.headers.get("content-length"))>1024)return json({error:"size"},413);
    let length=0;const parts:Uint8Array[]=[];
    for(;;){
      const {value,done}=await reader.read();if(done)break;
      length+=value.length;if(length>1024){await reader.cancel();return json({error:"size"},413);}parts.push(value);
    }
    const patch=parseFeatured(JSON.parse(Buffer.concat(parts).toString("utf8")));
    if(!patch)return json({error:"invalid"},400);
    const result=await store<{ok:true}|{error:string}|null>({op:"featuredWrite",...ctx,patch});
    return !result?json({error:"forbidden"},403):"ok" in result?json(result):json(result,result.error==="missing"?404:result.error==="invalid"?400:409);
  } catch(e){return e instanceof SyntaxError?json({error:"invalid"},400):json({error:"service"},503);}
}
