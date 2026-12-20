"use client";
import { withStatus } from "../../lib/error-status";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Inbox, MailOpen, RefreshCw } from "lucide-react";
import { useDecision } from "../Decision";
import { AdminLoading } from "./AdminLoading";
import { AdminBlockTitle, AdminEmpty } from "./AdminSurface";
import { useText } from "./Components";
import "./admin-support.css";

const endpoint = "/api/admin/support";
export const supportInboxAddress = "support@mail.arabcode.bmg-inc.web.id";
type Status = "new" | "read" | "resolved";
type Summary = { id: string; from: string; subject: string; received: number | string; status: Status };
type Ticket = Summary & { message: string; truncated?: boolean };
type Page = { tickets: Summary[]; next?: string | null };

function isSummary(value: unknown): value is Summary {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Summary>;
  return typeof row.id === "string" && row.id.length > 0 &&
    typeof row.from === "string" && typeof row.subject === "string" &&
    (typeof row.received === "number" || typeof row.received === "string") &&
    (row.status === "new" || row.status === "read" || row.status === "resolved");
}

function date(value: Summary["received"]) {
  const stamp = new Date(value);
  return Number.isFinite(stamp.getTime()) ? stamp : null;
}

function errorText(code: unknown, en: boolean) {
  return withStatus(code, supportMessage(code, en));
}

function supportMessage(code: unknown, en: boolean) {
  if (code === 401 || code === 403) return en ? "Only staff can open the support inbox." : "صندوق الدعم متاح لفريق الإدارة بس.";
  if (code === 404) return en ? "This message is no longer available." : "الرسالة دي مش متاحة دلوقتي.";
  if (code === 409) return en ? "This message has changed. Refresh and try again." : "حالة الرسالة اتغيّرت. حدّثها وحاول تاني.";
  if (code === 429) return en ? "Too many requests. Wait and try again." : "طلبات كتير. استنى شوية وحاول تاني.";
  return en ? "Could not complete the request. Try again." : "تعذّر تنفيذ الطلب. حاول تاني.";
}

async function request(query: URLSearchParams, init?: RequestInit) {
  const response = await fetch(endpoint + (query.size ? "?" + query : ""), { cache: "no-store", ...init });
  if (!response.ok) throw response.status;
  return response.json();
}

