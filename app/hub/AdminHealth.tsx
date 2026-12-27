"use client";
import {Records,RecordItem} from "./CenterRecords";
import { withStatus } from "../../lib/error-status";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Bot, Image as ImageIcon, MailCheck, RefreshCw, ShieldCheck } from "lucide-react";
import { useText } from "./Components";
import type { HealthActivity, HealthResponse } from "../../lib/platform-health";
import "./admin-health.css";
import { AdminLoading } from "./AdminLoading";

function iso(stamp: number) {
  return Number.isFinite(stamp) && stamp > 0 && stamp < 8.64e15 ? new Date(stamp).toISOString() : undefined;
}

export function AdminHealth() {
  const { en, t, path } = useText();
  const [attempt, refresh] = useState(0);
  const [result, setResult] = useState<{ request: number; data?: HealthResponse; error?: number }>();
  const current = result?.request === attempt ? result : undefined;
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/admin/health", { cache: "no-store", signal: ctrl.signal }).then(async response => {
      if (!response.ok) throw response.status;
      const data: HealthResponse = await response.json();
      if (!iso(data.observedAt) || !data.recent?.activation_email || !data.recent?.profile_media || !data.configured)
        throw 503;
      if (!ctrl.signal.aborted) setResult({ request: attempt, data });
    }).catch(error => {
      if (!ctrl.signal.aborted) setResult({ request: attempt, error: typeof error === "number" ? error : 0 });
    });
    return () => ctrl.abort();
  }, [attempt]);

  const data = current?.data;
  const dateFmt = new Intl.DateTimeFormat(en ? "en" : "ar-EG", { dateStyle: "medium", timeStyle: "short" });
  const num = new Intl.NumberFormat(en ? "en" : "ar-EG");
  const date = (stamp: number | null) => stamp && iso(stamp) ? <time dateTime={iso(stamp)}>{dateFmt.format(stamp)}</time> : null;
  function activity(outcome: HealthActivity) {
    if (!outcome.attempts) return <p className="ac-health-muted">{t("مفيش محاولات مسجّلة في الفترة دي. الحالة غير معروفة.", "No attempts were recorded in this period. Health is unknown.")}</p>;
    return <>
      <dl className="ac-health-counts">
        <div><dt>{t("محاولات مسجّلة", "Recorded attempts")}</dt><dd>{num.format(outcome.attempts)}</dd></div>
        <div><dt>{t("أخطاء مسجّلة", "Recorded failures")}</dt><dd data-failed={outcome.failures > 0 || undefined}>{num.format(outcome.failures)}</dd></div>
      </dl>
      {outcome.lastAt ? <p className="ac-health-muted">{t("آخر محاولة: ", "Last attempt: ")}{date(outcome.lastAt)}</p> : null}
      {outcome.lastFailureAt ? <p className="ac-health-muted">{t("آخر خطأ: ", "Last failure: ")}{date(outcome.lastFailureAt)}</p> : null}
    </>;
  }

  return <section className="ac-health-panel" aria-labelledby="ac-health-title">
    <header className="ac-box ac-health-header ac-admin-pane">
      <Activity aria-hidden />
      <div>
        <h2 id="ac-health-title">{t("حالة تشغيل المنصة", "Platform health")}</h2>
        <p className="ac-health-muted">{t("مؤشرات من العمليات الفعلية. التحديث لا يرسل بريد ولا يرفع صور.", "Signals come from real operations. Refresh never sends email or uploads photos.")}</p>
        {data && <p className="ac-health-muted">{t("آخر قراءة: ", "Last read: ")}{date(data.observedAt)}</p>}
      </div>
      <button className="ac-soft" type="button" aria-label={t("تحديث حالة التشغيل", "Refresh platform health")}
        disabled={!current} onClick={() => refresh(v => v + 1)}>
        <RefreshCw aria-hidden /> {t("تحديث", "Refresh")}
      </button>
    </header>
    <div aria-busy={!current}>
      {!current && <AdminLoading en={en} variant="health" />}
      {current?.error !== undefined && <p className="ac-box ac-health-error" role="alert">
        {withStatus(current.error,current.error === 403 ? t("حالة التشغيل متاحة لفريق الإدارة بس.", "Only staff can view health data.") :
          t("تعذّر تحميل حالة التشغيل. حاول تحدّث مرة تانية.", "Platform health could not be loaded. Try refreshing."))}
      </p>}
      {data && <>
<Records>
          <RecordItem kind="health" title={t("نشر الوكلاء", "Agent publishing")} meta={dateFmt.format(data.observedAt)} status={data.configured.agentPublishingEnabled?t("مفعّل","Enabled"):t("متوقف","Disabled")}><article className="ac-box ac-health-card">
            <div className="ac-health-card-head"><Bot aria-hidden /><h3>{t("نشر الوكلاء", "Agent publishing")}</h3></div>
            <p className="ac-health-muted">{data.configured.agentPublishingEnabled
              ? t("النشر التلقائي مفعّل في الإعدادات.", "Scheduled publishing is enabled in configuration.")
              : t("النشر التلقائي غير مفعّل في الإعدادات.", "Scheduled publishing is disabled in configuration.")}</p>
            {data.latestAgentWork && /^agents-\d{4}-\d{2}-\d{2}$/.test(data.latestAgentWork.id) ? <>
              <p>{t("أحدث عمل متاح للعامة: ", "Latest currently public work: ")}{date(data.latestAgentWork.updated)}</p>
              <Link className="ac-soft" href={path("work/" + data.latestAgentWork.id)}>{t("فتح أحدث عمل", "Open latest work")}</Link>
            </> : <p className="ac-health-muted">{t("مفيش عمل عام مسجّل للوكلاء.", "No daily agent work is currently public.")}</p>}
            <small>{t("آخر عمل منشور لا يثبت إن الجدولة شغّالة حاليًا.", "A previous publication does not verify that scheduling is currently running.")}</small>
          </article></RecordItem>
          <RecordItem kind="health" title={t("بريد تفعيل الحساب", "Account activation email")} meta={dateFmt.format(data.observedAt)} status={data.configured.activation==="disabled"?t("متوقف","Disabled"):data.configured.activation==="incomplete"?t("ناقص","Incomplete"):t("مهيّأ","Configured")}><article className="ac-box ac-health-card">
            <div className="ac-health-card-head"><MailCheck aria-hidden /><h3>{t("بريد تفعيل الحساب", "Account activation email")}</h3></div>
            {data.configured.activation === "disabled" && <p className="ac-health-muted">{t("تأكيد البريد غير مفعّل.", "Email verification is disabled.")}</p>}
            {data.configured.activation === "incomplete" && <p className="ac-health-error">{t("إعداد خدمة البريد ناقص.", "Email service configuration is incomplete.")}</p>}
            {activity(data.recent.activation_email)}
            <small>{t("قبول المزوّد للرسالة مش ضمان وصولها لصندوق الوارد.", "Provider acceptance does not prove inbox delivery.")}</small>
          </article></RecordItem>
          {data.guardian && <RecordItem kind="health" title={t("حارس المحتوى", "Content Guardian")} meta={dateFmt.format(data.observedAt)} status={data.configured.guardianConfigured===false?t("ناقص","Incomplete"):data.guardian.due?t("قيد المراجعة","Pending"):t("مفعّل","Enabled")}><article className="ac-box ac-health-card">
            <div className="ac-health-card-head"><ShieldCheck aria-hidden/><h3>{t("حارس المحتوى", "Content Guardian")}</h3></div>
            {data.configured.guardianConfigured===false && <p className="ac-health-error" role="status">{t("مفتاح Groq مش متاح. راجع الإعدادات.", "Groq is not configured. Check the deployment settings.")}</p>}
            {(data.guardian.due>0 || data.guardian.rows.some(row=>row.missed>0 || row.limited>0)) && <p className="ac-health-error" role="status">{t(
              "في فحوص ناقصة أو متأخرة. راجع حالة Groq وحدود الخطة وقائمة مراجعة المحتوى.",
              "Some checks were missed or delayed. Check Groq availability, plan limits and the content review queue."
            )}</p>}
            {(["work","comment","chat"] as const).map(kind=>{
              const row=data.guardian!.rows.find(r=>r.kind===kind);
              const label=kind==="work"?t("الأعمال","Works"):kind==="comment"?t("التعليقات","Comments"):t("الشات الخاص","Private chat");
              return <p key={kind}><strong>{label}</strong>{" · "}{t("اتراجع","Checked")}: {num.format(row?.checked??0)} · {t("فات الفحص","Missed")}: {num.format(row?.missed??0)} · {t("حد الاستخدام","Rate-limited")}: {num.format(row?.limited??0)}</p>;
            })}
            <p>{t("محتوى عام في انتظار إعادة الفحص","Public items waiting for retry")}: {num.format(data.guardian.backlog)} · {t("متأخر","Due")}: {num.format(data.guardian.due)}</p>
            <small>{t("دي عدادات تشغيل، مش نسبة تغطية. الشات الخاص مش بيتخزّن لإعادة الفحص. البلاغات للمراجعة البشرية.","These are operational counts, not a coverage percentage. Private chat is never retained for retry. Reports require human review.")}</small>
          </article></RecordItem>}
          <RecordItem kind="health" title={t("صور الملفات الشخصية", "Profile media")} meta={dateFmt.format(data.observedAt)} status={data.configured.media==="incomplete"?t("ناقص","Incomplete"):t("مهيّأ","Configured")}><article className="ac-box ac-health-card">
            <div className="ac-health-card-head"><ImageIcon aria-hidden /><h3>{t("صور الملفات الشخصية", "Profile media")}</h3></div>
            {data.configured.media === "incomplete" && <p className="ac-health-error">{t("إعداد تخزين الصور ناقص.", "Media storage configuration is incomplete.")}</p>}
            {activity(data.recent.profile_media)}
            <small>{t("البيانات تخصّ عمليات رفع وإزالة الصور، مش عرض كل صورة.", "This covers photo uploads and removals, not every image load.")}</small>
          </article></RecordItem>
</Records>
        <p className="ac-health-muted ac-health-window">{t(
          `المؤشرات تغطي أحدث ${num.format(data.windowHours)} فترات بالساعة. بتستبعد أخطاء التحقق من المدخلات والمحاولات اللي ما اتسجّلتش.`,
          `Signals use the latest ${num.format(data.windowHours)} hourly buckets. Validation errors and unrecorded attempts are not counted.`,
        )}</p>
      </>}
    </div>
  </section>;
}

