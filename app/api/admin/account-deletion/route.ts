import type { NextRequest } from "next/server";
import { adminGate } from "../../../../lib/auth/admin";
import { open, seal } from "../../../../lib/auth/crypto";
import { json, origin } from "../../../../lib/auth/session";
import { store } from "../../../../lib/auth/store";
import { drainImages } from "../../../../lib/profile-images";
import { after } from "next/server";

const handlePattern = /^[a-z][a-z0-9_-]{2,23}$/;
const purpose = "admin-account-deletion";
type Plan = { uid: string; count: number };
type Proof = { uid: string; handle: string; by: string; expires: number };

async function handleRequest(req: NextRequest, deleting: boolean) {
  const site = process.env.VERCEL ? origin : req.nextUrl.origin;
  if (req.headers.get("origin") !== site ||
      (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin"))
    return json({error:"origin"},403);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return json({error:"invalid"},400);
  try {
    const {ctx,limited}=await adminGate(req,deleting?"admin-write":"admin");
    if (limited) return json({error:"limit"},429);
    if (!ctx) return json({error:"forbidden"},403);
    const reader=req.body?.getReader();
    if (!reader || Number(req.headers.get("content-length"))>1536) return json({error:"size"},413);
    const bytes:Uint8Array[]=[];
    let length=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      if ((length+=value.length)>1536) {await reader.cancel();return json({error:"size"},413);}
      bytes.push(value);
    }
    const input:unknown=JSON.parse(Buffer.concat(bytes).toString("utf8"));
    if (!input || typeof input!=="object" || Array.isArray(input) || !("handle" in input) ||
      typeof input.handle!=="string" || !handlePattern.test(input.handle) ||
      Object.keys(input).length!==(deleting?3:1)) return json({error:"invalid"},400);
    const {handle}=input;
    if (!deleting) {
      const result=await store<Plan|null>({op:"accountDeletionPlan",...ctx,handle});
      if (!result) return json({error:"forbidden"},403);
      const proof=seal(purpose,{by:ctx.hash,uid:result.uid,handle,expires:Date.now()+120_000} satisfies Proof);
      return json({count:result.count,proof});
    }
    if (!("proof" in input) || typeof input.proof!=="string" || !/^[\w-]{40,1000}$/.test(input.proof) ||
        !("confirmation" in input) || input.confirmation!=="@"+handle) return json({error:"invalid"},400);
    let proof:Proof;
    try {proof=open<Proof>(purpose,input.proof);} catch {return json({error:"stale"},409);}
    if (proof.by!==ctx.hash || proof.handle!==handle || !proof.uid || proof.expires<=Date.now())
      return json({error:"stale"},409);
    const result=await store<{ok?:boolean;error?:string}>({op:"accountDelete",...ctx,handle,uid:proof.uid});
    if (!result?.ok) return json({error:result?.error??"forbidden"},result?.error==="busy"?409:403);
    // D1 revokes sessions and unlists media immediately. Stored bytes are
    // removed here if available; a durable queue remains on host failure.
    after(async()=>{try {await drainImages();} catch {console.warn("Account media cleanup pending");}});
    return json({ok:true});
  } catch(error) {
    return error instanceof SyntaxError?json({error:"invalid"},400):json({error:"service"},503);
  }
}

export const POST=(req:NextRequest)=>handleRequest(req,false);
export const DELETE=(req:NextRequest)=>handleRequest(req,true);
