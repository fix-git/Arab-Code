import "server-only";
import { supportAddress } from "../support-mail.ts";

export const accountSender = "Arab Code <accounts@mail.arabcode.bmg-inc.web.id>";

export function accountSupport(en: boolean) {
  const title = en
    ? "This address does not accept replies. For help, send a new email to"
    : "هذا العنوان لا يستقبل الردود. للمساعدة، أرسل رسالة جديدة إلى";
  return {
    text: `${title} ${supportAddress}.`,
    html: `<p style="font-size:14px;line-height:1.6;border-top:1px solid #e4e4e7;padding-top:16px">${title} <a dir="ltr" href="mailto:${supportAddress}">${supportAddress}</a>.</p>`,
  };
}

// Inline styles and presentation tables keep the two layouts usable in mail
// clients with no external fonts, images or embedded CSS.
const accent = "#cc785c";
const brand = '<span dir="ltr" style="white-space:nowrap">Arab Code</span>';
type Content = {
  category: string; title: string; description: string; action: string;
  validity: string; safety: string; preview: string;
};

function layout(en: boolean, copy: Content) {
  const dir = en ? "ltr" : "rtl";
  return `<!doctype html>
<html lang="${en ? "en" : "ar"}" dir="${dir}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<title>${copy.category} | Arab Code</title>
</head>
<body style="margin:0;padding:0;background-color:#131313;color:#f7f6f4">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${copy.preview}</div>
<table role="presentation" width="100%" bgcolor="#131313" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" style="padding:0 22px">
<table role="presentation" width="100%" dir="${dir}" border="0" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:Tahoma,Arial,'Noto Sans Arabic',sans-serif">
<tr><td align="${en ? "left" : "right"}" dir="ltr" style="padding:34px 0 22px;border-bottom:1px solid #383633;font-family:Arial,sans-serif;font-size:24px;font-weight:700;letter-spacing:-.7px;color:#faf9f6">Arab <span style="color:${accent}">Code</span></td></tr>
<tr><td align="center" style="padding:33px 0 0">
<p style="margin:0 0 13px;color:#b7b3b0;font-size:15px;font-weight:bold;line-height:1.7">${copy.category}</p>
<h1 style="margin:0;font-size:33px;line-height:1.45;letter-spacing:${en?"-0.7px":"normal"};color:#faf9f6;font-weight:bold">${copy.title}<br><span style="color:${accent};font-family:Arial,sans-serif;font-size:38px;letter-spacing:-1.1px">${brand}</span></h1>
<p style="color:#c6c2c0;font-size:17px;line-height:1.9;max-width:390px;margin:18px auto 26px">${copy.description}</p>
${copy.action}
<p style="margin:16px 0 32px;color:#b9b5b2;font-size:14px;line-height:1.8">${copy.validity}</p>
</td></tr>
<tr><td align="center" style="border-top:1px solid #383633;padding:22px 0 32px;color:#afaba8;font-size:13px;line-height:1.9">
<p style="margin:0 0 12px">${copy.safety}</p>
${en ? "Please don’t reply. For help, email" : "للمساعدة، ابعت لنا رسالة جديدة على"}<br>
<a href="mailto:${supportAddress}" dir="ltr" style="color:#df957b;font-family:Arial,sans-serif;text-decoration:underline;overflow-wrap:anywhere">${supportAddress}</a>
</td></tr>
</table></td></tr></table></body></html>`;
}

export function activationMail(url: string, en: boolean) {
  const subject = en ? "Activate your Arab Code account" : "تفعيل حسابك على Arab Code";
  const label = en ? "Confirm email" : "تأكيد البريد الإلكتروني";
  const description = en
    ? "Confirm your email, then enter the password you chose to finish creating your account."
    : "أكّد بريدك الإلكتروني، وبعدها اكتب كلمة المرور اللي اخترتها عشان تكمّل إنشاء حسابك.";
  const validity = en ? "This link is valid for 30 minutes." : "الرابط صالح لمدة ٣٠ دقيقة.";
  const safety = en ? "If you didn’t sign up for Arab Code, ignore this email." : "لو ما طلبتش إنشاء حساب على عرب كود، تجاهل الرسالة دي.";
  const href = url.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return {
    subject,
    text: [en ? "Welcome to Arab Code" : "مرحبًا بك في عرب كود", description, label + "\n" + url, validity, safety, accountSupport(en).text].join("\n\n"),
    html: layout(en, {
      category: en ? "Account setup" : "إعداد حسابك",
      title: en ? "Welcome to" : "مرحبًا بك في",
      description, validity, safety, preview: description,
      action: `<table role="presentation" align="center" border="0" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr>
<td align="center" bgcolor="${accent}" style="border-radius:40px;mso-padding-alt:13px 30px;background-color:${accent}">
<a href="${href}" style="display:inline-block;padding:13px 30px;border-radius:40px;color:#19110f;text-decoration:none;font-size:18px;line-height:1.6;font-weight:bold">${label}</a>
</td></tr></table>`,
    }),
  };
}

