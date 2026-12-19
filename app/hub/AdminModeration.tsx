"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpLeft, ArrowUpRight, CircleAlert, Clock3, Flag, Layers3, MessageCircle, Search, ShieldCheck } from "lucide-react";
import { useText } from "./Components";
import { useDecision } from "../Decision";
import { AdminBlockTitle, AdminEmpty } from "./AdminSurface";
import { AdminLoading, type AdminLoadingVariant } from "./AdminLoading";
import { AdminCharts } from "./AdminCharts";
import { AdminPlatformAnalytics, PlatformTotals } from "./AdminPlatformOverview";
import type { PlatformAnalytics } from "../../lib/platform-analytics";
import type { AdminRole } from "../../lib/auth/admin";

const endpoint = "/api/admin/moderation";
export type ModerationAccount = { handle: string; displayName: string; role: string; banUntil: number | null };
type Overview = { users: number; works: number; live: number; pending: number; reports: number; banned: number; premoderation: boolean };
type Work = { id: string; title: string; summary?: string; handle: string; kind: string; state: "live" | "hidden" | "pending" | "deleted"; updated: number };
type Report = { id: string; item: string; source?: "guardian" | "agent"; kind?: "work" | "comment" | "chat"; category?: string; targetState?: "live" | "pending" | null; handle?: string; displayName?: string; comment?: string; commentText?: string | null; canWarn?: number; reason: string; state: "open" | "closed"; created: number };
type ModeratedComment = { id: string; item: string; handle: string; message: string; created: number; canWarn?: number };
type Action =
  | { type: "ban"; handle: string; until: number | null }
  | { type: "warn"; handle: string; message: string }
  | { type: "work"; id: string; action: "hide" | "restore" | "delete" | "approve"; message?: string }
  | { type: "comment"; id: string; action: "approve" | "delete" }
  | { type: "comment"; id: string; item: string; action: "delete-live" }
  | { type: "comment"; id: string; item: string; action: "warn"; message: string }
  | { type: "report"; id: string; action: "close" | "reopen" }
  | { type: "premoderation"; enabled: boolean };
type View = "overview" | "analytics" | "works" | "reports" | "accounts" | "comments" | "live-comments";
type Data = { role: AdminRole; overview?: Overview; analytics?: PlatformAnalytics; works?: Work[]; reports?: Report[]; guardianConfigured?: boolean; accounts?: ModerationAccount[]; comments?: ModeratedComment[]; "live-comments"?: ModeratedComment[] };

export async function readModeration(view: View, q = "", signal?: AbortSignal): Promise<Data> {
  const response = await fetch(endpoint + "?" + new URLSearchParams({ view, ...(q && { q }) }), { signal, cache: "no-store" });
  if (!response.ok) throw response.status;
  const data: Data = await response.json();
  if (!data || typeof data !== "object" || !["owner", "moderator"].includes(data.role)) throw 503;
  return data;
}

export function adminError(code: unknown, en: boolean) {
  switch (code) {
    case 400: return en ? "Check the details and try again." : "راجع التفاصيل وحاول تاني.";
    case 401:
    case 403: return en ? "You don’t have permission for this action." : "معندكش صلاحية للإجراء ده.";
    case 404: return en ? "This item is no longer available." : "العنصر ده مش موجود دلوقتي.";
    case 409: return en ? "This item has changed. Refresh and try again." : "العنصر اتغيّر. حدّث الصفحة وحاول تاني.";
    case 429: return en ? "Too many requests. Wait a moment and try again." : "طلبات كتير. استنى شوية وحاول تاني.";
    default: return en ? "Could not complete the request. Try again." : "تعذّر تنفيذ الطلب. حاول تاني.";
  }
}

function useAction(after?: () => void) {
  const { t, en } = useText();
  const decision = useDecision();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  async function apply(action: Action, confirm?: Parameters<typeof decision.ask>[0]) {
    if (busy.current) return false;
    busy.current = true;
    try {
      if (confirm && !(await decision.ask(confirm))) return false;
      setPending(true);
      setMessage("");
      setFailure("");
      const response = await fetch(endpoint, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action),
      });
      if (!response.ok) throw response.status;
      if ((await response.json()).ok !== true) throw 503;
      setMessage(t("تم الحفظ.", "Saved."));
      after?.();
      return true;
    } catch (error) {
      setFailure(adminError(error, en));
      return false;
    } finally {
      setPending(false);
      busy.current = false;
    }
  }
  const feedback = <>{decision.modal}{message && <p className="ac-admin-note" role="status">{message}</p>}{failure && <p className="ac-admin-error" role="alert">{failure}</p>}</>;
  return { apply, feedback, pending };
}

