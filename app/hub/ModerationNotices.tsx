"use client";
import { withStatus } from "../../lib/error-status";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useText } from "./Components";

type Notice = { id: number; message: string; created: number };

export function ModerationNotices() {
  const { en, t, path } = useText();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [failed, setFailed] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/moderation/notices", { cache: "no-store", signal: ctrl.signal }).then(async response => {
      if (!response.ok) throw response.status;
      const data: { notices: Notice[] } = await response.json();
      if (!Array.isArray(data.notices)) throw 503;
      if (!ctrl.signal.aborted) {
        setNotices(data.notices);
        setFailed(undefined);
      }
    }).catch(error => {
      if (!ctrl.signal.aborted) setFailed(error);
    });
    return () => ctrl.abort();
  }, [attempt]);
  const appealLink = <Link className="ac-soft" href={path("appeals")}>{t("الاستئنافات", "Appeals")}</Link>;
  if (!notices.length && !failed) return <div className="ac-box">{appealLink}</div>;
  return <section className="ac-box ac-admin-results ac-private-notices" aria-labelledby="ac-private-notices">
    <div className="ac-row"><ShieldAlert aria-hidden /><h2 id="ac-private-notices">{t("تنبيهات خاصة لحسابك", "Private account notices")}</h2></div>
    <small>{t("الرسائل دي بتظهر ليك بس.", "Only you can see these notices.")}</small>
    {appealLink}
    {!!failed && <div className="ac-admin-results"><p role="alert">{withStatus(failed,t("تعذّر تحميل التنبيهات الخاصة.", "Private account notices could not be loaded."))}</p>
      <button className="ac-soft" type="button" onClick={() => setAttempt(n => n + 1)}>{t("حاول تاني", "Try again")}</button></div>}
    <ul className="ac-admin-list">{notices.map(notice => <li key={notice.id} className="ac-private-notice">
      <time dateTime={new Date(notice.created).toISOString()}>{new Date(notice.created).toLocaleDateString(en ? "en" : "ar-EG")}</time>
      <p dir="auto">{notice.message}</p>
    </li>)}</ul>
  </section>;
}
