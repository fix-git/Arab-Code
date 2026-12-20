"use client";
import { withStatus } from "../../lib/error-status";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useDecision } from "../Decision";
import { useText } from "./Components";

export default function AdminDeleteAccount({handle,deleted}: {handle:string; deleted:()=>void}) {
  const {t,en}=useText();
  const decision=useDecision();
  const lock=useRef(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  async function remove() {
    if (lock.current) return;
    lock.current=true;
    setPending(true);
    setError("");
    const headers={"Content-Type":"application/json"};
    const endpoint="/api/admin/account-deletion";
    const permission=t("الحساب ده محمي أو صلاحيتك الحالية ما تسمحش بحذفه.", "This account is protected, or your current access does not allow deletion.");
    const issue=t("ما قدرناش نكمّل الحذف. حدّث الصفحة وتأكد من حالة الحساب قبل ما تحاول تاني.","Deletion could not be confirmed. Refresh and check the account before trying again.");
    try {
      const response=await fetch(endpoint,{method:"POST",headers,body:JSON.stringify({handle})});
      if (!response.ok) {setError(withStatus(response.status,response.status===403?permission:issue));return;}
      const {proof,count}=await response.json() as {proof?:string;count?:number};
      if (!proof || typeof count!=="number" || !Number.isSafeInteger(count) || count<0) throw Error();
      const n=new Intl.NumberFormat(en?"en":"ar-EG").format(count);
      if (!await decision.ask({
        kind:"remove",
        title:t("حذف الحساب نهائيًا؟","Permanently delete this account?"),
        description:t(
          `هيتحذف الحساب وملفه الشخصي، وتتقفل جلساته. الأعمال المرتبطة بالحساب (عددها ${n}) والتعليقات والإعجابات الخاصة به هتتحذف. الإجراء مش ممكن تتراجع عنه من اللوحة.`,
          `This removes the account and profile, ends all its sessions, and removes its work (count: ${n}), comments, and likes. You can’t undo this in the dashboard.`),
        action:t("احذف الحساب نهائيًا","Delete account permanently"),
        confirmText:"@"+handle,
      })) return;
      const removed=await fetch(endpoint,{method:"DELETE",headers,
        body:JSON.stringify({handle,proof,confirmation:"@"+handle})});
      if (!removed.ok) {
        const {error:code}=await removed.json().catch(()=>({}));
        setError(withStatus(removed.status,code==="busy"?
          t("في تعديل شغّال على صور الحساب. استنّى دقيقتين وحاول تاني.","This account’s photos are being updated. Wait two minutes and try again.") :
          code==="stale"?t("تأكيد الحذف انتهى. افتح التأكيد من جديد.","The deletion confirmation expired. Open it again.") :
          removed.status===403?permission:issue));
        return;
      }
      if ((await removed.json()).ok!==true) throw Error();
      deleted();
    } catch {
      setError(issue);
    } finally {
      lock.current=false;
      setPending(false);
    }
  }
  return <div className="ac-admin-control ac-admin-account-delete">
    <p>{t("حذف نهائي للحساب ومحتواه، مش حظر مؤقت.", "Permanently removes the account and its content. This is not a temporary ban.")}</p>
    <button className="ac-soft" type="button" disabled={pending} onClick={()=>void remove()}>
      <Trash2 aria-hidden size={16}/>{t("حذف الحساب","Delete account")}
    </button>
    {error && <p className="ac-admin-error" role="alert">{error}</p>}
    {decision.modal}
  </div>;
}
