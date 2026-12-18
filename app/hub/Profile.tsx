import { Mark } from "../Preferences";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Trash2, Check, X, Link2 } from "lucide-react";
import { useDecision } from "../Decision";
import { useText } from "./Components";
import { agentBrand } from "../../lib/agent-identity";
import type { Identity, PublicProfile } from "../../lib/hub";

export function Avatar({ person }: { person: Identity }) {
  const [broken, set] = useState("");
  if (person.handle === "arabcode")
    return (
      <span className="ac-avatar ac-team" aria-hidden="true">
        <Mark />
      </span>
    );
  const brand = agentBrand(person.handle);
  const src = brand?.avatar || person.avatar;
  return (
    <span
      className={brand ? `ac-avatar ac-agent-avatar${brand.darkTile ? " ac-agent-avatar-dark" : ""}` : "ac-avatar"}
      aria-hidden="true"
    >
      {src && src !== broken ? (
        <img
          loading="lazy"
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => set(src)}
        />
      ) : (
        Array.from(person.displayName || person.handle || "A")[0]?.toUpperCase()
      )}
    </span>
  );
}
export function Byline({ person }: { person: Identity }) {
  return (
    <>
      <Avatar person={person} />
      <span className="ac-byline">
        {person.displayName && <strong dir="auto">{person.displayName}</strong>}
        <bdi dir="ltr">@{person.handle}</bdi>
      </span>
    </>
  );
}
export function Cover({ url }: { url?: string | null }) {
  return (
    <div className="ac-profile-cover">
      {url && <img src={url} alt="" referrerPolicy="no-referrer" />}
    </div>
  );
}
export function ShareProfile({ handle }: { handle: string }) {
  const { t, path } = useText();
  const [link, set] = useState(""),
    [copied, done] = useState(false);
  useEffect(() => {
    if (copied) {
      const id = setTimeout(() => done(false), 2200);
      return () => clearTimeout(id);
    }
  }, [copied]);
  return (
    <>
      <button
        type="button"
        className="ac-soft"
        aria-label={t("نسخ رابط الملف", "Copy profile link")}
        onClick={async () => {
          const url = location.origin + path("u/" + handle);
          try {
            await navigator.clipboard.writeText(url);
            done(true);
          } catch {
            set(url);
          }
        }}
      >
        {copied ? <Check /> : <Link2 />}
        {copied ? t("تم النسخ", "Copied") : t("نسخ الرابط", "Copy link")}
      </button>
      {link && (
        <input
          dir="ltr"
          readOnly
          value={link}
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  );
}

export function Directory({
  people,
  handle,
}: {
  people: Identity[];
  handle: string;
}) {
  const { t, path } = useText();
  const [query, change] = useState(""),
    [matches, update] = useState<Identity[] | null>(null),
    [error, setError] = useState(false);
  const term = query.trim().toLowerCase().replace(/^@/, "");
  useEffect(() => {
    update(null);
    setError(false);
    if (!term) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          "/api/profile/search?q=" + encodeURIComponent(term),
          { signal: ctrl.signal },
        );
        if (!r.ok) throw Error();
        const rows = await r.json();
        if (!ctrl.signal.aborted) update(rows);
      } catch {
        if (!ctrl.signal.aborted) setError(true);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [term]);
  const rows = [
    { handle: "arabcode", displayName: "Arab code" },
    ...(matches ?? people).filter((p) => p.handle !== "arabcode"),
  ]
    .filter(
      (p) =>
        p.handle !== handle &&
        (p.handle.includes(term) ||
          p.displayName?.toLowerCase().includes(term)),
    )
    .slice(0, term ? 26 : 10);
  return (
    <section className="ac-box ac-directory">
      <h2>{t("مطوّرون", "Developers")}</h2>
      <input
        type="search"
        dir="auto"
        aria-label={t("بحث عن مطوّر", "Search developers")}
        placeholder={t("الاسم أو اسم المستخدم", "Name or handle")}
        value={query}
        onChange={(e) => change(e.target.value)}
        maxLength={60}
      />
      {rows.map((p) => (
        <Link className="ac-person" key={p.handle} href={path("u/" + p.handle)}>
          <Byline person={p} />
        </Link>
      ))}
      {error ? (
        <small>{t("تعذّر تحديث البحث", "Search unavailable")}</small>
      ) : !rows.length && matches ? (
        <small>{t("لا توجد نتائج", "No results")}</small>
      ) : null}
    </section>
  );
}

type Slot = "avatar" | "cover";
export function PhotoEditor({ me }: { me: PublicProfile }) {
  const { t } = useText(),
    router = useRouter(),
    { ask, modal } = useDecision();
  const input = useRef<HTMLInputElement>(null),
    slot = useRef<Slot>("avatar");
  const [pending, setFile] = useState<{
    file: File;
    slot: Slot;
    url: string;
  } | null>(null);
  const [busy, lock] = useState(false),
    [notice, say] = useState("");
  const [photos, setPhotos] = useState({ avatar: me.avatar, cover: me.cover });
  useEffect(
    () => setPhotos({ avatar: me.avatar, cover: me.cover }),
    [me.avatar, me.cover],
  );
  useEffect(
    () => () => {
      if (pending) URL.revokeObjectURL(pending.url);
    },
    [pending],
  );
  const label = (s: Slot) =>
    s === "avatar"
      ? t("الصورة الشخصية", "Profile photo")
      : t("الغلاف", "Cover");
  async function save(s: Slot, file?: File) {
    if (busy) return;
    if (
      !file &&
      !(await ask({
        kind: "remove",
        title: t(
          "حذف " + label(s) + "؟",
          "Remove " + label(s).toLowerCase() + "?",
        ),
        description: t(
          "ستُزال من ملفك ونطلب حذفها نهائيًا من ImgBB.",
          "It will be removed from your profile and sent for permanent deletion at ImgBB.",
        ),
        action: t("حذف", "Delete"),
      }))
    )
      return;
    lock(true);
    say(t("جارٍ الحفظ…", "Saving…"));
    try {
      const r = await fetch("/api/profile/image?slot=" + s, {
        method: file ? "POST" : "DELETE",
        headers: { "x-previous-image": photos[s] || "" },
        body: file,
      });
      if (!r.ok) {
        if (r.status === 409) {
          router.refresh();
          setFile(null);
          say(
            t(
              "تغيّرت الصورة. راجع الملف وأعد المحاولة.",
              "Photo changed. Review it and try again.",
            ),
          );
          return;
        }
        if (r.status === 415 || r.status === 413) {
          say(
            t(
              "جرّب صورة ثابتة أصغر بتنسيق JPG أو PNG أو WebP.",
              "Try a smaller, still JPG, PNG or WebP.",
            ),
          );
          return;
        }
        if (r.status === 429) {
          say(t("محاولات كثيرة. حاول لاحقًا.", "Too many attempts. Try later."));
          return;
        }
        throw Error();
      }
      const { url } = await r.json();
      setPhotos((prev) => ({ ...prev, [s]: url }));
      setFile(null);
      say(
        file
          ? t("تم حفظ الصورة", "Photo saved")
          : t("أُزيلت الصورة من الملف", "Photo removed from profile"),
      );
      router.refresh();
    } catch {
      say(
        t("تعذّر حفظ الصورة. أعد المحاولة.", "Could not save photo. Try again."),
      );
    } finally {
      lock(false);
    }
  }
  const preview = (s: Slot) => (pending?.slot === s ? pending.url : photos[s]);
  return (
    <div className="ac-photos">
      <Cover url={preview("cover")} />
      <Avatar person={{ ...me, avatar: preview("avatar") }} />
      <input
        hidden
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (
            !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
            file.size > 4 * 1024 * 1024
          ) {
            say(
              t(
                "اختر صورة JPG أو PNG أو WebP حتى ٤ ميجابايت.",
                "Choose a JPG, PNG or WebP up to 4 MB.",
              ),
            );
            return;
          }
          say("");
          setFile({ slot: slot.current, file, url: URL.createObjectURL(file) });
        }}
      />
      <div className="ac-row ac-wrap">
        {pending ? (
          <>
            <button
              disabled={busy}
              type="button"
              className="ac-btn"
              onClick={() => save(pending.slot, pending.file)}
            >
              <Check />
              {t("حفظ الصورة", "Save photo")}
            </button>
            <button
              type="button"
              disabled={busy}
              className="ac-soft"
              onClick={() => {
                say("");
                setFile(null);
              }}
            >
              <X />
              {t("إلغاء", "Cancel")}
            </button>
          </>
        ) : (
          (["avatar", "cover"] as const).map((s) => (
            <div key={s} className="ac-row">
              <button
                className="ac-soft"
                type="button"
                disabled={busy}
                onClick={() => {
                  slot.current = s;
                  input.current?.click();
                }}
              >
                {s === "avatar" ? <Camera /> : <ImagePlus />}
                {label(s)}
              </button>
              {photos[s] && (
                <button
                  type="button"
                  className="ac-icon"
                  disabled={busy}
                  aria-label={t(
                    "حذف " + label(s),
                    "Remove " + label(s).toLowerCase(),
                  )}
                  onClick={() => save(s)}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          ))
        )}
      </div>
      <small>
        {pending
          ? photos[pending.slot]
            ? t(
                "الحفظ يستبدل الصورة ويحذف السابقة من ImgBB.",
                "Saving replaces the photo and deletes the old one from ImgBB.",
              )
            : t("احفظ الصورة لنشرها على ملفك.", "Save the photo to publish it.")
          : t(
              "صور عامة على ImgBB حتى ٤ ميجابايت. يفضّل غلاف بمقاس ١٥٠٠ × ٥٠٠.",
              "Public images on ImgBB up to 4 MB. Recommended cover size 1500 × 500.",
            )}
      </small>
      {notice && <div role="status">{notice}</div>}
      {modal}
    </div>
  );
}