export function AdminSupport() {
  const { t, en } = useText();
  const decision = useDecision();
  const [listRequest, setListRequest] = useState({ revision: 0, after: "" });
  const [listResult, setListResult] = useState<{ revision: number; code?: unknown; next?: string }>();
  const [rows, setRows] = useState<Summary[]>([]);
  const [selected, setSelected] = useState<string>();
  const [detailRevision, reloadDetail] = useState(0);
  const [detail, setDetail] = useState<{ key: string; ticket?: Ticket; error?: unknown }>();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [actionError, setActionError] = useState("");
  const actionLock = useRef(false);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());
  const heading = useRef<HTMLHeadingElement>(null);
  const inbox = useRef<HTMLButtonElement>(null);
  const requestedFocus = useRef<string | undefined>(undefined);
  const list = listResult?.revision === listRequest.revision ? listResult : undefined;
  const key = JSON.stringify([selected, detailRevision]);
  const current = detail?.key === key ? detail : undefined;
  const selectedRow = rows.find(row => row.id === selected);
  const ticket = current?.ticket;
  const statuses = { new: t("جديدة", "New"), read: t("مقروءة", "Read"), resolved: t("مغلقة", "Resolved") };
  const Back = en ? ArrowLeft : ArrowRight;
  const Forward = en ? ChevronRight : ChevronLeft;
  const fmt = new Intl.DateTimeFormat(en ? "en" : "ar-EG", { dateStyle: "medium", timeStyle: "short" });

  useEffect(() => {
    const ctrl = new AbortController();
    const { after, revision } = listRequest;
    const query = new URLSearchParams(after ? { after } : {});
    request(query, { signal: ctrl.signal }).then((data: Page) => {
      if (!Array.isArray(data.tickets) || !data.tickets.every(isSummary)) throw 503;
      if (ctrl.signal.aborted) return;
      setRows(previous => after ? [...new Map([...previous, ...data.tickets].map(row => [row.id, row])).values()] : data.tickets);
      setListResult({ revision, next: typeof data.next === "string" && data.next !== after ? data.next : undefined });
    }).catch(code => {
      if (ctrl.signal.aborted) return;
      if (code === 401 || code === 403) {
        setRows([]);
        setSelected(undefined);
        setDetail(undefined);
      }
      setListResult({ revision, code: code ?? 503 });
    });
    return () => ctrl.abort();
  }, [listRequest]);

  useEffect(() => {
    if (!selected) return;
    const ctrl = new AbortController();
    request(new URLSearchParams({ id: selected }), { signal: ctrl.signal }).then((data: {ticket: Ticket}) => {
      if (!isSummary(data.ticket) || data.ticket.id !== selected || typeof data.ticket.message !== "string") throw 503;
      if (!ctrl.signal.aborted) setDetail({ key, ticket: data.ticket });
    }).catch(error => {
      if (ctrl.signal.aborted) return;
      if (error === 401 || error === 403) setRows([]);
      setDetail({ key, error: error ?? 503 });
    });
    return () => ctrl.abort();
  }, [selected, key]);

  useEffect(() => {
    if (selected && requestedFocus.current === selected) {
      requestedFocus.current = undefined;
      heading.current?.focus();
    } else if (!selected && requestedFocus.current) {
      const item = rowRefs.current.get(requestedFocus.current);
      requestedFocus.current = undefined;
      (item || inbox.current)?.focus();
    }
  }, [selected]);

  function open(id: string) {
    if (saving || id === selected) return;
    requestedFocus.current = id;
    setFeedback("");
    setActionError("");
    setDetail(undefined);
    setSelected(id);
  }

  function back() {
    if (!selected || saving) return;
    requestedFocus.current = selected;
    setSelected(undefined);
  }

  function refresh(after = "") {
    if (!list || saving) return;
    setListRequest(previous => ({ revision: previous.revision + 1, after }));
  }

  async function change(status: Status) {
    if (!ticket || status === ticket.status || actionLock.current || !list) return;
    actionLock.current = true;
    try {
      if (status === "resolved" && !await decision.ask({
        kind: "unpublish",
        title: t("إغلاق الرسالة؟", "Resolve this message?"),
        description: t("ده هيغيّر حالتها داخل فريق الدعم بس. مش هيبعت أي ردّ.", "This only updates its status for the support team. No reply will be sent."),
        action: t("إغلاق الرسالة", "Resolve message"),
        preview: ticket.subject,
      })) return;
      setSaving(true);
      setFeedback("");
      setActionError("");
      await request(new URLSearchParams(), {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ticket.id, status }),
      });
      setRows(previous => previous.map(row => row.id === ticket.id ? { ...row, status } : row));
      setDetail(previous => previous?.key === key && previous.ticket ? { ...previous, ticket: { ...previous.ticket, status } } : previous);
      setFeedback(t("تم تحديث الحالة.", "Status updated."));
    } catch (code) {
      if (code === 401 || code === 403) {
        setRows([]);
        setDetail({ key, error: code });
      } else {
        setActionError(errorText(code, en));
      }
    } finally {
      actionLock.current = false;
      setSaving(false);
    }
  }

  const dateOf = (value: Summary["received"]) => {
    const stamp = date(value);
    return stamp ? <time dateTime={stamp.toISOString()}>{fmt.format(stamp)}</time> : null;
  };
  const badge = (status: Status) => <small className="ac-support-status" data-status={status}>{statuses[status]}</small>;
  const noSubject = t("بدون عنوان", "No subject");

  return <section className="ac-support-panel">
    {decision.modal}
    <div className="ac-box ac-admin-results ac-admin-pane ac-support-head">
      <AdminBlockTitle icon={Inbox} title={t("صندوق الدعم", "Support inbox")}
        note={t("رسائل واردة لفريق الدعم. فتح الرسالة أو تغيير حالتها مش بيبعت ردّ.", "Incoming messages for the support team. Opening a message or changing its status never sends a reply.")}
      >
        <button className="ac-soft" type="button" ref={inbox} disabled={!list || saving}
          onClick={() => refresh()}><RefreshCw aria-hidden />{t("تحديث", "Refresh")}</button>
      </AdminBlockTitle>
      <p className="ac-support-hint">{t("عنوان استقبال الدعم: ", "Support address: ")}<bdi>{supportInboxAddress}</bdi></p>
    </div>
    <div className="ac-support-workspace" data-selected={!!selected}>
      <section className="ac-support-list" aria-label={t("الرسائل الواردة", "Incoming messages")} aria-busy={!list}>
        {!list && !rows.length && <AdminLoading en={en} variant="rows" />}
        {!!list?.code && <div className="ac-box ac-admin-results">
          <p role="alert">{errorText(list.code, en)}</p>
          <button type="button" className="ac-soft" onClick={() => refresh(listRequest.after)}>{t("حاول تاني", "Try again")}</button>
        </div>}
        {list && !list.code && !rows.length &&
          <AdminEmpty icon={Inbox} title={t("مفيش رسائل واردة لسه.", "No incoming messages yet.")} />}
        {!!rows.length && <ul className="ac-support-rows">
          {rows.map(row => <li key={row.id}>
            <button type="button" className="ac-box ac-support-row" aria-current={selected === row.id || undefined}
              data-status={row.status} disabled={saving} onClick={() => open(row.id)}
              ref={element => { if (element) rowRefs.current.set(row.id, element); else rowRefs.current.delete(row.id); }}>
              <span className="ac-support-row-main"><strong dir="auto">{row.subject || noSubject}</strong><bdi>{row.from}</bdi>
                {dateOf(row.received)}</span>
              <span className="ac-support-row-side">{badge(row.status)}<Forward aria-hidden /></span>
            </button>
          </li>)}
        </ul>}
        {!list && !!rows.length && <p role="status">{t("جارٍ تحميل الرسائل…", "Loading messages…")}</p>}
        {list?.next && <button type="button" className="ac-soft" onClick={() => refresh(list.next)} disabled={saving}>
          {t("تحميل رسائل أقدم", "Load older messages")}
        </button>}
      </section>
      {selected && <section className="ac-box ac-admin-pane ac-support-detail" aria-labelledby="ac-support-message-title" aria-busy={!current || saving}>
        <div className="ac-support-detail-toolbar">
          <button className="ac-soft" type="button" onClick={back} disabled={saving}><Back aria-hidden />{t("رجوع للرسائل", "Back to messages")}</button>
          {ticket && badge(ticket.status)}
        </div>
        <h3 id="ac-support-message-title" ref={heading} tabIndex={-1} dir="auto">{ticket?.subject || selectedRow?.subject || noSubject}</h3>
        {!current && <AdminLoading en={en} variant="dossier" />}
        {!!current?.error && <div className="ac-admin-results">
          <p role="alert">{errorText(current.error, en)}</p>
          <button type="button" className="ac-soft" onClick={() => reloadDetail(n => n + 1)}>{t("حاول تاني", "Try again")}</button>
        </div>}
        {ticket && <>
          <dl className="ac-support-meta">
            <div><dt>{t("من", "From")}</dt><dd><bdi>{ticket.from}</bdi></dd></div>
            <div><dt>{t("وقت الاستلام", "Received")}</dt><dd>{dateOf(ticket.received) ?? "—"}</dd></div>
          </dl>
          <div className="ac-support-message" dir="auto">{ticket.message || t("الرسالة دي مفيهاش نص قابل للعرض.", "This message has no displayable plain text.")}</div>
          {ticket.truncated === true && <p className="ac-support-hint">{t("النص اتقصّر بسبب طول الرسالة.", "The message text was shortened because it is long.")}</p>}
          <p className="ac-support-hint">{t("النص بيتعرض فقط. مفيش مرفقات أو محتوى خارجي بيتحمّل.", "Only plain text is displayed. Attachments and remote content are not loaded.")}</p>
          <div className="ac-support-actions">
            {ticket.status === "new" &&
              <button type="button" disabled={saving || !list} className="ac-soft" onClick={() => void change("read")}><MailOpen aria-hidden />{t("تحديد كمقروءة", "Mark as read")}</button>}
            {ticket.status === "read" &&
              <button type="button" disabled={saving || !list} className="ac-soft" onClick={() => void change("new")}>{t("تحديد كغير مقروءة", "Mark as unread")}</button>}
            {ticket.status !== "resolved"
              ? <button type="button" disabled={saving || !list} className="ac-btn" onClick={() => void change("resolved")}><Check aria-hidden />{t("إغلاق الرسالة", "Resolve message")}</button>
              : <button type="button" disabled={saving || !list} className="ac-soft" onClick={() => void change("read")}>{t("إعادة فتح الرسالة", "Reopen message")}</button>}
          </div>
          {feedback && <p role="status">{feedback}</p>}
          {actionError && <p role="alert">{actionError}</p>}
        </>}
      </section>}
    </div>
  </section>;
}
