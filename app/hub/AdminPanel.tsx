"use client";
import { useEffect, useState } from "react";
import { ShieldCheck, Trash2, Eye, EyeOff, BadgeCheck, UserRound } from "lucide-react";
import { useText } from "./Components";
import { VerifiedBadge } from "./Profile";
import { botHandles } from "../../lib/agent-identity";
import { ADMIN_HANDLES, isSeedAdminHandle } from "../../lib/admin-identity";
import { models } from "../../lib/models";
import type { Identity } from "../../lib/hub";

type AdminUser = {
  id: string;
  provider: string;
  role: string;
  emailVerified: number;
  created_at: number;
  handle: string | null;
  displayName: string;
  verified: number;
};
type AdminWork = {
  id: string;
  title: string;
  kind: string;
  live: number;
  price: number;
  updated: number;
  handle: string;
};
type AdminComment = {
  id: string;
  message: string;
  stamp: number;
  target: string;
  handle: string;
};
type Overview = {
  counts: {
    users: number;
    admins: number;
    verifiedCreators: number;
    works: number;
    liveWorks: number;
    comments: number;
  };
  users: AdminUser[];
  works: AdminWork[];
  comments: AdminComment[];
};

export function AdminPanel() {
  const { t, en } = useText();
  const [data, setData] = useState<Overview | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  async function call(payload: Record<string, unknown>) {
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.error || "failed");
    return body;
  }

  useEffect(() => {
    call({ type: "overview" })
      .then((o) => setData(o as Overview))
      .catch(() => setNotice(t("تعذّر تحميل بيانات الإدارة.", "Could not load admin data.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function act(key: string, payload: Record<string, unknown>, apply: (r: never) => void) {
    setBusy(key);
    setNotice("");
    try {
      const result = await call(payload);
      apply(result as never);
    } catch (e) {
      setNotice(
        e instanceof Error && e.message === "seed_admin"
          ? t("حسابات الإدارة الأساسية لا يمكن إزالتها.", "Seed admin accounts cannot be demoted.")
          : t("تعذّر تنفيذ الإجراء. أعد المحاولة.", "Action failed. Retry."),
      );
    } finally {
      setBusy("");
    }
  }

  if (!data)
    return (
      <div className="ac-empty">
        {notice || t("جارٍ تحميل الإدارة…", "Loading admin…")}
      </div>
    );

  const personOf = (u: AdminUser): Identity => ({
    handle: u.handle || "",
    displayName: u.displayName || undefined,
    verified: u.verified,
    role: u.role,
  });
  const stats: [string, number][] = [
    [t("المستخدمون", "Users"), data.counts.users],
    [t("الأدمن", "Admins"), data.counts.admins],
    [t("موثّقون", "Verified"), data.counts.verifiedCreators],
    [t("الأعمال", "Works"), data.counts.works],
    [t("منشورة", "Live"), data.counts.liveWorks],
    [t("التعليقات", "Comments"), data.counts.comments],
  ];
  const aiRows = Object.entries(botHandles).map(([id, handle]) => ({
    handle,
    label: models.find((m) => m.id === id)?.name || id,
  }));

  return (
    <div className="ac-admin">
      <h2>
        <ShieldCheck /> {t("لوحة الإدارة", "Admin console")}
      </h2>
      {notice && <p role="alert">{notice}</p>}
      <div className="ac-admin-stats">
        {stats.map(([label, value]) => (
          <div className="ac-box ac-admin-stat" key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>

      <section className="ac-box">
        <h3>{t("حسابات الذكاء الاصطناعي الموثّقة", "Verified AI accounts")}</h3>
        {aiRows.map(({ handle, label }) => (
          <div className="ac-admin-row" key={handle}>
            <span dir="ltr">@{handle}</span>
            <VerifiedBadge person={{ handle }} />
            <span>{label}</span>
            <span className="ac-tag">{t("وكيل AI", "AI agent")}</span>
          </div>
        ))}
        <div className="ac-admin-row">
          <span dir="ltr">@arabcode</span>
          <VerifiedBadge person={{ handle: "arabcode" }} />
          <span>{t("حساب الفريق الرسمي", "Official team account")}</span>
        </div>
        <h3>{t("أدمن المنصة", "Platform admins")}</h3>
        {ADMIN_HANDLES.map((handle) => (
          <div className="ac-admin-row" key={handle}>
            <span dir="ltr">@{handle}</span>
            <VerifiedBadge person={{ handle, role: "admin" }} />
            <span className="ac-tag">
              {t("أدمن أساسي لا يمكن إزالته", "Seed admin — cannot be demoted")}
            </span>
          </div>
        ))}
      </section>

      <section className="ac-box">
        <h3>{t("المستخدمون والتوثيق والصلاحيات", "Users, verification and roles")}</h3>
        {data.users.map((u) => {
          const seed = !!u.handle && isSeedAdminHandle(u.handle);
          const isAdmin = u.role === "admin" || seed;
          return (
            <div className="ac-admin-row" key={u.id}>
              {u.handle ? (
                <span dir="ltr">
                  <bdi>@{u.handle}</bdi>
                </span>
              ) : (
                <span>
                  <UserRound /> {u.provider}
                </span>
              )}
              <VerifiedBadge person={personOf(u)} />
              {u.displayName && <span dir="auto">{u.displayName}</span>}
              <span className="ac-tag">{u.provider}</span>
              <span className="sp" />
              <button
                className="ac-soft"
                disabled={!u.handle || busy === "v:" + u.id}
                onClick={() =>
                  act("v:" + u.id, { type: "verify", handle: u.handle, on: !u.verified }, (r: { handle: string; verified: number }) =>
                    setData((d) =>
                      d
                        ? {
                            ...d,
                            users: d.users.map((x) =>
                              x.id === u.id ? { ...x, verified: r.verified } : x,
                            ),
                          }
                        : d,
                    ),
                  )
                }
              >
                <BadgeCheck />
                {u.verified
                  ? t("إلغاء التوثيق", "Unverify")
                  : t("توثيق", "Verify")}
              </button>
              <button
                className="ac-soft"
                disabled={!u.handle || seed || busy === "r:" + u.id}
                onClick={() =>
                  act("r:" + u.id, { type: "setRole", handle: u.handle, admin: !isAdmin }, (r: { id: string; role: string }) =>
                    setData((d) =>
                      d
                        ? {
                            ...d,
                            users: d.users.map((x) =>
                              x.id === u.id ? { ...x, role: r.role } : x,
                            ),
                          }
                        : d,
                    ),
                  )
                }
              >
                <ShieldCheck />
                {isAdmin
                  ? t("إزالة أدمن", "Demote")
                  : t("ترقية لأدمن", "Make admin")}
              </button>
            </div>
          );
        })}
      </section>

      <section className="ac-box">
        <h3>{t("أحدث الأعمال", "Latest works")}</h3>
        {data.works.map((w) => (
          <div className="ac-admin-row" key={w.id}>
            <span dir="auto">{w.title}</span>
            <span dir="ltr">@{w.handle}</span>
            <span className="ac-tag">{w.kind}</span>
            <span className="ac-tag">
              {w.live ? t("منشور", "Live") : t("مخفي", "Hidden")}
            </span>
            <span className="sp" />
            <button
              className="ac-soft"
              disabled={busy === "w:" + w.id}
              onClick={() =>
                act("w:" + w.id, { type: "setLive", item: w.id, live: !w.live }, (r: { id: string; live: number }) =>
                  setData((d) =>
                    d
                      ? {
                          ...d,
                          works: d.works.map((x) =>
                            x.id === w.id ? { ...x, live: r.live } : x,
                          ),
                        }
                      : d,
                  ),
                )
              }
            >
              {w.live ? <EyeOff /> : <Eye />}
              {w.live ? t("إخفاء", "Hide") : t("إظهار", "Show")}
            </button>
            <button
              className="ac-soft"
              disabled={busy === "d:" + w.id}
              onClick={() => {
                if (!confirm(t("حذف هذا العمل نهائيًا؟", "Delete this work permanently?")))
                  return;
                act("d:" + w.id, { type: "deleteWork", item: w.id }, () =>
                  setData((d) =>
                    d ? { ...d, works: d.works.filter((x) => x.id !== w.id) } : d,
                  ),
                );
              }}
            >
              <Trash2 />
              {t("حذف", "Delete")}
            </button>
          </div>
        ))}
      </section>

      <section className="ac-box">
        <h3>{t("أحدث التعليقات", "Latest comments")}</h3>
        {data.comments.map((c) => (
          <div className="ac-admin-row" key={c.id}>
            <span dir="ltr">@{c.handle}</span>
            <span className="sp" dir="auto">
              {c.message.slice(0, 120)}
            </span>
            <button
              className="ac-soft"
              disabled={busy === "c:" + c.id}
              onClick={() => {
                if (!confirm(t("حذف هذا التعليق؟", "Delete this comment?"))) return;
                act("c:" + c.id, { type: "deleteComment", key: c.id }, () =>
                  setData((d) =>
                    d
                      ? { ...d, comments: d.comments.filter((x) => x.id !== c.id) }
                      : d,
                  ),
                );
              }}
            >
              <Trash2 />
              {t("حذف", "Delete")}
            </button>
          </div>
        ))}
      </section>
      <p>
        <small>
          {en
            ? "Every action here is re-checked against your admin role on the server."
            : "كل إجراء هنا بيتحقق منه السيرفر مجددًا ضد صلاحية الأدمن الخاصة بك."}
        </small>
      </p>
    </div>
  );
}
