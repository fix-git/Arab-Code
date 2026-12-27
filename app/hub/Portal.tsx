"use client";
import { withStatus } from "../../lib/error-status";

import OAuthApps from "./OAuthApps";
import { supportAddress } from "../../lib/support-mail";
import { agentBrand, isAgentHandle } from "../../lib/agent-identity";
import {FeaturedWorks} from "./FeaturedWorks";
import { Explore } from "./Explore";
import {
  useOptimistic,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  House,
  Compass,
  Users,
  ContactRound,
  ShieldCheck,
  FolderCode,
  Bookmark,
  Store,
  BotMessageSquare,
  Bell,
  UserRound,
  Settings,
  Crown,
  Menu,
  PanelRightClose,
  X,
  Search,
  Plus,
  Clock3,
  ArrowUpLeft,
  ArrowUpRight,
  CodeXml,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,

} from "lucide-react";
import { usePreferences } from "../Preferences";
import { PlatformBrand } from "./PlatformBrand";
import { pages, type Run } from "./pages";
import {CommentHost} from "./Comments";
import { CommentButton, Art, Grid, Empty, titleOf, MarkButton, PinAccess, PinButton, PinnedBadge } from "./Components";
import { types, kinds, type Snapshot, type Work } from "../../lib/hub";
import { Studio, Creation, Detail } from "./Studio";
import { EditProfilePage, Plans, SettingsPage } from "./Services";
import { useReactions } from "./useReactions";
import { Avatar, Byline, Cover, ShareProfile } from "./Profile";
import { Developers } from "./Developers";
import { AccountName } from "./AccountName";
import { AdminPanel } from "./AdminPanel";
import { ModerationNotices } from "./ModerationNotices";
import type { AdminRole } from "../../lib/auth/admin";
import { PublicLinks } from "./ProfileLinks";
import ProfileConnections from "./ProfileConnections";
import { Bio } from "./Bio";
import "./portal.css";
const dockPages = ["home", "explore", "community", "workspace", "saved"];

