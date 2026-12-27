"use client";

import { Flag, EyeOff, BarChart3, Layers3, UsersRound, type LucideIcon } from "lucide-react";
import { useText } from "./Components";
import type { PlatformAnalytics } from "../../lib/platform-analytics";
import "./admin-platform-overview.css";

type Target = "accounts" | "content" | "reports";
type Snapshot = { reports:number; users: number; works: number; live: number };
type CountRow = { label: string; amount: number; tone: string };

function FigureTitle({ icon: Icon, title, note }: { icon: LucideIcon; title: string; note: string }) {
  return <header className="ac-overview-figure-head">
    <span className="ac-admin-chip-icon"><Icon aria-hidden /></span>
    <div><h3>{title}</h3><p>{note}</p></div>
  </header>;
}

export function PlatformTotals({ values, open }: { values: Snapshot; open: (target: Target) => void }) {
  const { t, en } = useText();

  const fmt = new Intl.NumberFormat(en ? "en" : "ar-EG");
  const items = [
    { label: t("إجمالي الحسابات", "Total accounts"), value: values.users, target: "accounts" },
    { label: t("أعمال متاحة للعامة", "Public work"), value: values.live, target: "content" },
    { label: t("أعمال مخفية أو بانتظار قرار", "Hidden work or awaiting review"), value: Math.max(0, values.works - values.live), target: "content" },
    {label:t("بلاغات مفتوحة","Open reports"),value:values.reports,target:"reports"},
  ] as const;
  return <section className="ac-box ac-overview-totals" aria-label={t("ملخص المنصة", "Platform totals")}>
    {items.map(({ label, value, target },i) => {const Icon=[UsersRound,Layers3,EyeOff,Flag][i];return <button type="button" key={label} className="ac-overview-total"
      onClick={() => open(target)}>
      <span>{label}</span><strong>{Number.isFinite(value) ? fmt.format(value) : "—"}</strong><Icon aria-hidden />
    </button>})}
  </section>;
}

function SplitFigure({ icon, title, note, rows }: {
  icon: LucideIcon;
  title: string;
  note: string;
  rows: CountRow[];
}) {
  const { t, en } = useText();
  const fmt = new Intl.NumberFormat(en ? "en" : "ar-EG");
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  let offset = 0;
  return <figure className="ac-box ac-overview-figure">
    <figcaption><FigureTitle {...{ icon, title, note }} /></figcaption>
    {total > 0 && <svg className="ac-overview-stack" viewBox="0 0 100 9" preserveAspectRatio="none" aria-hidden="true">
      {rows.map(row => {
        const width = 100 * row.amount / total;
        const x = offset;
        offset += width;
        return width > 0 ? <rect key={row.tone} data-tone={row.tone} x={x} y="0" width={width} height="9" /> : null;
      })}
    </svg>}
    <dl className="ac-overview-legend">{rows.map(row => <div key={row.tone}>
      <dt><i data-tone={row.tone} aria-hidden />{row.label}</dt><dd>{fmt.format(row.amount)}</dd>
    </div>)}</dl>
    {!total && <p className="ac-overview-note">{t("مفيش بيانات ضمن التصنيف ده.", "No records in this breakdown.")}</p>}
  </figure>;
}