function useView(view: Exclude<View, "accounts">, q = "") {
  const [version, setVersion] = useState(0);
  const [result,setResult] = useState<{request:string;data?:Data;failure?:unknown}>();
  const request=JSON.stringify([view,q,version]);
  const refresh = () => setVersion(n => n + 1);
  useEffect(() => {
    const ctrl = new AbortController();
    readModeration(view, q, ctrl.signal).then(data => {
      if (!ctrl.signal.aborted) setResult({request,data});
    }).catch(failure => {
      if (!ctrl.signal.aborted) setResult({request,failure});
    });
    return () => ctrl.abort();
  }, [view,q,request]);
  const value=result?.request===request?result:undefined;
  return { data:value?.data, failure:value?.failure, refresh };
}

function ViewState({ failure, refresh, variant }: { failure: unknown; refresh: () => void; variant?:AdminLoadingVariant }) {
  const { en, t } = useText();
  return failure ? <div className="ac-box ac-admin-results">
    <p className="ac-admin-error" role="alert">{adminError(failure, en)}</p>
    <button className="ac-soft" type="button" onClick={refresh}>{t("حاول تاني", "Try again")}</button>
  </div> : <AdminLoading en={en} variant={variant} />;
}

export function AdminOverview({ open }: { open: (target: "accounts" | "content" | "reports") => void }) {
  const { data, failure, refresh } = useView("overview");
  const analytics = useView("analytics");
  const { t, en } = useText();
  const overview = data?.overview;
  if (!overview || failure) return failure ? <ViewState {...{ failure, refresh }} /> : <AdminLoading en={en} variant="overview" />;
  const numbers = new Intl.NumberFormat(en ? "en" : "ar-EG");
  const Arrow = en ? ArrowUpRight : ArrowUpLeft;
  const detail = analytics.data?.analytics;
  const reviewSummary = detail
    ? t(`أعمال: ${numbers.format(detail.queue.pendingWorks)} · تعليقات: ${numbers.format(detail.queue.pendingComments)}`,
        `Work: ${numbers.format(detail.queue.pendingWorks)} · Comments: ${numbers.format(detail.queue.pendingComments)}`)
    : t("أعمال وتعليقات محتاجة قرار", "Work and comments needing a decision");
  const tasks = [
    [t("بانتظار المراجعة", "Awaiting review"), reviewSummary, overview.pending, Clock3, "content", "review"],
    [t("بلاغات مفتوحة", "Open reports"), t("بلاغات مستنية متابعة","Reports needing follow-up"), overview.reports, Flag, "reports", "reports"],
    [t("حسابات موقوفة", "Suspended accounts"), t("إيقاف مؤقت أو دائم","Temporary or permanent"), overview.banned, CircleAlert, "accounts", "suspensions"],
  ] as const;
  return <>
    <PlatformTotals values={overview} open={open} />
    <section aria-label={t("طابور الإشراف","Moderation queue")} className="ac-admin-queue">
      {tasks.map(([label, note, value, Icon, target, kind]) => <button type="button" className="ac-box ac-admin-metric" data-metric={kind} key={kind} onClick={() => open(target)}>
        <span className="ac-admin-metric-top"><Icon aria-hidden /><Arrow aria-hidden /></span>
        <strong>{Number.isFinite(value) ? numbers.format(value) : "—"}</strong>
        <b>{label}</b><span className={"ac-admin-metric-note"+(kind==="review"&&detail?" ac-admin-review-counts":"")}>{note}</span>
      </button>)}
    </section>
    {detail ? <AdminPlatformAnalytics data={detail} live={overview.live} /> :
      analytics.failure || analytics.data ? <>
        <div className="ac-box ac-overview-fallback">
          <p className="ac-overview-note" role="status">{t("الملخص ظاهر، لكن تفاصيل التوزيع والنشاط مش متاحة حاليًا.", "Totals are available, but the detailed breakdown and activity are currently unavailable.")}</p>
          <button className="ac-soft" type="button" onClick={analytics.refresh}>{t("إعادة تحميل التفاصيل", "Reload details")}</button>
        </div>
        <AdminCharts values={overview} open={open} />
      </> : <AdminLoading en={en} variant="analytics" />}


    <div className="ac-box ac-admin-review-summary">
      <ShieldCheck aria-hidden />
      <p>{overview.premoderation
        ? t("المراجعة قبل النشر مفعّلة.", "Review before publication is on.")
        : t("المراجعة قبل النشر غير مفعّلة.", "Review before publication is off.")}</p>
      <button className="ac-soft" type="button" onClick={() => open("content")}>{t("عرض المحتوى", "View content")}</button>
    </div>
  </>;
}

