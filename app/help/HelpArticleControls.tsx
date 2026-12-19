"use client";
import { useRef, useState, type ReactNode } from "react";
import { Check, Link2, Menu, X } from "lucide-react";
import type { HelpLang } from "../../lib/help-content";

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

export function ArticleLink({lang,url}: {lang:HelpLang;url:string}) {
  const en=lang==="en", [state,setState]=useState<"idle"|"done"|"fallback">("idle");
  return <div className="hc-share">
    <button className="ac-soft" type="button" onClick={async()=>{
      try { await navigator.clipboard.writeText(url);setState("done"); }
      catch { setState("fallback"); }
    }}>{state==="done"?<Check aria-hidden/>:<Link2 aria-hidden/>}{state==="done"?(en?"Copied":"اتنسخ"):(en?"Copy link":"نسخ رابط المقال")}</button>
    <span className="hc-hidden" role="status">{state==="done"?(en?"Article link copied":"اتنسخ رابط المقال"):""}</span>
    {state==="fallback" && <input dir="ltr" value={url} readOnly aria-label={en?"Article link":"رابط المقال"} onFocus={e=>e.currentTarget.select()}/>}
  </div>;
}
