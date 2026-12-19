"use client";

import { useId } from "react";
import { Layers3, UserRound, type LucideIcon } from "lucide-react";
import { useText } from "./Components";

type Data = { users:number; banned:number; works:number; live:number };
const whole = new Intl.NumberFormat("en-GB",{maximumFractionDigits:0});
function finiteCount(value:number) {
  return Number.isFinite(value) ? Math.max(0,Math.trunc(value)) : 0;
}
function share(part:number,total:number) {
  return total>0 ? Math.min(1,Math.max(0,part/total)) : 0;
}

function FigureTitle({icon:Icon,title,note}:{icon:LucideIcon;title:string;note:string}) {
  return <div className="ac-admin-chart-title">
    <span className="ac-admin-chip-icon"><Icon aria-hidden /></span>
    <div><h3>{title}</h3><p>{note}</p></div>
  </div>;
}

export function AdminCharts({values,open}:{values:Data;open:(target:"accounts"|"content")=>void}) {
  const {t,en}=useText();
  const count=en?whole:new Intl.NumberFormat("ar-EG",{maximumFractionDigits:0});
  const percentage=new Intl.NumberFormat(en?"en-GB":"ar-EG",{style:"percent",maximumFractionDigits:1});
  const users=finiteCount(values.users), suspended=Math.min(users,finiteCount(values.banned)), available=users-suspended;
  const works=finiteCount(values.works), live=Math.min(works,finiteCount(values.live)), offline=works-live;
  const publicRatio=share(live,works), suspendedRatio=share(suspended,users);
  const donutMid=users?percentage.format(suspendedRatio):"—";
  return <div className="ac-admin-chart-grid">
    <figure className="ac-box ac-admin-chart">
      <figcaption><FigureTitle icon={UserRound} title={t("حالة الحسابات","Account status")}
        note={t("الموقوفة حاليًا مقابل غير الموقوفة","Currently suspended vs. not suspended")}/></figcaption>
      <div className="ac-admin-donut-layout">
        <div className="ac-admin-donut">
          <svg viewBox="0 0 112 112" aria-hidden="true">
            <circle className={users?"ac-ring-base ac-ring-available":"ac-ring-base"} cx="56" cy="56" r="46" pathLength="100"/>
            {suspendedRatio>0 && <circle className="ac-ring-suspended" cx="56" cy="56" r="46" pathLength="100"
              strokeDasharray={`${suspendedRatio*100} ${100-suspendedRatio*100}`}/>}
          </svg>
          <span><strong>{donutMid}</strong><small>{t("موقوفة","Suspended")}</small></span>
        </div>
        <dl className="ac-admin-chart-legend">
          <div><dt><i className="ac-chart-key ac-chart-green"/>{t("غير موقوفة","Not suspended")}</dt><dd>{count.format(available)}</dd></div>
          <div><dt><i className="ac-chart-key ac-chart-copper"/>{t("موقوفة","Suspended")}</dt><dd>{count.format(suspended)}</dd></div>
          <div><dt>{t("إجمالي الحسابات","Total accounts")}</dt><dd>{count.format(users)}</dd></div>
        </dl>
      </div>
      <p className="ac-admin-chart-foot">{users?t("النسبة من إجمالي الحسابات.","Share of all accounts.") : t("مفيش حسابات لعرض توزيعها.","No accounts to chart.")}</p>
      <button type="button" className="ac-soft ac-admin-chart-link" onClick={()=>open("accounts")}>{t("إدارة الحسابات","Manage accounts")}</button>
    </figure>
    <figure className="ac-box ac-admin-chart">
      <figcaption><FigureTitle icon={Layers3} title={t("ظهور الأعمال","Work visibility")}
        note={t("المنشورة مقارنةً بالمخفية أو قيد المراجعة","Published vs. hidden or awaiting review")}/></figcaption>
      <div className="ac-admin-visibility">
        <div className="ac-admin-visibility-value"><strong>{works?percentage.format(publicRatio):"—"}</strong>
          <span>{t("متاح للعامة","Public")}</span></div>
        <div className="ac-admin-chart-meter" aria-hidden="true">
          <svg viewBox="0 0 100 8" preserveAspectRatio="none">
            <rect width="100" height="8" className={works?"ac-meter-track ac-meter-offline":"ac-meter-track"}/>
            {publicRatio>0 && <rect width={publicRatio*100} height="8" className="ac-meter-live"/>}
          </svg>
        </div>
        <dl className="ac-admin-chart-legend ac-admin-visibility-legend">
          <div><dt><i className="ac-chart-key ac-chart-green"/>{t("منشورة","Published")}</dt><dd>{count.format(live)}</dd></div>
          <div><dt><i className="ac-chart-key ac-chart-muted"/>{t("مخفية أو قيد المراجعة","Hidden or in review")}</dt><dd>{count.format(offline)}</dd></div>
        </dl>
      </div>
      <p className="ac-admin-chart-foot">{works?t("المسودات والمحذوفات مش ضمن الرسم.","Drafts and removed works are excluded.") : t("مفيش أعمال لعرض توزيعها.","No works to chart.")}</p>
      <button type="button" className="ac-soft ac-admin-chart-link" onClick={()=>open("content")}>{t("إدارة المحتوى","Manage content")}</button>
    </figure>
  </div>;
}

