"use client";
import {Children,isValidElement,useId,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {ArrowDownUp,ChevronLeft,ChevronRight,Search,X,Layers,Inbox,History,Database,Activity,Star,Flag,FileText} from "lucide-react";
import {useText} from "./Components";

export function WindowBox({title,children,close,locked=false}:{title:ReactNode;children:ReactNode;close:()=>void;locked?:boolean}){
 const caption=useId(),ref=useRef<HTMLDialogElement>(null),{t}=useText();
 useLayoutEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[]);
 return <dialog className="cr-window" ref={ref} aria-labelledby={caption} onCancel={e=>{e.preventDefault();if(!locked)close()}} onClick={e=>{if(e.target===e.currentTarget&&!locked)close()}}>
 <div className="cr-top"><h2 id={caption}>{title}</h2><button type="button" aria-label={t("إغلاق","Close")} disabled={locked} onClick={close}><X/></button></div>
 <div className="cr-inner">{children}</div></dialog>
}
const icons={work:Layers,support:Inbox,log:History,db:Database,health:Activity,star:Star,report:Flag,appeal:FileText};
type Row={title:string;meta:string;status:string;kind:keyof typeof icons;children?:ReactNode;activate?:()=>void;disabled?:boolean;buttonRef?:(el:HTMLButtonElement|null)=>void};
export function RecordItem({title,meta,status,kind,children,activate,disabled,buttonRef}:Row){
 const {en}=useText(),[opened,set]=useState(false),Icon=icons[kind],Arrow=en?ChevronRight:ChevronLeft;
 const tone=/ناقص|مخفي|محذوف|missing|hidden|removed|incomplete/i.test(status)?"red":/جديدة|مفتوح|انتظار|مراجعة|pending|new|open|review/i.test(status)?"gold":"green";
 return <><button type="button" ref={buttonRef} disabled={disabled} className="cr-row" onClick={()=>activate?activate():set(true)}>
 <span><Icon/></span><span><strong dir="auto">{title}</strong><small>{meta}</small></span><span data-tone={tone}>{status}</span><Arrow/></button>
 {opened&&<WindowBox title={title} close={()=>set(false)}>{children}</WindowBox>}</>
}
export function Records({children,search=true}:{children:ReactNode;search?:boolean}){
 const {t}=useText(),[q,Q]=useState(""),[state,S]=useState(""),[rev,R]=useState(false);
 const items=Children.toArray(children).filter(el=>isValidElement<Row>(el)&&el.type===RecordItem) as React.ReactElement<Row>[];
 const states=Array.from(new Set(items.map(x=>x.props.status)));
 const rows=items.filter(({props:x})=>(!state||state===x.status)&&[x.title,x.meta,x.status].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
 return <div className="cr-list">
 <div className="cr-tools">{search&&<label className="cd-search"><Search/><input type="search" placeholder={t("بحث في السجلات","Search records")} value={q} onChange={e=>Q(e.target.value)}/></label>}
 <select aria-label={t("الحالة","Status")} value={state} onChange={e=>S(e.target.value)}><option value="">{t("كل الحالات","All statuses")}</option>{states.map(x=><option key={x}>{x}</option>)}</select>
 <button type="button" aria-label={t("عكس الترتيب","Reverse order")} aria-pressed={rev} onClick={()=>R(!rev)}><ArrowDownUp/></button></div>
 <div className="cr-box">{rev?rows.reverse():rows}{!rows.length&&<button type="button" onClick={()=>{Q("");S("")}}>{t("لا توجد نتائج · مسح البحث","No results · Reset")}</button>}</div></div>
}
