import Link from "next/link";
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, CircleHelp, CodeXml, Headphones, ShieldCheck } from "lucide-react";
import { Mark } from "../Preferences";
import { helpGroups, helpGuides, helpIndex, helpPath, type HelpLang } from "../../lib/help-content";
import { supportAddress } from "../../lib/support-mail";
import { HelpSearch } from "./HelpSearch";
import { HelpPreferences } from "./HelpPreferences";
import "./help.css";

// Set to a public asset path once the company supplies its logo. No empty image is rendered.
const companyLogo: string | null = null;
const icons = {account: ShieldCheck, works:CodeXml, support:Headphones} as const;
type Guide = (typeof helpGuides)[number];
const supportMail = "mailto:" + supportAddress;
const firstPublished = "2026-12-19";

function HelpFooter({lang}: {lang:HelpLang}) {
  const en=lang==="en";
  return <footer className="hc-footer"><div className="hc-wrap hc-footer-inner">
    <div className="hc-footer-brands">
      <Link href={helpPath(lang)} className="hc-brand"><Mark/><span><b>Arab code</b><small>{en?"Help center":"مركز المساعدة"}</small></span></Link>
      <div className="hc-company" dir="ltr">{companyLogo ? <img src={companyLogo} width="120" height="32" alt="Bmg, Inc."/> : <span>© 2026 Bmg, Inc.</span>}</div>
    </div>
    <nav aria-label={en?"Help footer":"روابط مركز المساعدة"}>
      <Link href={"/"+lang}>{en?"Arab Code":"المنصة"}</Link>
      <Link href={"/"+lang+"/privacy"}>{en?"Privacy":"الخصوصية"}</Link>
      <a href={supportMail}>{en?"Email support":"راسل الدعم"}</a>
    </nav>
  </div></footer>;
}
function CollectionNav({lang, current}: {lang:HelpLang; current:Guide}) {
  return <nav className="hc-collections" aria-label={lang==="en"?"Article collections":"أقسام المقالات"}>
    {helpGroups.map(({id,title})=>{
      const Icon=icons[id];
      return <div key={id} className="hc-nav-group">
        <Link className="hc-nav-title" href={helpPath(lang)+"#"+id}><Icon aria-hidden />{title[lang]}</Link>
        <ul>{helpGuides.filter(g=>g.group===id).map(g=><li key={g.slug}><Link aria-current={current.slug===g.slug?"page":undefined} href={helpPath(lang,g.slug)}>{g.title[lang]}</Link></li>)}</ul>
      </div>;
    })}
  </nav>;
}
export function HelpCenter({lang, guide}: {lang:HelpLang; guide?:Guide}) {
  const en=lang==="en", t=(ar:string,english:string)=>en?english:ar;
  const root=helpPath(lang), entries=helpIndex(lang), Chevron=en?ChevronRight:ChevronLeft;
  const group=guide && helpGroups.find(g=>g.id===guide.group);
  const related=guide && helpGuides.filter(g=>g.slug!==guide.slug).sort((a,b)=>Number(b.group===guide.group)-Number(a.group===guide.group)).slice(0,2);
  return <div className="hc">
    <a className="hc-skip" href="#help-content">{t("انتقل للمحتوى","Skip to content")}</a>
    <header className="hc-header"><div className="hc-wrap hc-header-inner">
      <Link href={root} className="hc-brand"><Mark/><span><b>Arab code</b><small>{t("مركز المساعدة","Help center")}</small></span></Link>
      <nav className="hc-header-actions" aria-label={t("التنقّل الرئيسي","Main navigation")}>
        <HelpSearch lang={lang} entries={entries}/>
        <Link className="hc-platform" href={"/"+lang}>{t("المنصة","Platform")}<ArrowUpRight aria-hidden /></Link>
        <HelpPreferences/>
      </nav>
    </div></header>
    {!guide ? <main id="help-content" tabIndex={-1} className="hc-wrap hc-index">
      <div className="hc-hero">
        <div className="hc-hero-copy">
          <div className="hc-kicker"><span/><BookOpen aria-hidden />{t("دليل عرب كود","The Arab Code guide")}</div>
          <h1>{t("إزاي نقدر نساعدك؟","How can we help?")}</h1>
          <p>{t("دليل عملي للحساب والنشر والمشاريع. ابحث عن إجابة أو اختار القسم اللي يناسبك.","Straightforward guides for your account, publishing, and projects. Search for an answer or browse by topic.")}</p>
          <HelpSearch lang={lang} entries={entries} prominent/>
        </div>
        <div className="hc-hero-art" aria-hidden="true"><div className="hc-art-back"/><div className="hc-art-doc"><BookOpen/><i/><i/><i/></div><div className="hc-art-chip"><CodeXml/></div></div>
      </div>
      <div className="hc-sections-head"><h2>{t("المقالات حسب القسم","Browse by topic")}</h2><span>{new Intl.NumberFormat(lang).format(helpGuides.length)} {t("مقالات","articles")}</span></div>
      <div className="hc-categories">
        {helpGroups.map(({id,title,summary})=>{
          const Icon=icons[id];
          return <section id={id} className="hc-category" key={id}>
            <span className="hc-category-icon"><Icon aria-hidden /></span><h3>{title[lang]}</h3><p>{summary[lang]}</p>
            <ul>{helpGuides.filter(g=>g.group===id).map(g=><li key={g.slug}><Link href={helpPath(lang,g.slug)}>{g.title[lang]}<Chevron aria-hidden /></Link></li>)}</ul>
          </section>;
        })}
      </div>
      <SupportCallout lang={lang}/>
    </main> : <main id="help-content" tabIndex={-1} className="hc-wrap hc-article-shell">
      <aside className="hc-rail"><CollectionNav lang={lang} current={guide}/></aside>
      <div className="hc-article-main">
        <details className="hc-mobile-collections"><summary>{t("تصفّح أقسام المقالات","Browse article collections")}</summary><CollectionNav lang={lang} current={guide}/></details>
        <nav className="hc-breadcrumb" aria-label={t("مسار المقال","Breadcrumb")}>
          <ol><li><Link href={root}>{t("مركز المساعدة","Help center")}</Link></li>
            <li><Chevron aria-hidden /><Link href={root+"#"+group?.id}>{group?.title[lang]}</Link></li>
            <li aria-current="page"><Chevron aria-hidden /><span>{guide.title[lang]}</span></li></ol>
        </nav>
        <article className="hc-article">
          <header className="hc-article-title">
            <div className="hc-kicker"><BookOpen aria-hidden />{group?.title[lang]}</div>
            <h1>{guide.title[lang]}</h1>
            <p>{guide.summary[lang]}</p>
            <time dateTime={firstPublished}>{t("نُشر في","Published")} {new Intl.DateTimeFormat(en?"en-GB":"ar-EG",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(firstPublished))}</time>
          </header>
          {guide.sections.map(s=><section key={s.id} id={s.id} className="hc-article-section"><h2>{s.title[lang]}</h2><p>{s.body[lang]}</p></section>)}
          <SupportCallout lang={lang}/>
        </article>
        <section className="hc-related" aria-label={t("مقالات مرتبطة","Related articles")}>
          <h2>{t("اقرأ كمان","Related articles")}</h2>
          <ul>{related?.map(g=><li key={g.slug}><Link href={helpPath(lang,g.slug)}>{g.title[lang]}<Chevron aria-hidden /></Link></li>)}</ul>
        </section>
      </div>
      <aside className="hc-toc"><nav aria-label={t("في المقال ده","On this page")}><h2>{t("في المقال ده","On this page")}</h2><ul>
        {guide.sections.map(s=><li key={s.id}><a href={"#"+s.id}>{s.title[lang]}</a></li>)}
      </ul></nav></aside>
    </main>}
    <HelpFooter lang={lang}/>
  </div>;
}
function SupportCallout({lang}: {lang:HelpLang}) {
  const en=lang==="en";
  return <aside className="hc-support"><CircleHelp aria-hidden /><div>
    <h2>{en?"Need a hand?":"لسه محتاج مساعدة؟"}</h2>
    <p>{en?"Send a new email with a description of the issue. Please leave out attachments.":"ابعت رسالة جديدة فيها وصف المشكلة من غير مرفقات."}</p>
  </div><a href={supportMail}>{en?"Email support":"راسل الدعم"}<ArrowUpRight aria-hidden /></a></aside>;
}
