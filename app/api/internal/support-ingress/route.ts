import { seal } from "../../../../lib/auth/crypto";
import { json } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import { parseSupportMessage, supportBody, validIngressSignature } from "../../../../lib/auth/support-mail";
import { supportId } from "../../../../lib/support-mail";

export async function POST(req:Request) {
  const key=process.env.SUPPORT_INGRESS_KEY??"";
  if(!supportId.test(key))return json({error:"unavailable"},503);
  try {
    if(!supportId.test(req.headers.get("x-support-signature")??""))return json({error:"forbidden"},403);
    const raw=await supportBody(req);
    if(!raw)return json({error:"payload"},413);
    if(!validIngressSignature(req,raw,key))return json({error:"forbidden"},403);
    const parsed=parseSupportMessage(raw);
    if(!parsed)return json({error:"invalid"},400);
    const {id,from,subject,message,truncated}=parsed;
    const outcome=await store<{ok:true}|null>({op:"supportIngest",id,
      summaryBox:seal("support-summary:"+id,{from,subject}),
      messageBox:seal("support-message:"+id,{message,truncated})});
    return outcome ? json({ok:true},202) : json({error:"unavailable"},503);
  } catch(error) {
    return error instanceof SyntaxError?json({error:"invalid"},400):json({error:"unavailable"},503);
  }
}
