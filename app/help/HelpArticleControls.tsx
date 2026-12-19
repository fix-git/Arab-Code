"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronDown, Copy, FileText, Link2, Menu, X } from "lucide-react";
import type { HelpLang } from "../../lib/help-content";
import { helpAgentPath, type articleShare } from "../../lib/help-sharing";
import { models } from "../../lib/models";
import { ShareModelIcon } from "./ShareModelIcon";

export function ArticleMenu({lang,children}: {lang:HelpLang;children:ReactNode}) {
  const en=lang==="en", drawer=useRef<HTMLDialogElement>(null);
  const title=en?"Article collections":"أقسام المقالات";
  return <>
    <button className="ac-icon hc-mobile-menu" type="button" aria-label={title} aria-haspopup="dialog"
      onClick={()=>drawer.current?.showModal()}><Menu aria-hidden/></button>
    <dialog className="ac-drawer hc-drawer" ref={drawer} aria-label={title}
      onClick={e=>{if(e.target===e.currentTarget||(e.target instanceof Element && e.target.closest("a"))) e.currentTarget.close();}}>
      <div>
        <div className="ac-sidehead"><strong>{title}</strong><button className="ac-icon" type="button" aria-label={en?"Close menu":"اقفل القائمة"} onClick={()=>drawer.current?.close()}><X aria-hidden/></button></div>
        {children}
      </div>
    </dialog>
  </>;
}

export function ArticleShare({lang,article}: {lang:HelpLang;article:NonNullable<ReturnType<typeof articleShare>>}) {
  const en=lang==="en",t=(ar:string,english:string)=>en?english:ar;
  const menu=useRef<HTMLDetailsElement>(null), fallback=useRef<HTMLTextAreaElement>(null);
  const [copied,setCopied]=useState(""), [manual,setManual]=useState("");
  useEffect(()=>{
    function dismiss(e:PointerEvent){if(menu.current&&!menu.current.contains(e.target as Node))menu.current.open=false;}
    document.addEventListener("pointerdown",dismiss);
    return ()=>document.removeEventListener("pointerdown",dismiss);
  },[]);
  useEffect(()=>{if(manual){fallback.current?.focus();fallback.current?.select();}},[manual]);
  async function copy(value:string,label:string){
    if(menu.current)menu.current.open=false;
    setManual("");
    try{await navigator.clipboard.writeText(value);setCopied(label);}
    catch{setCopied("");setManual(value);}
  }
  return <div className="hc-share" onKeyDown={e=>{
    if(e.key==="Escape"&&menu.current?.open){e.preventDefault();menu.current.open=false;menu.current.querySelector("summary")?.focus();}
  }}>
    <div className="hc-share-buttons">
      <button className="ac-soft" type="button" onClick={()=>void copy(article.markdown,t("اتنسخ نص المقال","Article copied"))}>
        {copied===t("اتنسخ نص المقال","Article copied")?<Check aria-hidden/>:<Copy aria-hidden/>}
        {t("نسخ نص المقال","Copy article")}
      </button>
      <details className="hc-share-menu" ref={menu}>
        <summary className="ac-soft" aria-label={t("خيارات مشاركة المقال","Article sharing options")}><ChevronDown aria-hidden/></summary>
        <div className="hc-share-pop">
          <small>{t("نسخ وعرض","Copy and view")}</small>
          <a href={"/"+lang+"/help/markdown/"+article.slug} rel="noreferrer" target="_blank"><FileText aria-hidden/>{t("عرض Markdown","View Markdown")}</a>
          <button type="button" onClick={()=>void copy(article.url,t("اتنسخ رابط المقال","Article link copied"))}><Link2 aria-hidden/>{t("نسخ الرابط","Copy link")}</button>
          <button type="button" onClick={()=>void copy(article.prompt,t("اتنسخ طلب الشرح","Explanation prompt copied"))}><Copy aria-hidden/>{t("نسخ طلب الشرح","Copy explanation prompt")}</button>
          <small>{t("اشرح المقال باستخدام","Explain with")}</small>
          {([{id:"chatgpt",name:"ChatGPT",href:article.chatGPT},{id:"claude",name:"Claude",href:article.claude}] as const).map(({id,name,href})=>
            <a key={id} href={href} target="_blank" rel="noopener noreferrer" onClick={()=>{if(menu.current)menu.current.open=false;}}>
              <ShareModelIcon id={id}/><bdi dir="ltr">{name}</bdi>
            </a>
          )}
          {models.map(m=><Link key={m.id} prefetch={false} href={helpAgentPath(lang,article.slug,m.id)} onClick={()=>{if(menu.current)menu.current.open=false;}}>
            <ShareModelIcon id={m.id}/><bdi dir="ltr">{m.name}</bdi>
          </Link>)}
        </div>
      </details>
    </div>
    {copied && <span className="hc-copy-status" role="status">{copied}</span>}
    {manual && <textarea ref={fallback} dir="auto" value={manual} readOnly rows={3} aria-label={t("انسخ النص يدويًا","Copy text manually")}/>}
  </div>;
}
