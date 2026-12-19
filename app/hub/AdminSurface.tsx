import type { LucideIcon } from "lucide-react";

export function AdminBlockTitle({icon:Icon,title,note,children}:{icon:LucideIcon;title:string;note?:string;children?:React.ReactNode}) {
  return <div className="ac-admin-block-title">
    <span className="ac-admin-block-icon"><Icon aria-hidden /></span>
    <div><h3>{title}</h3>{note&&<p>{note}</p>}</div>
    {children&&<div className="ac-admin-block-extra">{children}</div>}
  </div>;
}

export function AdminEmpty({icon:Icon,title,note}:{icon:LucideIcon;title:string;note?:string}) {
  return <div className="ac-admin-empty-state" role="status">
    <span className="ac-admin-block-icon"><Icon aria-hidden /></span>
    <div><strong>{title}</strong>{note&&<p>{note}</p>}</div>
  </div>;
}
