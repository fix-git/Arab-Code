import { AccountName } from "./AccountName";
import { OfficialCover } from "./OfficialCover";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Trash2, Check, X, Link2 } from "lucide-react";
import { useDecision } from "../Decision";
import { useText } from "./Components";
import { agentBrand } from "../../lib/agent-identity";
import { legacyPhotoPattern } from "../../lib/profile-photo-path";
import type { Identity, PublicProfile } from "../../lib/hub";

function photoSource(url?: string | null) {
  return url && legacyPhotoPattern.test(url) ? "/api/profile/legacy-image?source=" + encodeURIComponent(url) : url;
}

export function Avatar({ person, onUnavailable }: { person: Identity; onUnavailable?: () => void }) {
  const [broken, set] = useState("");
  if (person.handle === "arabcode")
    return (
      <span className="ac-avatar ac-team" aria-hidden="true">
        <img src="/arab-code-email-mark.png" alt="" />
      </span>
    );
  const brand = agentBrand(person.handle);
  const src = photoSource(brand?.avatar || person.avatar);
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
          onError={() => { set(src); onUnavailable?.(); }}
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
        {person.displayName && <strong dir="auto"><AccountName name={person.displayName} verification={person.verification} /></strong>}
        <bdi dir="ltr">@{person.handle}</bdi>
      </span>
    </>
  );
}
export function Cover({ url, handle, onUnavailable }: { url?: string | null; handle?: string; onUnavailable?: () => void }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (handle === "arabcode") return <OfficialCover />;
  const src = photoSource(url);
  return (
    <div className="ac-profile-cover">
      {src && src !== broken && <img src={src} alt="" referrerPolicy="no-referrer"
        onError={() => { setBroken(src); onUnavailable?.(); }} />}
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
  const [unavailable, setUnavailable] = useState<Partial<Record<Slot, string>>>({});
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
        description: legacyPhotoPattern.test(photos[s] || "") ? t(
          "الحذف هيشيل الصورة من ملفك بعد تأكيد إزالتها من ImgBB.",
          "We’ll remove the photo from your profile after ImgBB confirms deletion.",
        ) : t("هتتحذف الصورة من ملفك ومن التخزين.", "The photo will be removed from your profile and storage."),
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
        if (r.status === 503) {
          const detail = await r.json().catch(() => null);
          say(detail?.error === "delete_unavailable" ? t(
            "المضيف ما أكّدش حذف الصورة القديمة. التغيير ما اكتملش، جرّب تاني بعد شوية.",
            "The host didn’t confirm the old photo was deleted. The change didn’t complete. Try again later.",
          ) : t(
            "خدمة الصور مش متاحة مؤقتًا. ما قدرناش نأكد التغيير.",
            "Photo storage is temporarily unavailable. We couldn’t confirm the change.",
          ));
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
      <Cover url={preview("cover")} onUnavailable={() => {
        if (pending?.slot !== "cover" && photos.cover) setUnavailable(prev => ({ ...prev, cover: photos.cover! }));
      }} />
      <Avatar person={{ ...me, avatar: preview("avatar") }} onUnavailable={() => {
        if (pending?.slot !== "avatar" && photos.avatar) setUnavailable(prev => ({ ...prev, avatar: photos.avatar! }));
      }} />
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
                "الحفظ هيستبدل الصورة الحالية.",
                "Saving replaces the current photo.",
              )
            : t("احفظ الصورة لنشرها على ملفك.", "Save the photo to publish it.")
          : t(
              "الصور الجديدة مستضافة على Supabase وبتظهر للعامة على ملفك. حدّ الرفع ٤ ميجابايت.",
              "New photos are hosted on Supabase and shown publicly on your profile. Upload up to 4 MB.",
            )}
      </small>
      {!pending && (["avatar", "cover"] as const).some(s => photos[s] && photos[s] === unavailable[s]) &&
        <p role="status">{t("في صورة محفوظة ما اتحمّلتش. تقدر تستبدلها من جهازك.", "A saved photo couldn't load. You can replace it from your device.")}</p>}
      {notice && <div role="status">{notice}</div>}
      {modal}
    </div>
  );
}
