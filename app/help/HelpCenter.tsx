import Link from "next/link";
import { ArrowUpRight, BookOpen, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, CodeXml, FileText, Headphones, Mail, MessageCircle, Send, ShieldCheck, UserRound, ShieldAlert, MessagesSquare } from "lucide-react";
import { helpGroups, helpGuides, helpIndex, helpPath, sectionLink, type HelpLang } from "../../lib/help-content";
import { articleShare } from "../../lib/help-sharing";
import { supportAddress } from "../../lib/support-mail";
import { PlatformBrand } from "../hub/PlatformBrand";
import { HelpSearch } from "./HelpSearch";
import { HelpPreferences } from "./HelpPreferences";
import { ArticleShare, ArticleMenu } from "./HelpArticleControls";
import "../hub/portal.css";
import "./help.css";

const companyLogo: string | null = null;
const icons = {account: ShieldCheck, works:CodeXml, profiles:UserRound, safety:ShieldAlert, community:MessagesSquare, support:Headphones} as const;
type Guide = (typeof helpGuides)[number];
const supportMail = "mailto:" + supportAddress;
const supportChannels = [
  {href:"https://discord.gg/aBxqTvYp2",name:{ar:"سيرفر ديسكورد",en:"Discord server"},icon:MessagesSquare},
  {href:"https://t.me/arab_code1",name:{ar:"جروب تيليجرام",en:"Telegram group"},icon:Send},
  {href:"https://chat.whatsapp.com/JvIsngFNWwIEvacsMqKUzX?s=cl&p=a&iam=2",name:{ar:"جروب واتساب",en:"WhatsApp group"},icon:MessageCircle},
] as const;
const supportPath = (lang:HelpLang) => helpPath(lang,"contact-support")+"#support-channels";
const firstPublished = "2026-12-19";

function HelpFooter({lang}: {lang:HelpLang}) {
  const en=lang==="en";
  return <footer className="hc-footer"><div className="hc-wrap hc-footer-inner">
    <div className="hc-company" dir="ltr">
      {companyLogo && <img src={companyLogo} width="120" height="32" alt="Bmg, Inc."/>}
      <small>© 2026 Bmg, Inc.</small>
    </div>
    <nav aria-label={en?"Help footer":"روابط مركز المساعدة"}>
      <Link href={helpPath(lang)}>{en?"Help center":"مركز المساعدة"}</Link>
      <Link href={"/"+lang}>{en?"Arab Code":"المنصة"}</Link>
      <Link href={"/"+lang+"/privacy"}>{en?"Privacy":"الخصوصية"}</Link>
      <Link href={supportPath(lang)}>{en?"Support channels":"قنوات الدعم"}</Link>
      <a href={supportMail}>{en?"Email support":"راسل الدعم"}</a>
    </nav>
  </div></footer>;
}
function CollectionNav({lang, current}: {lang:HelpLang; current:Guide}) {
  return <nav className="hc-collections" aria-label={lang==="en"?"Article collections":"أقسام المقالات"}>
    <Link className="ac-soft hc-collections-home" href={helpPath(lang)}><BookOpen aria-hidden/>{lang==="en"?"All collections":"كل الأقسام"}</Link>
    {helpGroups.map(({id,title})=>{
      const Icon=icons[id];
      return <details key={id} open={current.group===id} className="hc-nav-group">
        <summary><Icon aria-hidden/><span>{title[lang]}</span><ChevronDown className="hc-chevron" aria-hidden/></summary>
        <ul>{helpGuides.filter(g=>g.group===id).map(g=><li key={g.slug}><Link aria-current={current.slug===g.slug?"page":undefined} href={helpPath(lang,g.slug)}>{g.title[lang]}</Link></li>)}</ul>
      </details>;
    })}
  </nav>;
}