export function ActivityFigure({ days }: { days: PlatformAnalytics["days"] }) {
  const { t, en } = useText();
  const locale = en ? "en" : "ar-EG";
  const count = new Intl.NumberFormat(locale);
  const label = new Intl.DateTimeFormat(locale, { day: "numeric", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const max = Math.max(0, ...days.flatMap(day => [day.registrations, day.publicUpdates]));
  const register = t("حسابات جديدة", "New accounts");
  const updates = t("أعمال عامة اتحدّثت", "Public work updated");
  const sum = days.reduce((total, day) => [total[0] + day.registrations, total[1] + day.publicUpdates], [0, 0]);
  const start = full.format(days[0].day);
  const end = full.format(days[days.length - 1].day);
  return <figure className="ac-box ac-overview-figure ac-overview-activity">
    <figcaption><FigureTitle icon={BarChart3} title={t("نشاط آخر ٧ أيام", "Activity over 7 days")}
      note={t("بتوقيت UTC، واليوم الحالي لسه مش كامل.", "Dates use UTC; today is still in progress.")} /></figcaption>
    <p className="ac-overview-note"><bdi>{start}</bdi> – <bdi>{end}</bdi></p>
    <div className="ac-overview-activity-key">
      <span><i data-tone="registrations" aria-hidden />{register} · <b>{count.format(sum[0])}</b></span>
      <span><i data-tone="updates" aria-hidden />{updates} · <b>{count.format(sum[1])}</b></span>
    </div>
    {max === 0 ? <p className="ac-overview-note">{t("مفيش نشاط مسجّل ضمن المؤشرين في الفترة دي.", "No activity was recorded for either measure in this period.")}</p> :
      <div className="center-lines" dir="ltr" aria-hidden="true">
        <svg viewBox="0 0 480 150" preserveAspectRatio="none">
          {[10,52,94,136].map(y=><path key={y} d={"M8 "+y+"h464"} stroke="var(--border)" strokeDasharray="4 5"/>)}
          {(["registrations","publicUpdates"] as const).map(key=>{
            const points=days.map((day,i)=>[8+i*464/Math.max(1,days.length-1),136-day[key]*126/max]);
            return <g key={key} data-tone={key==="registrations"?"registrations":"updates"}>
              <polyline fill="none" stroke="var(--overview-tone)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={points.map(p=>p.join(",")).join(" ")}/>
              {points.map(([x,y],i)=><circle key={days[i].day} cx={x} cy={y} r="4" fill="var(--overview-tone)"/>)}
            </g>
          })}
        </svg>
        <small>{days.map(d=><span key={d.day}>{label.format(d.day)}</span>)}</small>
      </div>}
    <p className="ac-overview-note">{t("الرسم يحسب آخر تحديث للأعمال المتاحة دلوقتي، مش كل عمليات النشر أو التعديل.", "Work is counted by its last update if it is public now, not by every publish or edit event.")}</p>
    <details className="ac-overview-data">
      <summary>{t("عرض الأرقام اليومية", "Show daily counts")}</summary>
      <table>
        <thead><tr><th scope="col">{t("اليوم", "Day")}</th><th scope="col">{register}</th><th scope="col">{updates}</th></tr></thead>
        <tbody>{days.map(day => <tr key={day.day}><th scope="row">{full.format(day.day)}</th>
          <td>{count.format(day.registrations)}</td><td>{count.format(day.publicUpdates)}</td></tr>)}</tbody>
      </table>
    </details>
  </figure>;
}

export function AdminPlatformAnalytics({ data, live }: { data: PlatformAnalytics; live: number }) {
  const { t } = useText();
  return <>
    <div className="ac-overview-grid">
      <SplitFigure icon={UsersRound} title={t("توزيع الحسابات", "Account breakdown")}
        note={t("تأكيد البريد مختلف عن شارة التوثيق.", "Email verification is separate from profile badges.")}
        rows={[
          { label: t("أعضاء ببريد مؤكّد", "Members with verified email"), amount: data.members.verified, tone: "confirmed" },
          { label: t("أعضاء بدون بريد مؤكّد", "Members without verified email"), amount: data.members.unverified, tone: "unconfirmed" },
          { label: t("وكلاء المنصة", "Platform agents"), amount: data.members.agents, tone: "agents" },
        ]} />
      <SplitFigure icon={Layers3} title={t("ظهور الأعمال", "Work visibility")}
        note={t("المسودات والمحذوفات خارج الرسم.", "Drafts and removed works are excluded.")}
        rows={[
          { label: t("متاحة للعامة", "Public"), amount: live, tone: "confirmed" },
          { label: t("مخفية", "Hidden"), amount: data.queue.hidden, tone: "unconfirmed" },
          { label: t("بانتظار المراجعة", "Awaiting review"), amount: data.queue.pendingWorks, tone: "agents" },
        ]} />
    </div>

  </>;
}