const icons = [
  House,
  Compass,
  Users,
  FolderCode,
  Bookmark,
  Store,
  BotMessageSquare,
  Bell,
  UserRound,
  Settings,
  Crown,
];
type Props = {
  slug: string;
  id: string;
  data: Snapshot;
  sources: string[];
  name: string;
  adminRole?: AdminRole;
  oauthPage?: string;
  account?: { email: string; provider: string; verified: boolean; oauthApps?: boolean };
};
export default function Portal({
  slug,
  id,
  data: base,
  sources,
  name,
  account,
  adminRole,
  oauthPage,
}: Props) {
  const { t, en, lang, toggleTheme, toggleLanguage } = usePreferences();
  const router = useRouter();
  const [busy, transition] = useTransition();
  const [fold, Fold] = useState(false),
    [filter, F] = useState("all"),
    [message, notify] = useState("");
  useEffect(() => {
    try {
      Fold(localStorage.getItem("ac-sidebar") === "compact");
    } catch {}
  }, []);
  const drawer = useRef<HTMLDialogElement>(null),
    finder = useRef<HTMLDialogElement>(null);
  const { me, people, events } = base;
  const member = !!me.handle;
  const showDock = member && dockPages.includes(slug);
  const ownProfile = member && slug === "u" && (!id || id.toLowerCase() === me.handle.toLowerCase());
  const path = (p: string) => "/" + lang + "/" + p;
  const title = pages.find(([s]) => slug === s)![en ? 2 : 1];
  const Arrow = en ? ArrowUpRight : ArrowUpLeft,
    Next = en ? ChevronRight : ChevronLeft;
  useEffect(() => {
    const viewport = window.visualViewport;
    const fit = () => {
      const dialog = finder.current;
      if (!dialog?.open) return;
      dialog.style.setProperty("--finder-height", (viewport?.height ?? innerHeight) + "px");
      dialog.style.setProperty("--finder-top", (viewport?.offsetTop ?? 0) + "px");
      dialog.toggleAttribute("data-compact", (viewport?.height ?? innerHeight) < 510);
    };
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (document.querySelector("dialog.decision[open],dialog.ac-discussion[open],dialog.ac-connections[open]")) return;
        drawer.current?.close();
        finder.current?.showModal();
        fit();
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("resize", fit);
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    const dialog = finder.current;
    const observer = new MutationObserver(fit);
    if (dialog) observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });
    return () => {
      observer.disconnect();
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", fit);
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
    };
  }, []);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => notify(""), 4200);
    return () => clearTimeout(id);
  }, [message]);
  const send: Run = async (payload, refresh = true) => {
    if (!member) {
      router.push(path("login"));
      return null;
    }
    try {
      const res = await fetch("/api/hub", {
        method: "POST",
        keepalive: payload.type === "mark",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        if (payload.type === "mark" && payload.kind === "comment" && res.status === 403) {
          const reason = await res.json();
          if (reason.error === "comments_restricted") return { error: "comments_restricted" as const };
        }
        // Comment conflicts are handled in the open discussion, above the page.
        if (payload.type === "removeComment" && res.status === 409) return null;
        const err =
          payload.type === "pin" && res.status === 400
            ? t("تعذّر تحديث التثبيت. حدّث الصفحة وحاول مجددًا.", "Could not update pin. Refresh and retry.")
            : payload.type === "pin" && res.status === 409
            ? t("المنشور غير متاح للتثبيت.", "Post unavailable for pinning.")
            : res.status === 401
            ? t(
                "انتهت الجلسة. سجّل الدخول مجددًا.",
                "Session expired. Sign in again.",
              )
            : res.status === 409
              ? payload.type === "profile"
                ? t("اسم المستخدم محجوز.", "Handle taken.")
                : t(
                    "تغيّر العمل أو وصلت إلى ١٠٠ عمل. احتفظ بنسختك قبل التحديث.",
                    "Revision conflict or 100-work limit. Keep a copy before refreshing.",
                  )
              : res.status === 429
                ? t(
                    "محاولات كثيرة. حاول لاحقًا.",
                    "Too many requests. Try later.",
                  )
                : res.status === 413
                  ? t("الملفات أكبر من الحد المسموح.", "Files are too large.")
                  : res.status === 400
                    ? t(
                        "راجع البيانات المدخلة وحجم الملفات.",
                        "Check your inputs and file sizes.",
                      )
                    : t("تعذّر الحفظ. أعد المحاولة.", "Could not save. Retry.");
        notify(withStatus(res.status,err));
        return null;
      }
      const value = await res.json();
      if (value?.pending && payload.type === "write" && payload.live === true)
        notify(t("اترسل العمل للمراجعة، ولسه مانتشرش.", "Work sent for review; not published yet."));
      if (refresh) transition(() => router.refresh());
      return value;
    } catch {
      notify(t("راجع اتصالك وحاول مجددًا.", "Check your connection and retry."));
      return null;
    }
  };
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("arab-member-settings", refresh);
    return () => window.removeEventListener("arab-member-settings", refresh);
  }, [router]);
  const { data, run } = useReactions(base, send);
  const { works } = data;
  const unseen = events.filter((e) => e.stamp > me.seen).length;
  const avatar = <Avatar person={me} />;
  const brand = <PlatformBrand href={path(member ? "home" : "")} />;
  const tools = (
    <>
      <button
        className="ac-icon"
        aria-label={t("تبديل المظهر", "Toggle theme")}
        onClick={toggleTheme}
      >
        <Sun className="ac-sun" />
        <Moon className="ac-moon" />
      </button>
      <button className="ac-icon" onClick={toggleLanguage}>
        {en ? "عربي" : "EN"}
      </button>
    </>
  );
  function navLink(i: number) {
    const [p, ar, eng] = pages[i],
      Icon = p === "developers" ? ContactRound : p === "admin" ? ShieldCheck : icons[i];
    const label = p === "u" ? t("ملفي الشخصي", "My profile") : en ? eng : ar;
    const active = p === "u" ? ownProfile : p === slug;
    return (
      <Link
        key={p}
        href={path(p === "u" && member ? "u/" + me.handle : p)}
        title={label}
        aria-label={label}
        onClick={() => drawer.current?.close()}
        aria-current={active ? "page" : undefined}
      >
        <Icon />
        <span>{label}</span>
        {p === "notifications" && !!unseen && <b>{unseen}</b>}
      </Link>
    );
  }
  const side = (
    <>
      <div className="ac-sidehead">
        {brand}
        <button
          className="ac-icon"
          aria-label={t("تبديل القائمة", "Toggle sidebar")}
          onClick={() => {
            if (drawer.current?.open) drawer.current.close();
            else {
              Fold(!fold);
              try {
                localStorage.setItem(
                  "ac-sidebar",
                  !fold ? "compact" : "expanded",
                );
              } catch {}
            }
          }}
        >
          <PanelRightClose />
        </button>
      </div>
      <div className="ac-links">
        {[0, 1, 2, pages.findIndex(([p]) => p === "developers"), 3, 4].map(navLink)}
        <hr />
        {[5, 6].map(navLink)}
        <hr />
        {[7, 8, 9, 10].map(navLink)}
        {adminRole && navLink(pages.findIndex(([p]) => p === "admin"))}
      </div>
      <div className="ac-sidefoot">
        {tools}
        <Link href={path("privacy")}>{t("الخصوصية", "Privacy")}</Link>
        <Link href={path("help")}>{t("مركز المساعدة", "Help center")}</Link>
        <a href={"mailto:"+supportAddress}>{t("الدعم", "Support")}</a>
      </div>
    </>
  );
  const filtered = (list: Work[], text: string) =>
    list.filter((w) =>
      [
        w.title,
        titleOf(w, en),
        w.handle,
        w.tech,
        w.summary,
        w.kind,
        types(t)[w.kind],
      ]
        .join(" ")
        .toLowerCase()
        .includes(text.toLowerCase().trim()),
    );
  const grid = (items: Work[]) =>
    items.length ? (
      <Grid {...{ items, sources, run }} />
    ) : (
      <Empty
        href={path("explore")}
        label={t("استكشف المشاريع", "Browse projects")}
      >
        {t("مفيش أعمال هنا حاليًا.", "No works here yet.")}
      </Empty>
    );
  const published = works.filter((w) => w.live);
  const pins = published.filter(w => w.kind === "post" && w.pinned > 0)
    .sort((a, b) => b.pinned - a.pinned || a.id.localeCompare(b.id));
  const mine = works.filter((w) => w.mine);
  const draft = mine.find((w) => !w.live);
  const feature = works.find((w) => w.id === "dunes")!;
  const library = published.filter(
    (w) => !["product", "post"].includes(w.kind),
  );
  const cn = types(t);
  const more = (p: string, label = t("عرض الكل", "View all")) => (
    <Link className="ac-morelink" href={path(p)}>
      {label}
      <Next />
    </Link>
  );
  const chips = (pairs: string[][]) => (
    <div className="ac-chips">
      {pairs.map(([key, label]) => (
        <button key={key} aria-pressed={filter === key} onClick={() => F(key)}>
          {label}
        </button>
      ))}
    </div>
  );
  const all = [["all", t("الكل", "All")]];
  const category = chips([...all, ...kinds.slice(0, 4).map((k) => [k, cn[k]])]);
  const hero = (
    <div className="ac-hero">
      <section className="ac-feature">
        <Art w={feature} sources={sources} />
        <div className="ac-over">
          <small>
            <span /> {t("اختيار المحررين", "Editor’s pick")}
          </small>
          <h2>{titleOf(feature, en)}</h2>
          <p dir="ltr">Canvas &nbsp; / &nbsp; TypeScript</p>
          <Link className="ac-btn" href={path("work/dunes")}>
            <CodeXml />
            {t("شاهد الكود", "View code")}
          </Link>
        </div>
      </section>
      <div className="ac-draft">
        <div className="ac-badge">{draft ? <Clock3 /> : <FolderCode />}</div>
        <h2>
          {draft
            ? draft.title
            : mine.length
              ? t("فكرة جديدة؟", "Have a new idea?")
              : t("ابدأ مشروعك الأول", "Start your first project")}
        </h2>
        <p>
          {draft
            ? t("آخر مسودة محفوظة", "Last saved draft")
            : t(
                "اكتب كودًا أو ارفع ملفاتك في الاستوديو.",
                "Start with code or import files in Studio.",
              )}
        </p>
        <Link
          className="ac-btn"
          href={path(draft ? "studio/" + draft.id : "create")}
        >
          {draft
            ? t("كمّل التعديل", "Resume editing")
            : t("إنشاء عمل", "Create a work")}
          <Arrow />
        </Link>
      </div>
    </div>
  );
  function feed(list: Work[]) {
    return list.length ? (
      <div className="ac-posts">
        {list.map((w) => (
          <article key={w.id} className="ac-box ac-post">
            <div className="ac-row">
              <Link className="ac-user" href={path("u/" + w.handle)}>
                <Byline
                  person={people.find((p) => p.handle === w.handle) || w}
                />
              </Link>
              <small className="ac-post-date">
                {w.updated
                  ? new Date(w.updated).toISOString().slice(0, 10)
                  : cn[w.kind]}
                <PinnedBadge w={w} />
              </small>
              <div className="ac-post-actions">
                <PinButton w={w} run={run} />
                <MarkButton w={w} run={run} />
              </div>
            </div>
            <Link href={path("work/" + w.id)}>
              <h2 dir="auto">{titleOf(w, en)}</h2>
              {w.kind !== "post" && w.summary && <p dir="auto">{w.summary}</p>}
              {w.kind !== "post" && <Art w={w} sources={sources} />}
            </Link>
            {w.kind === "post" && w.summary && (
              <Bio lang={en ? "en" : "ar"} text={w.summary} prefix={"post-" + w.id + "-"} />
            )}
            <div className="ac-row">
              <MarkButton w={w} run={run} like />
              <CommentButton w={w} full/>
              {more("work/" + w.id, t("فتح", "Open"))}
            </div>
          </article>
        ))}
      </div>
    ) : (
      <Empty href={path("create")} label={t("انشر الآن", "Create")}>
        {t("لا توجد منشورات بعد.", "No posts yet.")}
      </Empty>
    );
  }
  const [followingPending, followTransition] = useTransition();
  const [followIntent, setFollowIntent] = useOptimistic<boolean | null>(null);
  function profile(handle: string) {
    const other = handle === "arabcode" ? base.team : people.find((p) => p.handle === handle);
    const owner = handle === me.handle;
    const items = published.filter((w) => w.handle === handle);
    const likes = items.reduce((sum, w) => sum + w.likes, 0);
    const following = followIntent ?? !!other?.following;
    const followers =
      (other?.followers || 0) + Number(following) - Number(!!other?.following);
    return (
      <>
        <section className="ac-box ac-public">
          <Cover handle={handle} url={agentBrand(handle)?.cover || other?.cover} />
          <div className="ac-public-body">
            <div className="ac-between">
              <Avatar person={other || { handle }} />
              <div className="ac-row ac-wrap">
                {owner ? (
                  <Link className="ac-soft" href={path("edit-profile")}>
                    {t("تعديل الملف الشخصي", "Edit profile")}
                  </Link>
                ) : (
                  <button
                    className={following ? "ac-soft" : "ac-btn"}
                    disabled={followingPending}
                    aria-pressed={following}
                    onClick={() =>
                      followTransition(async () => {
                        if (member) setFollowIntent(!following);
                        await run({ type: "follow", handle, on: !following });
                      })
                    }
                  >
                    {following
                      ? t("إلغاء المتابعة", "Unfollow")
                      : t("متابعة", "Follow")}
                  </button>
                )}
                <ShareProfile handle={handle} />
              </div>
            </div>
            <h2 dir="auto">
              {other?.displayName ? <AccountName name={other.displayName} verification={other.verification} /> :
                (handle === "arabcode" ? "Arab code" : "@" + handle)}
            </h2>
            {(other?.displayName || handle === "arabcode") && (
              <bdi dir="ltr">@{handle}</bdi>
            )}
            {isAgentHandle(handle) && <span className="ac-tag">{t("وكيل ذكاء اصطناعي", "AI agent")}</span>}
            {other?.bio ? (
              <Bio lang={en ? "en" : "ar"} text={other.bio} followInitialHash />
            ) : handle === "arabcode" ? (
              <p>{t("أمثلة من فريق المنصة", "Examples by Arab code")}</p>
            ) : null}
            <PublicLinks links={owner ? me.links : other?.links} />
            <ProfileConnections key={handle} handle={handle}
              displayName={other?.displayName || (handle === "arabcode" ? "Arab code" : "@" + handle)}
              verification={other?.displayName ? other.verification : undefined} viewer={me.handle} run={run} followers={followers} following={(owner ? me.followingCount : other?.followingCount) ?? 0} likes={likes} published={items.length} />
          </div>
        </section>
        {items.length ? (
          grid(items)
        ) : (
          <div className="ac-empty">
            {t("لا توجد أعمال منشورة بعد.", "No published work yet.")}
          </div>
        )}
      </>
    );
  }
  function content() {
    const byType = (w: Work) => filter === "all" || w.kind === filter;
    switch (slug) {
      case "home": {
        const preferences = new Set(
          library.filter((w) => w.saved || w.liked).map((w) => w.kind),
        );
        const score = (w: Work) =>
          Number(preferences.has(w.kind)) +
          2 * Number(people.some((p) => p.handle === w.handle && p.following));
        const items = library
          .filter((w) => (w.id !== "dunes" || filter !== "all") && byType(w))
          .sort((a, b) => score(b) - score(a));
        return (
          <>
            {hero}
            <div className="ac-between">
              <h2>{t("اكتشف أعمال المطورين", "Discover projects")}</h2>
              {more("explore")}
            </div>
            {category}
            {filter === "all" && pins.length > 0 && feed(pins)}
            {grid(items.slice(0, items.length < 6 && filter === "all" ? 3 : 6))}
            <div className="ac-between">
              <h2>{t("الأكثر حفظًا", "Most saved")}</h2>
              {more("explore")}
            </div>
            <div className="ac-ranking">
              {[...library]
                .sort((a, b) => b.saves - a.saves || b.likes - a.likes)
                .slice(0, 4)
                .map((w, i) => (
                  <Link key={w.id} href={path("work/" + w.id)}>
                    <small>0{i + 1}</small>
                    <b>{titleOf(w, en)}</b>
                    <Bookmark />
                    {w.saves}
                  </Link>
                ))}
            </div>
            <div className="ac-between">
              <h2>{t("من المجتمع", "From the community")}</h2>
              {more("community")}
            </div>
            {feed(published.filter((w) => w.kind === "post" && (filter !== "all" || !w.pinned)).slice(0, 2))}
            {people.some((p) => p.handle !== me.handle && !p.following) && (
              <>
                <div className="ac-between">
                  <h2>{t("مطوّرون مقترحون", "Suggested developers")}</h2>
                  {more("developers", t("دليل المطوّرين", "Developer directory"))}
                </div>
                <div className="ac-grid">
                  {people
                    .filter((p) => p.handle !== me.handle && !p.following)
                    .slice(0, 3)
                    .map((p) => (
                      <Link
                        className="ac-box"
                        key={p.handle}
                        href={path("u/" + p.handle)}
                      >
                        <Byline person={p} />
                      </Link>
                    ))}
                </div>
              </>
            )}
          </>
        );
      }
      case "explore":
        return <>
          <FeaturedWorks />
          <Explore pinnedPosts={pins.length ? feed(pins) : null} base={base} sources={sources} send={send} />
        </>;
      case "community":
        return (
          <section className="ac-community-feed">
            <div className="ac-row ac-community-actions">
              <Link className="ac-soft" href={path("developers")}>
                <ContactRound /> {t("دليل المطوّرين", "Developer directory")}
              </Link>
            </div>
            <div>
              <Link className="ac-compose ac-box" href={path("studio/post")}>
                {avatar}
                {t(
                  "شارك فكرة أو اسأل المجتمع…",
                  "Share an idea or ask a question…",
                )}
                <Plus />
              </Link>
              {chips([
                ...all,
                ["post", t("النقاشات", "Discussions")],
                ["following", t("أتابعهم", "Following")],
              ])}
              {feed(
                [...pins, ...published.filter(w => !w.pinned)]
                  .filter((w) =>
                    filter === "following"
                      ? people.some((p) => p.handle === w.handle && p.following)
                      : byType(w),
                  )
                  .slice(0, 30),
              )}
            </div>
          </section>
        );
      case "developers":
        return <Developers ownHandle={me.handle} team={base.team} />;
      case "workspace":
        return (
          <>
            <Creation compact />
            {chips([
              ...all,
              ["draft", t("مسودات", "Drafts")],
              ["live", t("منشورة", "Published")],
            ])}
            {grid(
              mine.filter(
                (w) => filter === "all" || (filter === "live") === !!w.live,
              ),
            )}
          </>
        );
      case "saved":
        return grid(published.filter((w) => w.saved));
      case "u":
        return profile((id || me.handle).toLowerCase());
      case "create":
        return <Creation />;
      case "studio":
        return <Studio {...{ id, run, data }} />;
      case "work":
        return <Detail {...{ id, data, sources, run }} />;
      case "pricing":
        return <Plans />;
      case "admin":
        return adminRole ? <AdminPanel role={adminRole} /> : null;
      case "settings":
        if(oauthPage)return account?.oauthApps && account.verified
         ? <OAuthApps en={en} page={oauthPage}/>
         : <p role="alert">{t("فعّل بريدك أولًا عشان تدير تطبيقات OAuth.","Verify your email to manage OAuth apps.")}</p>;
        return account ? <SettingsPage {...{ name, account, me }} /> : null;
      case "edit-profile":
        return <EditProfilePage me={me} run={run} />;
      case "marketplace": {
        const products = published.filter((w) => w.kind === "product");
        return (
          <>
            <div className="ac-shop">
              <div>
                <h2>{t("اعرض مشروعك للبيع", "List your project")}</h2>
                <p>
                  {t(
                    "كتالوج للعرض وحفظ المنتجات. الدفع غير متاح حاليًا.",
                    "Browse and save listings. Checkout is not available yet.",
                  )}
                </p>
                <Link className="ac-btn" href={path("studio/product")}>
                  <Plus />
                  {t("أضف منتجًا", "List a product")}
                </Link>
              </div>
            </div>
            <h2>{t("المنتجات", "Products")}</h2>
            {products.length ? (
              grid(products)
            ) : (
              <Empty>
                {t("لا توجد منتجات منشورة حتى الآن.", "No listings yet.")}
              </Empty>
            )}
            <h2>{t("نماذج مجانية للتجربة", "Free examples")}</h2>
            {grid(library.slice(0, 3))}
          </>
        );
      }
      case "notifications":
        return (
          <>
            <ModerationNotices />
            <div className="ac-between">
              <small>
                {unseen} {t("غير مقروءة", "unread")}
              </small>
              <button
                className="ac-soft"
                disabled={!unseen}
                onClick={() => run({ type: "read" })}
              >
                {t("تحديد الكل كمقروء", "Mark all read")}
              </button>
            </div>
            {events.length ? (
              events.map((e) => (
                <Link
                  key={e.id}
                  className={
                    "ac-box ac-event " + (e.stamp > me.seen ? "fresh" : "")
                  }
                  href={path(e.target ? "work/" + e.target + (e.kind==="comment"||e.kind==="reply"?"#comments":"") : "u/" + e.handle)}
                >
                  <bdi>@{e.handle}</bdi>{" "}
                  {e.kind === "like"
                    ? t("أعجبه عملك", "liked")
                    : e.kind === "follow"
                      ? t("بدأ بمتابعتك", "followed you")
                      : e.kind==="reply" ? t("ردّ على تعليقك في","replied to your comment on") : t("علّق على", "commented on")}{" "}
                  {e.title}
                  <small>{new Date(e.stamp).toISOString().slice(0, 10)}</small>
                  <p dir="auto">{e.message}</p>
                </Link>
              ))
            ) : (
              <Empty>
                {t(
                  "ستظهر هنا التعليقات والإعجابات والمتابعات الجديدة.",
                  "New replies, likes and follows will appear here.",
                )}
              </Empty>
            )}
          </>
        );
    }
  }
  const [term, setTerm] = useState("");
  return (
    <div
      className={"ac " + (fold ? "ac-fold" : "") + (member ? "" : " ac-guest") + (showDock ? " ac-has-dock" : "")}
    >
      <PinAccess.Provider value={adminRole === "owner" || adminRole === "moderator"}>
      <CommentHost data={data} run={run} workId={slug==="work"?id:""}>
      {member && <aside className="ac-side">{side}</aside>}
      <dialog
        ref={drawer}
        className="ac-drawer"
        onClick={(e) => {
          if (e.target === drawer.current) drawer.current.close();
        }}
      >
        <div>{side}</div>
      </dialog>
      <div className="ac-top">
        {member && (
          <button
            className="ac-mobile ac-icon"
            onClick={() => drawer.current?.showModal()}
            aria-label={t("القائمة", "Menu")}
          >
            <Menu />
          </button>
        )}
        <div className="ac-topbrand">{brand}</div>
        <button
          className="ac-search"
          aria-label={t("بحث", "Search")}
          onClick={() => finder.current?.showModal()}
        >
          <Search />
          <span>
            {t(
              "ابحث عن أكواد ومشاريع ومطورين…",
              "Find code, projects and developers…",
            )}
          </span>
          <kbd dir="ltr">Ctrl K</kbd>
        </button>
        {member ? (
          <>
            <Link className="ac-btn" href={path("create")}>
              <Plus />
              {t("إنشاء", "Create")}
            </Link>
            <Link
              className="ac-icon ac-bell"
              href={path("notifications")}
              aria-label={t("الإشعارات", "Notifications")}
            >
              <Bell />
              {!!unseen && <sup />}
            </Link>
            <Link
              href={path("u/" + me.handle)}
              aria-label={t("ملفي", "Profile")}
            >
              {avatar}
            </Link>
          </>
        ) : (
          <>
            <Link className="ac-btn" href={path("login")}>
              {t("تسجيل الدخول", "Sign in")}
            </Link>
            {tools}
          </>
        )}
      </div>
      <main className="ac-main" aria-busy={busy}>
        <div className="ac-between ac-heading">
          <h1>
            {slug === "home" ? (
              <>
                {t("أهلًا، ", "Welcome, ")}
                <bdi>{name.split(" ")[0]}</bdi>
              </>
            ) : ownProfile ? (
              t("ملفي الشخصي", "My profile")
            ) : (
              title
            )}
          </h1>
          {slug === "home" && more("workspace", t("مشاريعي", "My projects"))}
        </div>
        {content()}
      </main>
      {showDock && <nav className="ac-dock" aria-label={t("التنقل الرئيسي", "Main navigation")}>
        {dockPages.map(page => navLink(pages.findIndex(([name]) => name === page)))}
      </nav>}
      <dialog
        ref={finder}
        className="ac-finder"
        aria-label={t("بحث في المنصة", "Search Arab Code")}
        onClick={(e) => {
          if (e.target === finder.current) finder.current.close();
        }}
      >
        <div className="ac-finder-panel">
          <div className="ac-row ac-finder-field">
            <input
              type="search"
              autoFocus
              aria-label={t("البحث", "Search")}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={t(
                "ابحث بالاسم أو التقنية",
                "Search names or technologies",
              )}
            />
            <button
              className="ac-icon"
              onClick={() => finder.current?.close()}
              aria-label={t("إغلاق", "Close")}
            >
              <X />
            </button>
          </div>
          <div className="ac-finder-results">
            {filtered(published, term)
              .slice(0, 10)
              .map((w) => (
                <Link
                  key={w.id}
                  className="ac-finder-work"
                  onClick={() => finder.current?.close()}
                  href={path("work/" + w.id)}
                >
                  <CodeXml />
                  <span>
                    <strong>{titleOf(w, en)}</strong>
                    {w.tech && <small>{w.tech}</small>}
                  </span>
                </Link>
              ))}
            {people
              .filter((p) =>
                (p.handle + " " + (p.displayName || "").toLowerCase()).includes(
                  term.toLowerCase().replace(/^@/, ""),
                ),
              )
              .slice(0, 6)
              .map((p) => (
                <Link
                  href={path("u/" + p.handle)}
                  onClick={() => finder.current?.close()}
                  key={p.handle}
                >
                  <Byline person={p} />
                </Link>
              ))}
            {!filtered(published, term).length &&
              !people.some((p) =>
                (p.handle + " " + (p.displayName || "").toLowerCase()).includes(
                  term.toLowerCase().replace(/^@/, ""),
                ),
              ) && <p>{t("لا توجد نتائج", "No results")}</p>}
          </div>
        </div>
      </dialog>
      </CommentHost>
      </PinAccess.Provider>
      {message && (
        <div className="ac-toast" role="alert">
          {message}
        </div>
      )}
    </div>
  );
}
