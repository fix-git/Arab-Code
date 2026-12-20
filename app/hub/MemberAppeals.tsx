"use client";
import { withStatus } from "../../lib/error-status";

import { useState, type FormEvent } from "react";
import type { Appeal } from "../../lib/appeals";
import "./appeals.css";

function AppealCase({ item, lang, updated }: {item:Appeal; lang:"ar"|"en"; updated:()=>void}) {
  const en=lang==="en", t=(ar:string, eng:string)=>en?eng:ar;
  const [message,setMessage]=useState("");
  const [feedback,setFeedback]=useState("");
  const [pending,setPending]=useState(false);
  async function send(e:FormEvent) {
    e.preventDefault();
    if (pending || !message.trim()) return;
    setPending(true);
    setFeedback("");
    try {
      const response=await fetch("/api/moderation/appeals", {
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:item.id,message}),
      });
      if (!response.ok) {
        setFeedback(withStatus(response.status,response.status===409 ? t("القرار ده مش متاح للاستئناف دلوقتي. حدّث الصفحة.","This decision is no longer eligible. Refresh the page.") : t("تعذّر إرسال الاستئناف. جرّب تاني.","Could not send the appeal. Try again.")));
        return;
      }
      updated();
    } catch { setFeedback(t("تعذّر الاتصال. جرّب تاني.","Could not connect. Try again.")); }
    finally { setPending(false); }
  }
  return <li className="ac-appeal-card">
    <div className="ac-appeal-heading"><strong dir="auto">{item.scope==="account" ? t("حظر الحساب","Account ban") : item.title}</strong>
      <time dateTime={new Date(item.created).toISOString()}>{new Date(item.created).toLocaleDateString(en?"en":"ar-EG")}</time></div>
    {item.scope==="work" && <small>{item.action==="hidden" ? t("العمل مخفي","Work hidden") : t("العمل محذوف","Work removed")}</small>}
    {item.filed !== null ? <>
      <small>{item.decision ? t("اتراجع الاستئناف","Appeal reviewed") : t("في انتظار رد الإدارة","Waiting for a staff reply")}</small>
      <p dir="auto">{item.message}</p>
      {item.reply && <div className="ac-appeal-reply">
        <strong>{item.decision==="upheld" ? t("الإدارة أبقت على القرار","Staff upheld the decision") : t("الإدارة ردّت بعد المراجعة","Staff replied after review")}</strong>
        <p dir="auto">{item.reply}</p>
      </div>}
    </> : item.eligible===1 && <form className="ac-appeal-form" onSubmit={e=>void send(e)}>
      <label>{t("ليه عايز الإدارة تراجع القرار؟","Why should staff review this decision?")}
        <textarea required maxLength={1200} value={message} onChange={e=>setMessage(e.target.value)} dir="auto" rows={4} disabled={pending} />
      </label>
      <button type="submit" disabled={pending || !message.trim()}>{pending ? t("جارٍ الإرسال…","Sending…") : t("إرسال الاستئناف","Submit appeal")}</button>
      {feedback && <p role="alert">{feedback}</p>}
    </form>}
  </li>;
}
export function MemberAppeals({lang,limited,failure,initial}: {lang:"ar"|"en"; limited:boolean; failure?:number; initial:Appeal[]}) {
  const t=(ar:string,en:string)=>lang==="en"?en:ar;
  const [items,setItems]=useState(initial);
  const [feedback,setFeedback]=useState("");
  async function update() {
    setFeedback(t("اترسل الاستئناف.","Appeal submitted."));
    try {
      const res=await fetch("/api/moderation/appeals",{cache:"no-store"});
      if (!res.ok) throw Error();
      const row=await res.json();
      if (!Array.isArray(row.appeals)) throw Error();
      setItems(row.appeals);
    } catch { window.location.reload(); }
  }
  async function logout() {
    try {
      const res=await fetch("/api/auth/logout",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
      if (!res.ok) throw Error();
      window.location.replace("/" + lang + "/login");
    } catch { setFeedback(t("تعذّر تسجيل الخروج. جرّب تاني.","Could not sign out. Try again.")); }
  }
  return <main className="ac-member-appeals">
    <header>
      {limited ? <button type="button" onClick={()=>void logout()}>{t("تسجيل الخروج","Sign out")}</button> :
        <a href={"/"+lang+"/notifications"}>{t("رجوع للإشعارات","Back to notifications")}</a>}
      <h1>{t("الاستئنافات","Appeals")}</h1>
      <p>{t("الاستئناف ورد الإدارة ظاهرين لك وللمشرفين المخوّلين بس.","Only you and authorized staff can see the appeal and reply.")}</p>
      {limited && <p>{t("دي جلسة للاستئناف بس. صلاحيات الحساب العادية مش متاحة. لو الحظر اتشال، سجّل الدخول من جديد.","This session is for appeals only. Normal account access is unavailable. If the ban is lifted, sign in again.")}</p>}
    </header>
    {failure ? <p role="alert">{withStatus(failure,t("تعذّر تحميل الاستئنافات. حدّث الصفحة وحاول تاني.","Could not load appeals. Refresh the page to try again."))}</p> : items.length ?
      <ul className="ac-appeal-list">{items.map(item=><AppealCase key={item.id} item={item} lang={lang} updated={()=>void update()} />)}</ul> :
      <p>{t("مفيش قرارات متاحة للاستئناف حاليًا.","There are no decisions available to appeal right now.")}</p>}
    {feedback && <p role="status">{feedback}</p>}
  </main>;
}
