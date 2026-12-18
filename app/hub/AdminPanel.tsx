"use client";
import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Trash2,
  Eye,
  EyeOff,
  BadgeCheck,
  UserRound,
  Search,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { useText } from "./Components";
import { VerifiedBadge } from "./Profile";
import { botHandles, isAgentHandle } from "../../lib/agent-identity";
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
  followers?: number;
  works?: number;
  liveWorks?: number;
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

export function AdminPanel({ owner = false }: { owner?: boolean }) {
  const { t, en } = useText();
  const [data, setData] = useState<Overview | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [userQuery, setUserQuery] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [workQuery, setWorkQuery] = useState("");
  const [announceTitle, setAnnounceTitle] = useState("");
  const [announceBody, setAnnounceBody] = useState("");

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
      .catch(() =>
        setNotice(t("تعذّر تحميل بيانات الإدارة.", "Could not load admin data.")),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  async function act(
    key: string,
    payload: Record<string, unknown>,
    apply: (r: never) => void,
  ) {
    setBusy(key);
    setNotice("");
    try {
      const result = await call(payload);
      apply(result as never);
    } catch (e) {
      setNotice(
        e instanceof Error && e.message === "seed_admin"
          ? t(
              "حسابات الإدارة الأساسية لا يمكن إزالتها.",
              "Seed admin accounts cannot be demoted.",
            )
          : t("تعذّر تنفيذ الإجراء. أعد المحاولة.", "Action failed. Retry."),
      );
    } finally {
      setBusy("");
    }
  }

  const personOf = (u: AdminUser): Identity => ({
    handle: u.handle || "",
    displayName: u.displayName || undefined,
    verified: u.verified,
    role: u.role,
  });

  function verifyUser(u: AdminUser) {
    if (!u.handle) return;
    act(
      "v:" + u.id,
      { type: "verify", handle: u.handle, on: !u.verified },
      (r: { handle: string; verified: number }) =>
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
    );
  }

  function roleUser(u: AdminUser) {
    if (!u.handle) return;
    const isAdmin = u.role === "admin" || isSeedAdminHandle(u.handle);
    act(
      "r:" + u.id,
      { type: "setRole", handle: u.handle, admin: !isAdmin },
      (r: { id: string; role: string }) =>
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
    );
  }

  const userButtons = (u: AdminUser) => {
    const seed = !!u.handle && isSeedAdminHandle(u.handle);
    const isAdmin = u.role === "admin" || seed;
    return (
      <>
        <button
          className="ac-soft"
          disabled={!u.handle || busy === "v:" + u.id}
          onClick={() => verifyUser(u)}
        >
          <BadgeCheck />
          {u.verified ? t("إلغاء التوثيق", "Unverify") : t("توثيق", "Verify")}
        </button>
        {owner && (
          <button
            className="ac-soft"
            disabled={!u.handle || seed || busy === "r:" + u.id}
            onClick={() => roleUser(u)}
          >
            <ShieldCheck />
            {isAdmin ? t("إزالة أدمن", "Demote") : t("ترقية لأدمن", "Make admin")}
          </button>
        )}
        {owner && u.handle && !seed && (
          <button
            className="ac-soft"
            disabled={busy === "du:" + u.id}
            onClick={() => {
              if (
                !confirm(
                  t(
                    "حذف هذا الحساب نهائيًا بكل بياناته؟",
                    "Permanently delete this account and all its data?",
                  ),
                )
              )
                return;
              act(
                "du:" + u.id,
                { type: "deleteUser", handle: u.handle },
                () =>
                  setData((d) =>
                    d
                      ? {
                          ...d,
                          users: d.users.filter((x) => x.id !== u.id),
                        }
                      : d,
                  ),
              );
            }}
          >
            <Trash2 />
            {t("حذف الحساب", "Delete account")}
          </button>
        )}
      </>
    );
  };

  if (!data)
    return (
      <div className="ac-empty">
        {notice || t("جارٍ تحميل الإدارة…", "Loading admin…")}
      </div>
    );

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
  const activity = (u: AdminUser) =>
    (u.followers || 0) * 2 + (u.works || 0) * 3 + (u.liveWorks || 0) * 2;
  const candidates = data.users
    .filter(
      (u) =>
        u.handle &&
        !u.verified &&
        u.role !== "admin" &&
        !isSeedAdminHandle(u.handle) &&
        !isAgentHandle(u.handle) &&
        u.handle !== "arabcode",
    )
    .sort((a, b) => activity(b) - activity(a))
    .slice(0, 10);
  const q = userQuery.trim().toLowerCase();
  const visibleUsers = data.users.filter((u) => {
    if (userFilter === "verified" && !u.verified) return false;
    if (userFilter === "admins" && !(u.role === "admin" || (u.handle && isSeedAdminHandle(u.handle)))) return false;
    if (userFilter === "no-profile" && u.handle) return false;
    if (!q) return true;
    return [u.handle || "", u.displayName || "", u.provider]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
  const wq = workQuery.trim().toLowerCase();
  const visibleWorks = wq
    ? data.works.filter((w) =>
        (w.title + " " + w.handle + " " + w.kind).toLowerCase().includes(wq),
      )
    : data.works;
  const nav: [string, string][] = [
    ...(owner
      ? [["#admin-owner", t("قسم المالك", "Owner console")] as [string, string]]
      : []),
    ["#admin-candidates", t("مطورون محتملون", "Prospective developers")],
    ["#admin-users", t("المستخدمون", "Users")],
    ["#admin-works", t("الأعمال", "Works")],
    ["#admin-comments", t("التعليقات", "Comments")],
  ];

  return (
    <div className="ac-admin">
      <div className="ac-row">
        <h2>
          <ShieldCheck /> {t("لوحة الإدارة", "Admin console")}
        </h2>
        <span className="sp" />
        <button
          className="ac-soft"
          onClick={() => {
            setNotice("");
            setReloadKey((k) => k + 1);
          }}
        >
          <RefreshCw /> {t("تحديث", "Refresh")}
        </button>
      </div>
      <nav className="ac-row ac-admin-nav" aria-label={t("أقسام الإدارة", "Admin sections")}>
        {nav.map(([href, label]) => (
          <a key={href} className="ac-soft" href={href}>
            {label}
          </a>
        ))}
      </nav>
      {notice && <p role="alert">{notice}</p>}
      <div className="ac-admin-stats">
        {stats.map(([label, value]) => (
          <div className="ac-box ac-admin-stat" key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>

      {owner && (
        <section className="ac-box ac-admin-owner" id="admin-owner">
          <h3>
            <ShieldCheck /> {t("قسم المالك — إدارة الأدمن", "Owner console — admin management")}
          </h3>
          <p>
            <small>
              {en
                ? "You are the platform owner. Only you can grant or revoke admin roles and permanently delete accounts."
                : "أنت مالك المنصة. وحدك من يمنح أو يلغي صلاحيات الأدمن ويحذف الحسابات نهائيًا."}
            </small>
          </p>
          {data.users
            .filter(
              (u) =>
                u.role === "admin" ||
                (u.handle && isSeedAdminHandle(u.handle)),
            )
            .map((u) => (
              <div className="ac-admin-row" key={u.id}>
                <span dir="ltr">
                  <bdi>@{u.handle}</bdi>
                </span>
                <VerifiedBadge person={personOf(u)} />
                <span className="ac-tag">
                  {u.handle && isSeedAdminHandle(u.handle)
                    ? t("أدمن أساسي", "Seed admin")
                    : t("أدمن قاعدة بيانات", "Database admin")}
                </span>
                <span className="sp" />
                {!(u.handle && isSeedAdminHandle(u.handle)) && (
                  <button
                    className="ac-soft"
                    disabled={busy === "r:" + u.id}
                    onClick={() => roleUser(u)}
                  >
                    <ShieldCheck />
                    {t("إزالة أدمن", "Demote")}
                  </button>
                )}
              </div>
            ))}
        </section>
      )}

      <section className="ac-box" id="admin-candidates">
        <h3>
          <TrendingUp /> {t("مطورون محتملون", "Prospective developers")}
        </h3>
        <p>
          <small>
            {en
              ? "Most active creators who are not verified yet — verify or promote them in one click."
              : "أنشط المنشئين غير الموثّقين بعد — وثّقهم أو رقّهم لأدمن بنقرة واحدة."}
          </small>
        </p>
        {candidates.length ? (
          candidates.map((u) => (
            <div className="ac-admin-row" key={u.id}>
              <span dir="ltr">
                <bdi>@{u.handle}</bdi>
              </span>
              {u.displayName && <span dir="auto">{u.displayName}</span>}
              <span className="ac-tag">
                {t("متابعون", "Followers")} {u.followers || 0} · {t("أعمال", "Works")}{" "}
                {u.works || 0} · {t("نشاط", "Activity")} {activity(u)}
              </span>
              <span className="sp" />
              {userButtons(u)}
            </div>
          ))
        ) : (
          <p>{t("لا يوجد مرشحون حاليًا.", "No candidates right now.")}</p>
        )}
      </section>

      <section className="ac-box" id="admin-users">
        <h3>{t("المستخدمون والتوثيق والصلاحيات", "Users, verification and roles")}</h3>
        {!owner && (
          <p>
            <small>
              {t(
                "منح صلاحيات الأدمن وحذف الحسابات مقتصران على مالك المنصة.",
                "Admin grants and account deletion are reserved to the platform owner.",
              )}
            </small>
          </p>
        )}
        <div className="ac-admin-tools">
          <label>
            <Search />
            <input
              type="search"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder={t("ابحث بالمعرف أو الاسم…", "Search handle or name…")}
              aria-label={t("بحث المستخدمين", "Search users")}
            />
          </label>
          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            aria-label={t("تصفية المستخدمين", "Filter users")}
          >
            <option value="all">{t("الكل", "All")}</option>
            <option value="verified">{t("موثّقون فقط", "Verified only")}</option>
            <option value="admins">{t("الأدمن فقط", "Admins only")}</option>
            <option value="no-profile">{t("بدون بروفايل عام", "No public profile")}</option>
          </select>
        </div>
        {visibleUsers.length ? (
          visibleUsers.map((u) => (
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
              <span className="ac-tag">
                {t("أعمال", "Works")} {u.works || 0} · {t("متابعون", "Followers")}{" "}
                {u.followers || 0}
              </span>
              <span className="sp" />
              {userButtons(u)}
            </div>
          ))
        ) : (
          <p>{t("لا مستخدمين مطابقين.", "No matching users.")}</p>
        )}
      </section>

      <section className="ac-box">
        <h3>{t("حسابات الذكاء الاصطناعي والإدارة الموثّقة", "Verified AI and admin accounts")}</h3>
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
        {ADMIN_HANDLES.map((handle) => (
          <div className="ac-admin-row" key={handle}>
            <span dir="ltr">@{handle}</span>
            <VerifiedBadge person={{ handle, role: "admin" }} />
            <span className="ac-tag">
              {t("أدمن أساسي لا يمكن إزالته", "Seed admin — cannot be demoted")}
            </span>
          </div>
        ))}
        <h3>{t("إعلان رسمي باسم @arabcode", "Official announcement as @arabcode")}</h3>
        <div className="ac-admin-announce">
          <input
            value={announceTitle}
            onChange={(e) => setAnnounceTitle(e.target.value)}
            placeholder={t("عنوان الإعلان", "Announcement title")}
            aria-label={t("عنوان الإعلان", "Announcement title")}
            maxLength={86}
          />
          <textarea
            value={announceBody}
            onChange={(e) => setAnnounceBody(e.target.value)}
            placeholder={t("نص الإعلان الرسمي…", "Official announcement text…")}
            aria-label={t("نص الإعلان", "Announcement text")}
            rows={3}
            maxLength={1600}
          />
          <div>
            <button
              className="ac-btn"
              disabled={
                busy === "announce" ||
                !announceTitle.trim() ||
                !announceBody.trim()
              }
              onClick={() =>
                act(
                  "announce",
                  {
                    type: "announce",
                    title: announceTitle.trim(),
                    summary: announceBody.trim(),
                  },
                  () => {
                    setAnnounceTitle("");
                    setAnnounceBody("");
                    setNotice(
                      t(
                        "تم نشر الإعلان الرسمي باسم @arabcode",
                        "Official announcement published as @arabcode",
                      ),
                    );
                  },
                )
              }
            >
              {t("نشر رسمي", "Publish official")}
            </button>
          </div>
        </div>
      </section>

      <section className="ac-box" id="admin-works">
        <h3>{t("أحدث الأعمال", "Latest works")}</h3>
        <div className="ac-admin-tools">
          <label>
            <Search />
            <input
              type="search"
              value={workQuery}
              onChange={(e) => setWorkQuery(e.target.value)}
              placeholder={t("ابحث بعنوان أو معرف…", "Search title or handle…")}
              aria-label={t("بحث الأعمال", "Search works")}
            />
          </label>
        </div>
        {visibleWorks.length ? (
          visibleWorks.map((w) => (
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
                  act(
                    "w:" + w.id,
                    { type: "setLive", item: w.id, live: !w.live },
                    (r: { id: string; live: number }) =>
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
          ))
        ) : (
          <p>{t("لا أعمال مطابقة.", "No matching works.")}</p>
        )}
      </section>

      <section className="ac-box" id="admin-comments">
        <h3>{t("أحدث التعليقات", "Latest comments")}</h3>
        {data.comments.length ? (
          data.comments.map((c) => (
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
          ))
        ) : (
          <p>{t("لا تعليقات.", "No comments.")}</p>
        )}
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
