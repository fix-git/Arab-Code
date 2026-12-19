"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ClipboardCheck, Mail, Search, UsersRound, X } from "lucide-react";
import { AdminBlockTitle } from "./AdminSurface";
import { AdminLoading } from "./AdminLoading";
import { useText } from "./Components";
import { adminError } from "./AdminModeration";

const endpoint = "/api/admin/mail";
type Sender = { id: string; label: string; from: string; replyTo?: string };
type Recipient = { handle: string; displayName: string; role: string };
type Preview = { token: string; sender: Sender; subject: string; message: string; count: number; eligible: number };
type MailResult = { sent: number; failed: number };

export function AdminMail() {
  const { en, t } = useText();
  const [senders, setSenders] = useState<Sender[]>();
  const [sender, setSender] = useState("");
  const [scope, setScope] = useState<"selected" | "all">("selected");
  const [audience, setAudience] = useState<Recipient[]>([]);
  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<Recipient[]>();
  const [lookupPending, setLookupPending] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<MailResult>();
  const [error, setError] = useState("");
  const [reload, refresh] = useState(0);
  const lock = useRef(false);
  const lookupLock = useRef(false);
  const submitted = useRef(new Set<string>());

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(endpoint, { signal: ctrl.signal, cache: "no-store" }).then(async response => {
      if (!response.ok) throw response.status;
      const data: { senders: Sender[] } = await response.json();
      if (!Array.isArray(data.senders)) throw 503;
      if (!ctrl.signal.aborted) {
        setSenders(data.senders);
        setSender(old => data.senders.some(s => s.id === old) ? old : data.senders[0]?.id || "");
        setError("");
      }
    }).catch(code => {
      if (!ctrl.signal.aborted) setError(adminError(code, en));
    });
    return () => ctrl.abort();
  }, [en, reload]);

  function invalidate() {
    setPreview(undefined);
    setChecked(false);
    setError("");
    setResult(undefined);
  }

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = search.trim().replace(/^@/, "").trim();
    if (!q || lookupLock.current || lock.current) return;
    lookupLock.current = true;
    setLookupPending(true);
    setLookupError("");
    setPeople(undefined);
    try {
      const response = await fetch("/api/admin/users?" + new URLSearchParams({ q }), { cache: "no-store" });
      if (!response.ok) throw response.status;
      const data: { people: Recipient[] } = await response.json();
      if (!Array.isArray(data.people)) throw 503;
      setPeople(data.people.filter(candidate => candidate.role !== "official"));
    } catch (code) {
      setLookupError(adminError(code, en));
    } finally {
      lookupLock.current = false;
      setLookupPending(false);
    }
  }

  async function request(body: object) {
    const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) throw response.status;
    return response.json();
  }

  async function makePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !sender || !subject.trim() || !message.trim() || (scope === "selected" && !audience.length)) return;
    lock.current = true;
    setPending(true);
    invalidate();
    try {
      const data: Preview = await request({
        action: "preview", sender, scope, handles: scope === "selected" ? audience.map(person => person.handle) : [],
        subject: subject.trim(), message: message.trim(),
      });
      if (!data.token || !data.sender?.from || !Number.isFinite(data.count) || data.count < 0) throw 503;
      setPreview(data);
    } catch (code) {
      setError(code === 422 ? t("عدد المستلمين أكبر من حدّ الدفعة (١٠٠). لم تُرسل أي رسائل. اختار مجموعة أصغر.", "The audience is above the batch limit of 100. No messages were sent. Select a smaller group.") : adminError(code, en));
    } finally {
      setPending(false);
      lock.current = false;
    }
  }

  async function send() {
    if (!preview || !checked || !preview.count || lock.current || submitted.current.has(preview.token)) return;
    lock.current = true;
    submitted.current.add(preview.token);
    setPending(true);
    setError("");
    const token = preview.token;
    // Single-use preview. A timeout does not justify retrying the same mail.
    setPreview(undefined);
    setChecked(false);
    try {
      const data: MailResult = await request({ action: "send", token });
      if (!Number.isFinite(data.sent) || !Number.isFinite(data.failed)) throw 503;
      setResult(data);
    } catch (code) {
      setError(code === 409 ? t("المعاينة انتهت أو اتستخدمت بالفعل. اعمل معاينة جديدة عند الحاجة.", "This preview expired or has already been used. Make a new preview if needed.")
        : code === 429 ? t("الإرسال متوقف مؤقتًا بسبب حدّ البريد. راجع الحدّ قبل عمل معاينة جديدة.", "Mail sending is temporarily limited. Check the quota before making a new preview.")
        : typeof code !== "number" || code >= 500
          ? t("تعذّر تأكيد نتيجة الإرسال. راجع سجلّ المرسل قبل إعادة المحاولة عشان الرسالة ما تتبعتش مرتين.", "The send result could not be confirmed. Check the sender’s activity before trying again to avoid duplicate mail.")
          : adminError(code, en));
    } finally {
      setPending(false);
      lock.current = false;
    }
  }

  const numbers = new Intl.NumberFormat(en ? "en" : "ar-EG");
  const canPreview = !!sender && !!subject.trim() && !!message.trim() && (scope === "all" || audience.length > 0);
  const steps=[t("إعداد الرسالة","Compose"),t("مراجعة المعاينة","Review"),t("تأكيد الإرسال","Confirm")];
  const stage=result ? 3 : preview ? (checked?2:1) : 0;
  return <>
    <ol className="ac-admin-mail-steps" aria-label={t("خطوات الإرسال","Mail workflow")}>
      {steps.map((step,i)=><li key={step} data-stage={i<stage?"done":i===stage?"active":"next"} aria-current={i===stage?"step":undefined}>
        <span>{i<stage?<ClipboardCheck aria-hidden />:numbers.format(i+1)}</span><b>{step}</b>
      </li>)}
    </ol>
    {error && <div className="ac-box ac-admin-results"><p className="ac-admin-error" role="alert">{error}</p>
      {!senders && <button className="ac-soft" type="button" onClick={() => refresh(n => n + 1)}>{t("حاول تاني", "Try again")}</button>}
    </div>}
    {!senders && !error && <AdminLoading en={en} variant="mail" />}
    {senders?.length === 0 && <p className="ac-box" role="status">{t("مفيش عناوين مُرسلة موثّقة متاحة.", "No verified senders are available.")}</p>}
    {!!senders?.length && (
      <>
        <div className="ac-box ac-admin-results ac-admin-pane">
          <AdminBlockTitle icon={UsersRound} title={t("المرسل والجمهور","Sender and audience")}
            note={t("اختار عنوانًا موثّقًا وحدّد مين هيستلم.","Choose a verified sender and select who should receive the message.")}/>
          <label className="ac-admin-field">{t("المرسل", "Sender")} <select value={sender} disabled={pending} onChange={e => { setSender(e.target.value); invalidate(); }}>
            {senders.map(option => <option key={option.id} value={option.id}>{option.label} · {option.from}</option>)}
          </select></label>
          {senders.find(option => option.id === sender)?.replyTo && <p className="ac-admin-note">
            {t("لتنبيهات الأعطال والأخبار العاجلة. ردود المستخدمين تظهر في تبويب فريق الدعم.", "For outages and urgent service updates. User replies go to the Support Team tab.")}
          </p>}
          <label className="ac-admin-field">{t("المستلمون", "Recipients")} <select value={scope} disabled={pending} onChange={e => { setScope(e.target.value as typeof scope); invalidate(); }}>
            <option value="selected">{t("حسابات أختارها", "Accounts I select")}</option>
            <option value="all">{t("كل الحسابات ذات البريد الموثق", "All accounts with verified email")}</option>
          </select></label>
          {scope === "all" && <p className="ac-admin-note">{t("خيار الإرسال للجميع مخصّص لإعلانات الخدمة المهمة، مش للتسويق.", "Sending to everyone is for important service announcements, not marketing.")}</p>}
          {scope === "selected" && <>
            <form role="search" className="ac-admin-search" onSubmit={lookup}>
              <label htmlFor="admin-mail-search">{t("ابحث عن مستلم", "Find a recipient")}</label>
              <div className="ac-admin-search-controls">
                <input id="admin-mail-search" value={search} onChange={e => setSearch(e.target.value)} type="search" maxLength={60} dir="auto" />
                <button className="ac-soft" type="submit" disabled={lookupPending || pending || !search.trim()}><Search aria-hidden /> {t("بحث", "Search")}</button>
              </div>
            </form>
            {lookupPending && <AdminLoading en={en} variant="accounts" />}
            {lookupError && <p className="ac-admin-error" role="alert">{lookupError}</p>}
            {people?.length === 0 && <p role="status">{t("مفيش نتائج.", "No results.")}</p>}
            <div className="ac-admin-actions">{people?.map(person => <button type="button" className="ac-soft" key={person.handle}
              disabled={pending || audience.length >= 30 || audience.some(entry => entry.handle === person.handle)}
              onClick={() => { setAudience(old => [...old, person]); invalidate(); }}>
              <bdi>{person.displayName || "@" + person.handle}</bdi>
              {person.displayName && <small><bdi>@{person.handle}</bdi></small>}
            </button>)}</div>
            {audience.length > 0 && <ul className="ac-admin-list ac-admin-audience">
              {audience.map(person => <li key={person.handle}><button type="button" className="ac-soft" disabled={pending}
                aria-label={t("إزالة ", "Remove ") + "@" + person.handle} onClick={() => { setAudience(old => old.filter(entry => entry.handle !== person.handle)); invalidate(); }}>
                <bdi>@{person.handle}</bdi> <X aria-hidden />
              </button></li>)}
            </ul>}
          </>}
        </div>
        <form onSubmit={makePreview} className="ac-box ac-admin-results ac-admin-pane">
          <AdminBlockTitle icon={Mail} title={t("محتوى البريد","Message content")}
            note={t("المعاينة مش بتبعت الرسالة.","Previewing does not send the message.")}/>
          <label className="ac-admin-field">{t("عنوان الرسالة", "Subject")} <input value={subject} onChange={e => { setSubject(e.target.value); invalidate(); }} disabled={pending} maxLength={120} dir="auto" required /></label>
          <label className="ac-admin-field">{t("نص الرسالة", "Message")} <textarea value={message} onChange={e => { setMessage(e.target.value); invalidate(); }} disabled={pending} maxLength={4000} rows={6} dir="auto" required /></label>
          <button className="ac-btn" type="submit" disabled={pending || !canPreview}>{t("معاينة قبل الإرسال", "Preview before sending")}</button>
        </form>
      </>
    )}
    {preview && (
      <section className="ac-box ac-admin-results ac-admin-mail-preview" aria-label={t("معاينة الرسالة", "Mail preview")}>
        <h2>{t("معاينة الرسالة", "Mail preview")}</h2>
        <p><bdi>{preview.sender.from}</bdi> · {numbers.format(preview.count)} {t("مستلم في الإرسال ده", "recipients in this send")}</p>
        {preview.sender.replyTo && <p className="ac-admin-note">{t("الرد على:", "Reply to:")} <bdi>{preview.sender.replyTo}</bdi></p>}
        {Number.isFinite(preview.eligible) && preview.eligible > preview.count && <p className="ac-admin-note" role="status">
          {t("الإرسال ده لا يشمل كل المستلمين المؤهّلين. العدد الظاهر أعلاه هو اللي هيستلم.", "This send does not include every eligible recipient. Only the previewed count will receive it.")}</p>}
        <strong dir="auto">{preview.subject}</strong><p className="ac-admin-mail-text" dir="auto">{preview.message}</p>
        {preview.count === 0 ? <p role="alert">{t("مفيش مستلمين مؤهلين للإرسال.", "There are no eligible recipients for this send.")}</p> :
          <>
            <label className="ac-admin-confirm"><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
              {t("راجعت المرسل والمستلمين ونص الرسالة، وأوافق على إرسالها الآن.", "I reviewed the sender, recipients and message, and confirm sending now.")}</label>
            <button className="ac-btn" type="button" disabled={pending || !checked} onClick={() => void send()}>{t("تأكيد الإرسال الآن", "Confirm send now")}</button>
          </>}
      </section>
    )}
    {pending && <p role="status">{t("جارٍ تنفيذ الطلب…", "Processing…")}</p>}
    {result && <p role="status" className="ac-box">
      {t("قبِلها مزوّد البريد: ", "Accepted by mail provider: ")}{numbers.format(result.sent)} · {t("لم يُرسل: ", "Failed: ")}{numbers.format(result.failed)}
    </p>}
  </>;
}