export function otpMail(code: string, en: boolean) {
  if (!/^\d{8}$/.test(code)) throw Error("Invalid code format");
  const subject = en ? "Your Arab Code sign-in code" : "كود تسجيل الدخول إلى Arab Code";
  const description = en
    ? "Enter this code on the sign-in page to log in — no password needed."
    : "اكتب الكود ده في صفحة تسجيل الدخول عشان تدخل من غير كلمة مرور.";
  const validity = en ? "This code is valid for 10 minutes." : "الكود صالح لمدة ١٠ دقائق.";
  const safety = en
    ? "Never share this code. If you didn’t request a sign-in code, ignore this email."
    : "ما تشاركش الكود مع أي حد. لو ما طلبتش كود دخول، تجاهل الرسالة دي.";
  return {
    subject,
    text: [description,code,validity,safety,accountSupport(en).text].join("\n\n"),
    html: layout(en, {
      category: en ? "Sign-in" : "تسجيل الدخول",
      title: en ? "Your sign-in code" : "كود تسجيل الدخول",
      description, validity, safety, preview: description,
      action: `<div dir="ltr" style="display:inline-block;max-width:100%;background-color:#281e1a;border:1px solid #694132;border-radius:14px;padding:14px 18px 14px 22px;color:#f19878;font:bold 28px/1.4 'Courier New',monospace;letter-spacing:4px;white-space:nowrap">${code}</div>`,
    }),
  };
}

export function signupOtpMail(code: string, en: boolean) {
  if (!/^\d{8}$/.test(code)) throw Error("Invalid code format");
  const subject = en ? "Verify your email to finish signing up" : "أكّد بريدك لإكمال التسجيل";
  const description = en
    ? "Enter this code to verify your email and finish creating your account. You can set a username — and an optional password — right after."
    : "اكتب الكود ده لتأكيد بريدك وإكمال إنشاء الحساب. بعدها تقدر تختار اسم المستخدم — وكلمة مرور اختيارية.";
  const validity = en ? "This code is valid for 10 minutes." : "الكود صالح لمدة ١٠ دقائق.";
  const safety = en
    ? "Never share this code. If you didn’t request an account, ignore this email."
    : "ما تشاركش الكود مع أي حد. لو ما طلبتش إنشاء حساب، تجاهل الرسالة دي.";
  return {
    subject,
    text: [description,code,validity,safety,accountSupport(en).text].join("\n\n"),
    html: layout(en, {
      category: en ? "Email verification" : "تأكيد البريد",
      title: en ? "Your verification code" : "كود التحقق",
      description, validity, safety, preview: description,
      action: `<div dir="ltr" style="display:inline-block;max-width:100%;background-color:#281e1a;border:1px solid #694132;border-radius:14px;padding:14px 18px 14px 22px;color:#f19878;font:bold 28px/1.4 'Courier New',monospace;letter-spacing:4px;white-space:nowrap">${code}</div>`,
    }),
  };
}

export function recoveryMail(code: string, en: boolean) {
  if (!/^\d{8}$/.test(code)) throw Error("Invalid recovery code format");
  const subject = en ? "Arab Code password reset" : "إعادة تعيين كلمة مرور Arab Code";
  const description = en
    ? "Enter this code on the password reset page to choose a new password."
    : "اكتب الكود ده في صفحة استرجاع الحساب عشان تختار كلمة مرور جديدة.";
  const validity = en ? "This code is valid for 10 minutes." : "الكود صالح لمدة ١٠ دقائق.";
  const safety = en
    ? "Never share this code. If you didn’t request a password reset, ignore this email."
    : "ما تشاركش الكود مع أي حد. لو ما طلبتش تغيير كلمة المرور، تجاهل الرسالة دي.";
  return {
    subject,
    text: [description,code,validity,safety,accountSupport(en).text].join("\n\n"),
    html: layout(en, {
      category: en ? "Account recovery" : "استرجاع حسابك",
      title: en ? "Your reset code" : "تغيير كلمة المرور",
      description, validity, safety, preview: description,
      action: `<div dir="ltr" style="display:inline-block;max-width:100%;background-color:#281e1a;border:1px solid #694132;border-radius:14px;padding:14px 18px 14px 22px;color:#f19878;font:bold 28px/1.4 'Courier New',monospace;letter-spacing:4px;white-space:nowrap">${code}</div>`,
    }),
  };
}