export function AdminGeometry({variant="overview"}:{variant?:string}) {
  const dots="staff-dots-"+useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const motifs:Record<string,string>={
    accounts:"M65 110V57l35-20 35 20v53l-35 20-35-20Zm68 0V57l35-20 35 20v53l-35 20-35-20Z",
    mail:"m65 60 70-24 70 24v53l-70 25-70-25V60Zm0 0 70 40 70-40",
    content:"m56 72 77-44 77 44-77 45-77-45Zm0 25 77 45 77-45m-154-7 77 44 77-44",
    tools:"m60 84 37-37 37 37-37 37-37-37Zm75 0 37-37 37 37-37 37-37-37ZM97 84h75",
    support:"M69 95V76a64 42 0 0 1 128 0v19m-128 0v21h22V78H69m128 17v21h-22V78h22m-22 38-24 18h-25",
    database:"m77 51 56-24 56 24-56 23-56-23Zm0 0v58l56 24 56-24V51m-112 20 56 24 56-24m-112 19 56 24 56-24",
  };
  const motif=motifs[variant];
  return <svg className="ac-admin-geometry" aria-hidden="true" viewBox="0 0 270 166" fill="none">
    <defs><pattern id={dots} width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="currentColor" opacity=".42"/></pattern></defs>
    <path d="M16 8h246v154H16z" fill={`url(#${dots})`} opacity=".65"/>
    {motif ? <>
      <path d={motif} fill="currentColor" fillOpacity=".10" stroke="currentColor"/>
      <circle cx="52" cy="84" r="2.5" fill="currentColor"/><circle cx="216" cy="84" r="2.5" fill="currentColor"/>
    </> : <>
    <path d="m56 86 77-46 77 46-77 45-77-45Z" stroke="currentColor" opacity=".34"/>
    <path d="m74 86 59-34 59 34-59 35-59-35Z" fill="currentColor" fillOpacity=".08" stroke="currentColor" opacity=".6"/>
    <path d="m91 81 42-25 42 25-42 24-42-24Z" fill="currentColor" fillOpacity=".13" stroke="currentColor"/>
    <path d="M91 81v22l42 25 42-25V81m-42 24v23m0-72V34m0 94v23m-64-31h32m64-66h31" stroke="currentColor" opacity=".7"/>
    <circle cx="133" cy="33" r="3" fill="currentColor"/><circle cx="133" cy="151" r="3" fill="currentColor"/>
    <circle cx="196" cy="54" r="2.5" fill="currentColor"/><circle cx="69" cy="120" r="2.5" fill="currentColor"/>
    </>}
    <path d="M42 55v12m-6-6h12m171 35v12m-6-6h12M224 34v10m-5-5h10" stroke="currentColor" opacity=".56"/>
  </svg>;
}