export function AccountModeration({ account, onChange }: { account: ModerationAccount; onChange?: () => void }) {
  const { en, t } = useText();
  const [banUntil, setBanUntil] = useState(account.banUntil);
  const [duration, setDuration] = useState("24");
  const [warning, setWarning] = useState("");
  const actions = useAction(onChange);
  const suspended = banUntil === 0 || (banUntil !== null && banUntil > Date.now());
  const access = suspended ? banUntil === 0 ? t("إيقاف دائم", "Permanently suspended") :
    t("موقوف لحد ", "Suspended until ") + new Date(banUntil!).toLocaleString(en ? "en" : "ar-EG") :
    t("الحساب نشط", "Account active");
  async function ban(until: number | null) {
    const stop = until !== null;
    if (await actions.apply({ type: "ban", handle: account.handle, until }, {
      kind: "unpublish", title: stop ? t("إيقاف الحساب؟", "Suspend this account?") : t("إلغاء الإيقاف؟", "Restore account access?"),
      description: stop ? t("الإجراء هيوقف دخول صاحب الحساب للمنصة.", "This will suspend the account’s access to the platform.") :
        t("صاحب الحساب يقدر يستخدم المنصة تاني.", "The account will regain access to the platform."),
      action: stop ? t("أوقف الحساب", "Suspend account") : t("ألغي الإيقاف", "Restore access"),
      preview: "@" + account.handle,
    })) setBanUntil(until);
  }
  async function warn() {
    const message = warning.trim();
    if (!message) return;
    if (await actions.apply({ type: "warn", handle: account.handle, message }, {
      kind: "publish", title: t("إرسال تحذير خاص؟", "Send a private warning?"),
      description: t("التحذير هيظهر لصاحب الحساب بس داخل المنصة، مش هيتنشر.", "Only the account owner will receive it in the app. It will not be published."),
      action: t("أرسل التحذير", "Send warning"), preview: message,
    })) setWarning("");
  }
  return <details className="ac-admin-expand">
    <summary>{t("الوصول والتحذيرات", "Access and warnings")} <small>{access}</small></summary>
    <div className="ac-admin-results">
      {suspended ? <button type="button" className="ac-soft" disabled={actions.pending} onClick={() => void ban(null)}>{t("إلغاء الإيقاف", "Restore access")}</button> :
        <div className="ac-admin-control"><label>{t("مدة الإيقاف", "Suspension duration")}
          <select value={duration} onChange={e => setDuration(e.target.value)}>
            <option value="24">{t("٢٤ ساعة", "24 hours")}</option>
            <option value="168">{t("٧ أيام", "7 days")}</option>
            <option value="720">{t("٣٠ يوم", "30 days")}</option>
            <option value="permanent">{t("دائم", "Permanent")}</option>
          </select>
        </label><button type="button" className="ac-soft" disabled={actions.pending}
          onClick={() => void ban(duration === "permanent" ? 0 : Date.now() + Number(duration) * 3_600_000)}>{t("إيقاف الحساب", "Suspend account")}</button></div>}
      <label className="ac-admin-field">{t("تحذير خاصّ داخل المنصة", "Private in-app warning")}
        <textarea value={warning} onChange={e => setWarning(e.target.value)} maxLength={720} rows={3} dir="auto" />
      </label>
      <button type="button" className="ac-soft" disabled={actions.pending || !warning.trim()} onClick={() => void warn()}>{t("راجع التحذير", "Review warning")}</button>
      {actions.feedback}
    </div>
  </details>;
}

