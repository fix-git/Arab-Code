import "server-only";
import { deliverRecovery } from "./recovery-delivery";
import { randomInt } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { captchaOk } from "./captcha";
import { index, passwordHash } from "./crypto";
import { isWeakPassword } from "./password-policy";
import { json, throttle } from "./session";
import { store } from "./store";
import { accountSender, accountSupport } from "./account-mail";

function readEmail(input:unknown){
  if(typeof input!=="string") return null;
  const value=input.trim().toLowerCase();
  return value.length<=254 && /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u.test(value) ? value : null;
}
const proofFor=(subject:string,code:string)=>index("password-reset:v1",subject+":"+code);
function sendCode(email:string,code:string,en:boolean,key:string) {
  const subject=en?"Arab Code password reset":"إعادة تعيين كلمة مرور Arab Code";
  const intro=en?"Use this code to reset your password:":"استخدم الكود ده عشان تعيّن كلمة مرور جديدة:";
  const info=en?"The code expires in 10 minutes. If you didn’t request a reset, ignore this email. Never share this code.":"الكود صالح لمدة ١٠ دقايق. لو ماطلبتش تغيير كلمة المرور، تجاهل الرسالة. ما تشاركش الكود مع أي حد.";
  const support = accountSupport(en);
  return deliverRecovery(JSON.stringify({
      from:accountSender,to:[email],subject,text:`${intro}\n\n${code}\n\n${info}\n\n${support.text}`,
      html:`<!doctype html><html lang="${en?"en":"ar"}" dir="${en?"ltr":"rtl"}"><body style="background:#f4f4f5;color:#18181b;font-family:Arial,sans-serif;padding:24px"><main style="max-width:480px;margin:auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:28px"><p dir="ltr" style="color:#52525b">Arab Code</p><h1 style="font-size:24px">${subject}</h1><p>${intro}</p><p dir="ltr" style="text-align:center;background:#f4f4f5;border-radius:8px;padding:14px;font-size:27px;font-weight:bold;letter-spacing:.2em">${code}</p><p style="font-size:14px;line-height:1.6">${info}</p>${support.html}</main></body></html>`,
  }), key);
}

function recoveryEvent(outcome: "unavailable" | "not_prepared" | "accepted" | "failed" | "unconfigured",
                       status?: number, attempts?: number) {
  const entry = JSON.stringify({kind:"backend",service:"recovery_email",outcome,status,attempts});
  if (outcome === "accepted" || outcome === "not_prepared") console.info(entry);
  else console.error(entry);
}

export async function requestReset(req:NextRequest,input:Record<string,unknown>){
  const email=readEmail(input.email);
  if(!email)return json({error:"invalid"},400);
  // A failed challenge is reported before any account lookup. Verified
  // requests keep the same opaque response for all addresses.
  if(!await captchaOk(req,input.turnstileToken,"reset_password"))return json({error:"captcha"},400);
  const subject=index("email",email);
  // Apply identical limits before looking up an account, including unknown addresses.
  if (await throttle(req,"reset-request-ip",25) || await throttle(req,"reset-request-mail",3,subject))
    return json({error:"limit"},429);
  const key = process.env.ARAB_RESEND_API_KEY?.trim();
  if (!key && process.env.VERCEL_ENV === "production") {
    recoveryEvent("unconfigured");
    return json({error:"service"},503);
  }
  const en = input.lang === "en";
  after(async () => {
    if (!key) return;
    try {
      const code = String(randomInt(0,100000000)).padStart(8,"0");
      const prepared = await store<{ok:number}|null>({op:"resetPrepare",subject,proof:proofFor(subject,code)});
      if (!prepared?.ok) return recoveryEvent("not_prepared");
      const result = await sendCode(email,code,en,key);
      recoveryEvent(result.accepted ? "accepted" : "failed", result.status, result.attempts);
    } catch {
      recoveryEvent("unavailable");
    }
  });
  return json({ok:true},202,{"Retry-After":"60"});
}

export async function finishReset(req:NextRequest,input:Record<string,unknown>){
  const email=readEmail(input.email);
  const {code,password}=input;
  if(!email||typeof code!=="string"||!/^\d{8}$/.test(code.trim())||
    typeof password!=="string"||password.length>128||Array.from(password).length<15||!password.trim()||
    isWeakPassword(password,email))
    return json({error:"invalid"},400);
  const subject=index("email",email);
  if(await throttle(req,"reset-finish-ip",45)||await throttle(req,"reset-finish-mail",12,subject))
    return json({error:"limit"},429);
  const result=await store<{ok:number}|null>({
    op:"resetConsume",subject,proof:proofFor(subject,code.trim()),password:await passwordHash(password),
  });
  return result?.ok ? json({ok:true}) : json({error:"invalid_code"},400);
}
