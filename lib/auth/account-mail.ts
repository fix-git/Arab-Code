import "server-only";
import { supportAddress } from "../support-mail";
import { siteOrigin } from "../site";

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

export function activationMail(url: string, en: boolean) {
  const subject = en ? "Activate your Arab Code account" : "تفعيل حسابك على Arab Code";
  const welcome = en ? "Welcome to Arab Code" : "مرحبًا بك في Arab Code";
  const action = en ? "Activate account" : "فعّل حسابك";
  const hint = en
    ? "The link expires in 30 minutes. If you did not sign up, ignore this email."
    : "الرابط صالح لمدة ٣٠ دقيقة. لو ما أنشأتش حساب، تجاهل الرسالة.";
  const support = accountSupport(en);
  const href = url.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return {
    subject,
    text: [welcome, action + ": " + url, hint, support.text].join("\n\n"),
    html: `<!doctype html><html lang="${en ? "en" : "ar"}" dir="${en ? "ltr" : "rtl"}"><body style="margin:0;padding:24px 12px;background:#f6f5f4;color:#292522;font-family:Arial,sans-serif"><main style="max-width:480px;margin:auto;padding:28px;background:#fff;border:1px solid #e8e2dd;border-radius:16px"><img width="42" height="42" alt="Arab Code" src="${siteOrigin}/arab-code-email-mark.png"><h1 style="font-size:24px">${welcome}</h1><p style="margin:24px 0"><a style="display:inline-block;background:#8b4e29;color:#fff;text-decoration:none;padding:12px 20px;border-radius:9px;font-weight:bold" href="${href}">${action}</a></p><p style="font-size:14px;line-height:1.6">${hint}</p>${support.html}</main></body></html>`,
  };
}