export function HelpCenter({lang, guide}: {lang:HelpLang; guide?:Guide}) {
  const en=lang==="en", t=(ar:string,english:string)=>en?english:ar;
  const root=helpPath(lang), entries=helpIndex(lang), Chevron=en?ChevronRight:ChevronLeft;
  const group=guide && helpGroups.find(g=>g.id===guide.group);
  const share=guide && articleShare(lang,guide.slug);
  const related=guide && helpGuides.filter(g=>g.slug!==guide.slug).sort((a,b)=>Number(b.group===guide.group)-Number(a.group===guide.group)).slice(0,3);
  return <div className="ac ac-guest hc">
    <a className="hc-skip" href="#help-content">{t("انتقل للمحتوى","Skip to content")}</a>
    <header className="ac-top hc-top">
      {guide && <ArticleMenu key={guide.slug} lang={lang}><CollectionNav lang={lang} current={guide}/></ArticleMenu>}
      <PlatformBrand href={root} label={t("عرب كود، مركز المساعدة","Arab Code Help Center")}/>
      <span className="hc-top-label">{t("مركز المساعدة","Help center")}</span>
      <HelpSearch lang={lang} entries={entries}/>
      <Link className="ac-btn hc-platform" aria-label={t("افتح المنصة","Open the platform")} href={"/"+lang}><span>{t("المنصة","Platform")}</span><ArrowUpRight aria-hidden/></Link>
      <HelpPreferences/>
    </header>
    {!guide ? <main id="help-content" tabIndex={-1} className="ac-main hc-index">
      <section className="ac-box hc-intro">
        <div className="hc-kicker"><BookOpen aria-hidden/>{t("دليل عرب كود","The Arab Code guide")}</div>
        <h1>{t("إزاي نقدر نساعدك؟","How can we help?")}</h1>
        <p>{t("ابحث عن إجابة، من إنشاء حساب ونشر مشروع لحد الخصوصية والتحذيرات والاستئناف.","Search for an answer, from creating an account and publishing to privacy, warnings, and appeals.")}</p>
        <HelpSearch lang={lang} entries={entries} prominent/>
      </section>
      <div className="ac-between hc-sections-head"><h2>{t("المقالات حسب القسم","Browse by topic")}</h2><small>{new Intl.NumberFormat(lang).format(helpGuides.length)} {t("مقالات","articles")}</small></div>
      <div className="hc-categories">
        {helpGroups.map(({id,title,summary})=>{
          const Icon=icons[id];
          return <section id={id} className="ac-box hc-category" key={id}>
            <span className="hc-category-icon"><Icon aria-hidden/></span><h3>{title[lang]}</h3><p>{summary[lang]}</p>
            <ul>{helpGuides.filter(g=>g.group===id).map(g=><li key={g.slug}><Link href={helpPath(lang,g.slug)}>{g.title[lang]}<Chevron aria-hidden/></Link></li>)}</ul>
          </section>;
        })}
      </div>
      <SupportCallout lang={lang} showChannels/>
    </main> : <main id="help-content" tabIndex={-1} className="hc-article-shell">
      <aside className="hc-rail"><CollectionNav lang={lang} current={guide}/></aside>
      <div className="hc-article-main">
        <nav className="hc-breadcrumb" aria-label={t("مسار المقال","Breadcrumb")}>
          <ol><li><Link href={root}>{t("كل الأقسام","All collections")}</Link></li>
            <li><Chevron aria-hidden/><Link href={root+"#"+group?.id}>{group?.title[lang]}</Link></li>
            <li aria-current="page"><Chevron aria-hidden/><span>{guide.title[lang]}</span></li></ol>
        </nav>
        <article className="ac-box hc-article">
          <header className="hc-article-title">
            <h1>{guide.title[lang]}</h1>
            <p>{guide.summary[lang]}</p>
            <div className="hc-article-tools">
              <time dateTime={firstPublished}>{t("نُشر في","Published")} {new Intl.DateTimeFormat(en?"en-GB":"ar-EG",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(firstPublished))}</time>
              {share && <ArticleShare key={share.slug} lang={lang} article={share}/>}
            </div>
          </header>
          {guide.sections.map(s=>{
            const link=sectionLink(s,lang);
            return <section key={s.id} id={s.id} className="hc-article-section">
              <h2>{s.title[lang]}</h2><p>{s.body[lang]}</p>
              {s.code && <pre tabIndex={0} aria-label={t("مثال كود","Code example")} className="hc-code" dir="ltr"><code>{s.code.source}</code></pre>}
              {link && <div className="ac-row hc-section-link"><Link className="ac-soft" href={link.href}>{link.label}</Link></div>}
            </section>;
          })}
          <SupportCallout lang={lang} showChannels={guide.slug==="contact-support"}/>
        </article>
        <section className="hc-related" aria-label={t("مقالات مرتبطة","Related articles")}>
          <h2>{t("مقالات مرتبطة","Related articles")}</h2>
          <ul>{related?.map(g=><li key={g.slug}><Link href={helpPath(lang,g.slug)}><FileText aria-hidden/>{g.title[lang]}<Chevron className="hc-related-arrow" aria-hidden/></Link></li>)}</ul>
        </section>
      </div>
    </main>}
    <HelpFooter lang={lang}/>
  </div>;
}
function SupportCallout({lang,showChannels=false}: {lang:HelpLang; showChannels?:boolean}) {
  const en=lang==="en";
  return <aside className={showChannels?"hc-support hc-support-directory":"hc-support"} id={showChannels?"support-channels":undefined} aria-labelledby="hc-support-title">
    <CircleHelp aria-hidden/><div className="hc-support-copy">
      <h2 id="hc-support-title">{showChannels?(en?"Talk to Arab Code support":"قنوات دعم عرب كود"):(en?"Need a hand?":"لسه محتاج مساعدة؟")}</h2>
      <p>{en?"For account issues or anything private, send a new email without attachments.":"لو المشكلة تخص حسابك أو فيها بيانات خاصة، ابعت رسالة جديدة للدعم من غير مرفقات."}</p>
    </div>
    <a className="ac-soft" href={supportMail}><Mail aria-hidden/>{en?"Email support":"بريد الدعم"}<ArrowUpRight aria-hidden/></a>
    {showChannels?<div className="hc-support-social">
      <ul aria-label={en?"Community support":"قنوات التواصل"}>
        {supportChannels.map(({href,name,icon:Icon})=><li key={href}>
          <a className="ac-soft" href={href} target="_blank" rel="noopener noreferrer"><Icon aria-hidden/>{name[lang]}<ArrowUpRight aria-hidden/></a>
        </li>)}
      </ul>
      <p>{en?"Don't share passwords, verification codes, or account details in group chats.":"ما تشاركش كلمة المرور، أكواد التحقق، أو بيانات حسابك في الجروبات."}</p>
    </div>:<Link className="ac-soft" href={supportPath(lang)}>{en?"All support channels":"كل قنوات الدعم"}</Link>}
  </aside>;
}