export function AdminContent() {
  const { t, path } = useText();
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("all");
  const overview = useView("overview");
  const works = useView("works", query);
  const actions = useAction(() => { works.refresh(); overview.refresh(); });
  const [queue, openQueue] = useState<"works" | "comments">("works");
  const [noticeByWork, setNoticeByWork] = useState<Record<string,string>>({});
  const shown = works.data?.works?.filter(work => filter === "all" || work.state === filter);
  const global = overview.data?.overview?.premoderation;
  const labels = { live: t("منشور", "Published"), pending: t("بانتظار المراجعة", "Awaiting review"), hidden: t("مخفي", "Hidden"), deleted: t("محذوف", "Deleted") };
  function act(work: Work, action: Extract<Action, { type: "work" }>["action"]) {
    const words = { approve: t("اعتماد النشر", "Approve publication"), restore: t("إظهار", "Restore"), hide: t("إخفاء", "Hide"), delete: t("حذف", "Delete") };
    const message = action === "hide" || action === "delete" ? noticeByWork[work.id]?.trim() : "";
    return actions.apply({ type: "work", id: work.id, action, ...(message ? {message} : {}) }, {
      kind: action === "delete" ? "remove" : "unpublish",
      title: words[action], preview: message ? work.title + "\n\n" + message : work.title, action: words[action],
      description: action === "delete" ? t("هتحذف العمل ده من المنصة بعد التأكيد.", "Confirm to delete this work from the platform.") :
        t("راجع عنوان العمل قبل تأكيد الإجراء.", "Check the work title before confirming."),
    });
  }
  return <>
    <section className="ac-box ac-admin-results ac-admin-pane">
      <AdminBlockTitle icon={ShieldCheck} title={t("المراجعة قبل النشر", "Review before publication")}/>
      <p>{t("لما الإعداد ده يشتغل، الأعمال والتعليقات الجديدة تستنى موافقة الإدارة. لو صاحب عمل منشور حفظ تعديل للنشر، العمل يختفي لحد اعتماد التعديل.", "When on, new work and comments wait for approval. Editing a published work takes it offline until staff approve the edit.")}</p>
      {typeof global === "boolean" && !overview.failure && (
        <button type="button" className="ac-soft" disabled={actions.pending} onClick={() => void actions.apply({ type: "premoderation", enabled: !global }, {
          kind: "unpublish", title: t("تغيير إعداد المراجعة العامة؟", "Change the global review setting?"),
          description: global ? t("العناصر اللي في قائمة المراجعة مش هتتنشر تلقائيًا.", "Items already queued will not publish automatically.") : t("تعديل عمل منشور ممكن يخفيه مؤقتًا لحد الموافقة.", "Editing published work can take it offline until approval."),
          action: global ? t("إيقاف المراجعة", "Turn review off") : t("تفعيل المراجعة", "Turn review on"),
        })}>{global ? t("إيقاف المراجعة", "Turn review off") : t("تفعيل المراجعة", "Turn review on")}</button>)}
      {!!overview.failure && <ViewState failure={overview.failure} refresh={overview.refresh} />}
    </section>
    <nav className="ac-admin-nav" aria-label={t("قوائم مراجعة المحتوى", "Content review queues")}>
      <button className="ac-soft" type="button" aria-pressed={queue === "works"} onClick={() => openQueue("works")}>{t("الأعمال", "Work")}</button>
      <button className="ac-soft" type="button" aria-pressed={queue === "comments"} onClick={() => openQueue("comments")}>{t("التعليقات المعلّقة", "Pending comments")}</button>
    </nav>
    {actions.feedback}
    {queue === "comments" ? <AdminCommentsQueue /> : <>
    <form role="search" className="ac-box ac-admin-search" onSubmit={e => { e.preventDefault(); setQuery(draft.trim()); }}>
      <label htmlFor="admin-work-search">{t("ابحث في المحتوى", "Search work")}</label>
      <div className="ac-admin-search-controls"><input id="admin-work-search" value={draft} onChange={e => setDraft(e.target.value)} type="search" dir="auto" maxLength={80} />
        <button className="ac-btn" type="submit"><Search aria-hidden /> {t("بحث", "Search")}</button></div>
      <label className="ac-admin-field">{t("حالة العمل", "Work status")} <select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">{t("الكل", "All")}</option>
        {Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
    </form>
    {!shown || works.failure ? <ViewState failure={works.failure} refresh={works.refresh} variant="works" /> :
      shown.length === 0 ? <AdminEmpty icon={Layers3} title={t("مفيش أعمال مطابقة.", "No matching work.")}/> :
        <ul className="ac-admin-list">{shown.map(work => {
          const buttons: { cmd: "hide" | "restore" | "approve" | "delete"; label: string }[] =
            work.state === "live" ? [{ cmd: "hide", label: t("إخفاء", "Hide") }] :
              work.state === "hidden" ? [{ cmd: "restore", label: t("إظهار", "Restore") }] :
                work.state === "pending" ? [{ cmd: "approve", label: t("اعتماد النشر", "Approve publication") }] : [];
          if (work.state !== "deleted") buttons.push({ cmd: "delete", label: t("حذف", "Delete") });
          return <li className="ac-box ac-admin-results ac-admin-case" data-case-state={work.state} key={work.id}>
            <div className="ac-admin-account-top">
              {work.state === "live" ? <Link href={path("work/" + work.id)}>{work.title}</Link> : <strong dir="auto">{work.title}</strong>}
              <small className="ac-admin-pill">{labels[work.state]}</small>
            </div>
            {work.handle && <small><bdi>@{work.handle}</bdi></small>}
            {work.summary && <p className="ac-admin-mail-text" dir="auto">{work.summary}</p>}
            {work.handle && work.handle !== "arabcode" && work.state !== "deleted" && <label className="ac-admin-field">
              {t("رسالة خاصة لصاحب العمل عند الإخفاء أو الحذف", "Private notice on hide or delete")}
              <textarea value={noticeByWork[work.id] || ""} rows={2} maxLength={720}
                placeholder={t("اختياري", "Optional")}
                onChange={e => setNoticeByWork(old => ({...old,[work.id]:e.target.value}))} dir="auto" />
            </label>}
            <div className="ac-admin-actions">{buttons.map(({ cmd, label }) =>
              <button className="ac-soft" type="button" key={cmd} disabled={actions.pending} onClick={() => void act(work, cmd)}>{label}</button>)}</div>
          </li>;
        })}</ul>}
    </>}
  </>;
}

function CommentAdminActions({ comment, live, actions }: {
  comment: ModeratedComment; live: boolean; actions: ReturnType<typeof useAction>;
}) {
  const { t } = useText();
  const [editing, setEditing] = useState(false);
  const [warning, setWarning] = useState("");
  const length = warning.trim().length;
  async function warn() {
    if (!length) return;
    if (await actions.apply({ type: "comment", id: comment.id, item: comment.item, action: "warn", message: warning.trim() }, {
      kind: "publish",
      title: t("إرسال تحذير خاص؟", "Send a private warning?"),
      description: t("الرسالة هتظهر لصاحب التعليق بس، داخل المنصة. التعليق مش هيتحذف بالإجراء ده.", "Only the commenter will receive this in the app. This does not remove the comment."),
      action: t("أرسل التحذير", "Send warning"), preview: "@" + comment.handle + "\n\n" + warning.trim(),
    })) { setWarning(""); setEditing(false); }
  }
  return <>
    <div className="ac-admin-actions">
      <button className="ac-soft" type="button" disabled={actions.pending} onClick={() => void actions.apply(
        live ? { type: "comment", id: comment.id, item: comment.item, action: "delete-live" } :
          { type: "comment", id: comment.id, action: "delete" }, {
          kind: "remove", title: t("حذف التعليق؟", "Delete this comment?"), action: t("احذف التعليق", "Delete comment"),
          description: live ? t("التعليق ده هيتحذف من المنصة. الردود عليه هتفضل موجودة.", "This removes this comment only. Replies will remain.") :
            t("التعليق ده هيتشال من قائمة المراجعة ومش هيتنشر.", "This removes the queued comment without publishing it."),
          preview: "@" + comment.handle + "\n\n" + comment.message,
        })}>{t("حذف التعليق", "Delete comment")}</button>
      {!!comment.canWarn && comment.handle && <button className="ac-soft" type="button" disabled={actions.pending}
        aria-expanded={editing} onClick={() => setEditing(v => !v)}>{t("إرسال تحذير", "Write warning")}</button>}
    </div>
    {editing && <div className="ac-admin-results">
      <label className="ac-admin-field">{t("رسالة خاصة إلى", "Private message to")} <bdi>@{comment.handle}</bdi>
        <textarea value={warning} onChange={e => setWarning(e.target.value)} rows={3} maxLength={720} dir="auto"/>
      </label>
      <button className="ac-soft" type="button" disabled={actions.pending || !length} onClick={() => void warn()}>{t("راجع التحذير", "Review warning")}</button>
    </div>}
  </>;
}

export function AdminCommentsQueue({ live = false }: { live?: boolean }) {
  const { t, path } = useText();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const view = live ? "live-comments" : "comments";
  const { data, failure, refresh } = useView(view, query);
  const actions = useAction(refresh);
  const comments = data?.[view];
  return <>
    {live && <form role="search" className="ac-box ac-admin-search" onSubmit={e => {
      e.preventDefault(); setQuery(search.trim());
    }}>
      <label htmlFor="admin-comment-search">{t("ابحث في التعليقات المنشورة بالنص أو باسم المستخدم", "Search published comments by text or username")}</label>
      <div className="ac-admin-search-controls"><input id="admin-comment-search" maxLength={80} dir="auto" type="search" value={search}
        onChange={e => setSearch(e.target.value)} /><button className="ac-btn" type="submit">{t("بحث","Search")}</button></div>
    </form>}
    {actions.feedback}
    {!comments || failure ? <ViewState {...{ failure, refresh }} variant="works"/> :
    comments.length === 0 ? <AdminEmpty icon={MessageCircle} title={live ? t("مفيش تعليقات منشورة في العرض ده.", "No published comments in this view.") :
      t("مفيش تعليقات مستنية مراجعة.", "No comments are awaiting review.")}/> :
      <ul className="ac-admin-list">{comments.map(comment => <li className="ac-box ac-admin-results" key={comment.id}>
        <small><bdi>@{comment.handle}</bdi></small>
        <p dir="auto" className="ac-admin-mail-text">{comment.message}</p>
        <div className="ac-admin-actions">
          <Link className="ac-soft" href={path("work/" + comment.item) + (live ? "#comment-" + comment.id : "")}>
            {live ? t("افتح التعليق", "Open comment") : t("افتح العمل", "Open work")}</Link>
          {!live && <button className="ac-soft" type="button" disabled={actions.pending}
            onClick={() => void actions.apply({ type: "comment", id: comment.id, action: "approve" }, {
              kind: "publish", title: t("اعتماد التعليق", "Approve comment"), action: t("اعتماد التعليق", "Approve comment"),
              description: t("راجع نص التعليق قبل تأكيد الإجراء.", "Review the comment before confirming."), preview: comment.message,
            })}>{t("اعتماد التعليق", "Approve comment")}</button>}
        </div>
        <CommentAdminActions {...{ comment, live, actions }}/>
      </li>)}</ul>}
  </>;
}

export function AdminReports() {
  const { t, en, path } = useText();
  const { data, failure, refresh } = useView("reports");
  const actions = useAction(refresh);
  const [filter, setFilter] = useState("open");
  const all = data?.reports;
  if (!all || failure) return <ViewState {...{ failure, refresh }} variant="reports"/>;
  const reports = all.filter(report => filter === "all" || report.state === filter);
  return <>
    <section className="ac-box ac-admin-results ac-admin-pane">
      <AdminBlockTitle icon={Flag} title={t("بلاغات تحتاج مراجعة بشرية", "Reports for human review")}
        note={t("إغلاق البلاغ مش معناه إخفاء المحتوى أو اتخاذ إجراء على الحساب.","Closing a report does not hide content or take action against an account.")}>
        <small className="ac-admin-pill">{new Intl.NumberFormat(en?"en":"ar-EG").format(reports.length)} {t("في العرض","in this view")}</small>
      </AdminBlockTitle>
      {data?.guardianConfigured===false && <p className="ac-admin-note" role="status">{t("حارس Groq مش شغّال: مفتاح الخدمة مش متاح للنسخة الحالية.", "Groq Guardian is paused: the API key is not available to this deployment.")}</p>}
      <label className="ac-admin-field">{t("حالة البلاغ", "Report status")} <select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="open">{t("مفتوحة", "Open")}</option>
        <option value="closed">{t("مغلقة", "Closed")}</option>
        <option value="all">{t("الكل", "All")}</option>
      </select></label>
    </section>
    {actions.feedback}
    {!reports.length ? <AdminEmpty icon={Flag} title={t("مفيش بلاغات في العرض ده.", "No reports in this view.")}/> :
      <ul className="ac-admin-list">{reports.map(report => {
        const chat = report.kind === "chat";
        const comment = !chat && (report.kind === "comment" || !!report.comment);
        const label = chat ? t("رسالة للمساعد", "Assistant message") : comment ? t("تعليق", "Comment") : t("عمل", "Work");
        const guardian = report.source === "guardian";
        const source = guardian ? t("حارس المحتوى", "Content Guardian") : t("وكيل المنصة", "Platform agent");
        const categories: Record<string, string> = {
          abuse: comment ? t("إساءة أو ألفاظ صريحة", "Abuse or explicit profanity") : t("إساءة أو مضايقة", "Abuse or harassment"),
          threat: t("تهديد", "Threat"),
          hate: t("خطاب كراهية", "Hate speech"),
          sexual_exploitation: t("استغلال جنسي", "Sexual exploitation"),
          fraud: t("احتيال", "Fraud"),
          doxxing: t("نشر بيانات شخصية", "Exposure of personal information"),
        };
        const category = report.category || report.reason;
        const title = guardian && Object.hasOwn(categories, category) ? categories[category] : report.reason;
        const linkToWork = !chat && !!report.item && (!guardian || report.targetState === "live");
        return <li className="ac-box ac-admin-results" key={report.id} data-case-state={report.state}>
          <div className="ac-admin-row-head">
            <strong dir="auto">{title}</strong>
            <small className="ac-admin-pill">{report.state==="open"?t("مفتوح","Open"):t("مغلق","Closed")}</small>
          </div>
          <small>{source} · {label}{report.targetState === "pending" && !chat ? " · " + t("في انتظار المراجعة", "Awaiting review") : ""}</small>
          {report.handle && (chat ? <bdi>@{report.handle}</bdi> :
            <Link href={path("u/"+report.handle)}>{report.displayName && <span dir="auto">{report.displayName} </span>}<bdi>@{report.handle}</bdi></Link>)}
          {chat && <small>{t("البلاغ فيه بيانات محدودة فقط، من غير نص الرسالة أو سجل المحادثة.","This report contains limited metadata only, not the message or chat history.")}</small>}
          {comment && <div className="ac-admin-comment-evidence">
            <small>{t("التعليق المُبلّغ عنه", "Reported comment")}</small>
            {report.commentText ? <blockquote dir="auto">{report.commentText}</blockquote> :
              <p>{t("التعليق مش متاح للعرض.", "The comment is no longer available.")}</p>}
          </div>}
          {comment && report.comment && report.commentText && (report.targetState === "live" || report.targetState === "pending") &&
            <CommentAdminActions live={report.targetState === "live"} actions={actions} comment={{
              id: report.comment, item: report.item, handle: report.handle || "", message: report.commentText,
              created: report.created, canWarn: report.canWarn,
            }}/>}
          <small>{new Date(report.created).toLocaleString(en ? "en" : "ar-EG")}</small>
          <div className="ac-admin-actions">
            {linkToWork && <Link className="ac-soft" href={path("work/" + report.item) + (comment && report.comment && report.commentText ? "#comment-" + report.comment : "")}>{comment && report.comment && report.commentText ? t("افتح التعليق", "Open comment") : t("افتح العمل", "Open work")}</Link>}
            <button className="ac-soft" type="button" disabled={actions.pending} onClick={() => void actions.apply({
              type: "report", id: report.id, action: report.state === "open" ? "close" : "reopen",
            })}>{report.state === "open" ? t("إغلاق البلاغ", "Close report") : t("إعادة فتح البلاغ", "Reopen report")}</button>
          </div>
        </li>;
      })}</ul>}
  </>;
}
