import { useEffect, useState } from "react";
import {
  Check,
  Crown,
  SunMoon,
  Globe,
  LogOut,
  Sparkles,
  Play,
  CodeXml,
  BookOpen,
} from "lucide-react";
import Link from "next/link";
import { usePreferences } from "../Preferences";
import type { Snapshot } from "../../lib/hub";
import type { Run } from "./pages";
import { Copy, useText } from "./Components";
export function SettingsPage({
  name,
  account,
  me,
  run,
}: {
  name: string;
  account: { email: string; provider: string; verified: boolean };
  me: Snapshot["me"];
  run: Run;
}) {
  const { t, path } = useText(),
    { toggleTheme, toggleLanguage } = usePreferences();
  const [handle, H] = useState(me.handle),
    [bio, B] = useState(me.bio),
    [status, S] = useState("");
  async function logout() {
    try {
      const r = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (r.ok) {
        location.replace(path(""));
        return;
      }
    } catch {}
    S(t("تعذّر تسجيل الخروج", "Sign out failed"));
  }
  return (
    <div className="ac-columns">
      <form
        className="ac-box ac-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          S("");
          const r = await run({ type: "profile", handle, bio });
          if (r?.handle) {
            H(r.handle);
            S(t("تم حفظ الملف", "Profile saved"));
          }
        }}
      >
        <h2>{t("الملف العام", "Public profile")}</h2>
        <label>
          {t("اسم المستخدم", "Handle")}
          <input
            dir="ltr"
            value={handle}
            pattern="[a-zA-Z][a-zA-Z0-9_\-]{2,23}"
            required
            maxLength={24}
            onChange={(e) => H(e.target.value.toLowerCase())}
          />
          <small>
            {t(
              "٣ إلى ٢٤ حرفًا. ابدأ بحرف إنجليزي، ويمكنك استخدام أرقام وشرطة وشرطة سفلية. تغيير الاسم يغيّر رابطك.",
              "3–24 characters. Start with a letter, then use letters, digits, hyphens or underscores. Changing it changes your link.",
            )}
          </small>
        </label>
        <label>
          {t("نبذة عنك", "Bio")}
          <textarea
            dir="auto"
            rows={4}
            maxLength={180}
            value={bio}
            onChange={(e) => B(e.target.value)}
          />
        </label>
        <div className="ac-row ac-wrap">
          <button className="ac-btn">
            {t("حفظ التعديلات", "Save changes")}
          </button>
          <Link href={path("u/" + me.handle)}>
            {t("زيارة الملف", "View profile")}
          </Link>
        </div>
        <small role="status">{status}</small>
      </form>
      <div className="ac-stack">
        <div className="ac-box ac-stack">
          <h2>{t("الحساب والأمان", "Account & security")}</h2>
          <strong dir="auto">{name}</strong>
          <bdi>{account.email}</bdi>
          <p>
            {account.provider} ·{" "}
            {account.verified
              ? t("موثّق", "Verified")
              : t("البريد غير موثّق", "Email not verified")}
          </p>
          <small>
            {t(
              "بيانات الدخول دي خاصة بيك.",
              "These sign-in details are private.",
            )}
          </small>
          <button className="ac-soft" onClick={logout}>
            <LogOut />
            {t("تسجيل الخروج", "Sign out")}
          </button>
        </div>
        <div className="ac-box ac-stack">
          <h2>{t("التفضيلات", "Preferences")}</h2>
          <button onClick={toggleTheme}>
            <SunMoon />
            {t("تبديل المظهر", "Switch theme")}
          </button>
          <button onClick={toggleLanguage}>
            <Globe />
            {t("English", "العربية")}
          </button>
          <Link href={path("privacy")}>
            {t("سياسة الخصوصية", "Privacy policy")}
          </Link>
        </div>
      </div>
    </div>
  );
}
export function Tools() {
  const { t } = useText(),
    [mode, M] = useState("JSON"),
    [input, V] = useState('{"platform":"Arab code","year":2026}'),
    [decode, D] = useState(false),
    [out, O] = useState(""),
    [error, E] = useState("");
  const modes = ["JSON", "Base64", "URL", "SHA-256", "UUID", "HEX → RGB"];
  async function calculate() {
    E("");
    O("");
    try {
      switch (mode) {
        case "JSON":
          O(JSON.stringify(JSON.parse(input), null, decode ? 0 : 2));
          break;
        case "Base64":
          O(
            decode
              ? new TextDecoder("utf-8", { fatal: true }).decode(
                  Uint8Array.from(atob(input), (c) => c.charCodeAt(0)),
                )
              : btoa(
                  Array.from(new TextEncoder().encode(input), (n) =>
                    String.fromCharCode(n),
                  ).join(""),
                ),
          );
          break;
        case "SHA-256":
          O(
            Array.from(
              new Uint8Array(
                await crypto.subtle.digest(
                  "SHA-256",
                  new TextEncoder().encode(input),
                ),
              ),
              (b) => b.toString(16).padStart(2, "0"),
            ).join(""),
          );
          break;
        case "UUID":
          O(crypto.randomUUID());
          break;
        case "URL":
          O(decode ? decodeURIComponent(input) : encodeURIComponent(input));
          break;
        default: {
          const v = input.trim().replace(/^#/, "");
          if (!/^[a-f0-9]{6}$/i.test(v)) throw Error();
          O(
            "rgb(" +
              v
                .match(/../g)!
                .map((x) => parseInt(x, 16))
                .join(", ") +
              ")",
          );
        }
      }
    } catch {
      E(
        t(
          "القيمة غير صالحة للأداة المختارة.",
          "Invalid input for the selected tool.",
        ),
      );
    }
  }
  return (
    <div className="ac-stack">
      <div className="ac-chips">
        {modes.map((m) => (
          <button
            key={m}
            aria-pressed={mode === m}
            onClick={() => {
              M(m);
              O("");
              E("");
              D(false);
              V(
                m === "JSON"
                  ? '{"platform":"Arab code"}'
                  : m === "HEX → RGB"
                    ? "#CC785C"
                    : "Arab code",
              );
            }}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="ac-box ac-stack">
        <h2 dir="ltr">{mode}</h2>
        <small>
          {t("الأدوات تعمل على جهازك.", "Processed locally on your device.")}
        </small>
        {mode !== "UUID" && (
          <textarea
            dir="ltr"
            rows={7}
            aria-label={t("النص", "Input")}
            maxLength={96000}
            value={input}
            onChange={(e) => {
              V(e.target.value);
              O("");
              E("");
            }}
          />
        )}
        <div className="ac-row ac-wrap">
          {["Base64", "URL", "JSON"].includes(mode) && (
            <button
              className="ac-soft"
              onClick={() => {
                D(!decode);
                O("");
                E("");
              }}
            >
              {mode === "JSON"
                ? decode
                  ? t("تصغير", "Minify")
                  : t("تنسيق", "Format")
                : decode
                  ? t("فك الترميز", "Decode")
                  : t("ترميز", "Encode")}{" "}
              ⇄
            </button>
          )}
          <button onClick={calculate} className="ac-btn">
            <Play />
            {mode === "UUID" ? t("توليد", "Generate") : t("تنفيذ", "Run")}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {out && (
          <>
            <pre className="ac-code" dir="ltr">
              {out}
            </pre>
            <Copy value={out} />
          </>
        )}
      </div>
    </div>
  );
}
type Model = {
  availability: (o: object) => Promise<string>;
  create: (
    o: object,
  ) => Promise<{ prompt: (s: string) => Promise<string>; destroy: () => void }>;
};
const options = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};
function model() {
  return (window as Window & { LanguageModel?: Model }).LanguageModel;
}
export function Assistant() {
  const { t } = useText();
  const [mode, M] = useState(0),
    [code, C] = useState(""),
    [out, O] = useState(""),
    [pending, P] = useState(false),
    [available, A] = useState(false);
  const tasks = [
    "Explain this code step by step and give an input and output example.",
    "Review this code for correctness and readability. Suggest small fixes.",
    "Write unit tests for normal and edge cases for this code.",
  ];
  const prompt = tasks[mode] + " Respond in English.\n\n" + code;
  useEffect(() => {
    model()
      ?.availability(options)
      .then((v) => A(v === "available"))
      .catch(() => A(false));
  }, []);
  async function ask() {
    P(true);
    O("");
    try {
      const session = await model()!.create(options);
      try {
        O(await session.prompt(prompt));
      } finally {
        session.destroy();
      }
    } catch {
      O(
        t(
          "الموديل المحلي لم يكمل الطلب. جرّب كودًا أقصر.",
          "Local model could not finish. Try a shorter snippet.",
        ),
      );
    } finally {
      P(false);
    }
  }
  return (
    <div className="ac-stack">
      <div className="ac-box ac-stack">
        <span className="ac-badge">
          <Sparkles />
        </span>
        <h2>{t("مساعد الكود المحلي", "Local code assistant")}</h2>
        <p>
          {available
            ? t(
                "الموديل المحلي جاهز. الرد بالإنجليزية. راجع الاقتراحات قبل استخدامها.",
                "Local model ready. Replies are in English. Check suggestions before use.",
              )
            : t(
                "الموديل المحلي غير متاح في هذا المتصفح. جهّز طلبك وانسخه للمساعد اللي بتستخدمه.",
                "No local model available in this browser. Prepare a prompt to copy into your preferred assistant.",
              )}
        </p>
        <div className="ac-chips">
          {[
            t("شرح الكود", "Explain"),
            t("مراجعة", "Review"),
            t("كتابة اختبارات", "Write tests"),
          ].map((s, i) => (
            <button
              key={i}
              disabled={pending}
              aria-pressed={mode === i}
              onClick={() => {
                M(i);
                O("");
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <textarea
          dir="ltr"
          disabled={pending}
          aria-label={t("الكود", "Code")}
          className="ac-code"
          rows={9}
          maxLength={8000}
          value={code}
          onChange={(e) => {
            C(e.target.value);
            O("");
          }}
          placeholder="function sum(a, b) { return a + b }"
        />
        <small>
          {t(
            "احذف مفاتيح الوصول والبيانات الخاصة قبل النسخ. لا نرسل الكود لخدمة خارجية.",
            "Remove private data before copying. Your code is not sent to an external provider.",
          )}
        </small>
        {available ? (
          <button
            className="ac-btn"
            disabled={!code.trim() || pending}
            onClick={ask}
          >
            <Sparkles />
            {pending
              ? t("جارٍ المعالجة…", "Working…")
              : t("اسأل المساعد", "Ask assistant")}
          </button>
        ) : (
          <>
            <h3>{t("الطلب الجاهز", "Prepared prompt")}</h3>
            <pre className="ac-copy" dir="ltr">
              {prompt}
            </pre>
            <Copy value={prompt} />
          </>
        )}
        {out && (
          <pre dir="auto" className="ac-copy">
            {out}
          </pre>
        )}
      </div>
    </div>
  );
}
export function Learn() {
  const { t, path } = useText(),
    [ix, I] = useState(0),
    [answer, A] = useState(-1);
  const lessons = [
    [
      "HTML",
      "orbit",
      t("هيكل الصفحة", "Page structure"),
      t(
        "يمثّل main المحتوى الأساسي، ويجمع nav روابط التنقّل. استخدم h1 للعنوان الرئيسي ثم h2 لعناوين الأقسام. افتح كود أوربت وجرّب تغيير العنوان.",
        "Use main for the primary content, nav for navigation and h1 for the page heading. Use h2 for section headings. Open Orbit and try changing the heading.",
      ),
      "<main><h1>Orbit</h1></main>",
      t(
        "أي عنصر يعبّر عن المحتوى الأساسي؟",
        "Which element represents the main content?",
      ),
      ["nav", "main", "footer"],
      1,
    ],
    [
      "CSS",
      "palette",
      t("تدوير العناصر", "Rotating elements"),
      t(
        "تغيّر rotate زاوية العنصر، بينما تحدد transform-origin النقطة اللي بيلف حولها. اختار منتصف الحافة السفلية عشان تعمل مروحة ألوان.",
        "rotate changes an angle and transform-origin sets its pivot point. Use the center of the bottom edge to make a swatch fan.",
      ),
      "transform-origin: 50% 100%;\ntransform: rotate(26deg);",
      t("إيه اللي بيحدد نقطة الدوران؟", "Which property defines the pivot?"),
      ["transform-origin", "color", "display"],
      0,
    ],
    [
      "React",
      "timer",
      t("حالة المؤقّت", "Timer state"),
      t(
        "تحتفظ useState بالقيمة بين مرات العرض. استخدم دالة لتحديثها من القيمة السابقة. عند إنشاء مؤقّت في useEffect أوقفه في دالة التنظيف.",
        "useState persists values between renders. Use a function to update earlier state. Clear a timer in the cleanup function of useEffect.",
      ),
      "const [left, setLeft] = useState(60);\nsetLeft(n => Math.max(0, n - 1));",
      t("ما القيمة بعد تحديث واحد؟", "What is the value after one update?"),
      ["60", "61", "59"],
      2,
    ],
  ] as const;
  const [name, id, title, body, example, question, answers, right] =
    lessons[ix];
  return (
    <div className="ac-columns">
      <div className="ac-box ac-stack">
        <small>
          {ix + 1} / 3 · {name}
        </small>
        <h2>{title}</h2>
        <p>{body}</p>
        <pre className="ac-code" dir="ltr">
          {example}
        </pre>
        <Link href={path("work/" + id)}>
          <CodeXml /> {t("شاهد مثالًا عمليًا", "See working example")}
        </Link>
        <h3>{question}</h3>
        <div className="ac-chips">
          {answers.map((a, i) => (
            <button key={a} aria-pressed={i === answer} onClick={() => A(i)}>
              {a}
            </button>
          ))}
        </div>
        {answer >= 0 && (
          <p role="status">
            {answer === right
              ? t("إجابة صحيحة!", "Correct!")
              : t("جرّب مرة تانية.", "Try again.")}
          </p>
        )}
        {answer === right &&
          (ix < 2 ? (
            <button
              className="ac-btn"
              onClick={() => {
                I(ix + 1);
                A(-1);
              }}
            >
              {t("الدرس التالي", "Next lesson")}
            </button>
          ) : (
            <Link className="ac-btn" href={path("studio/web")}>
              {t("ابدأ صفحة ويب", "Create a web page")}
            </Link>
          ))}
      </div>
      <div className="ac-box ac-stack">
        {lessons.map(([n, , l], i) => (
          <button
            key={n}
            className="ac-soft"
            aria-pressed={ix === i}
            onClick={() => {
              I(i);
              A(-1);
            }}
          >
            <BookOpen />
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
export function Plans() {
  const { path, t } = useText();
  return (
    <div className="ac-plans">
      {[false, true].map((paid) => (
        <div key={String(paid)} className="ac-box ac-stack">
          <span className="ac-badge">{paid ? <Crown /> : <CodeXml />}</span>
          <h2>{paid ? t("اشتراك مدفوع", "Paid plan") : t("مجاني", "Free")}</h2>
          <p>
            {paid
              ? t(
                  "هنعلن تفاصيل الباقة والسعر قبل فتح الاشتراكات.",
                  "Features and pricing will be announced before subscriptions open.",
                )
              : t("باقتك الحالية", "Your current plan")}
          </p>
          {!paid &&
            [
              t("نشر المشاريع وحفظ المسودات", "Publish and save drafts"),
              t("التفاعل مع المجتمع", "Community access"),
              t("الأدوات والدروس", "Tools and lessons"),
            ].map((s) => (
              <div key={s} className="ac-row">
                <Check />
                {s}
              </div>
            ))}
          {paid ? (
            <span className="ac-tag">{t("قريبًا", "Coming soon")}</span>
          ) : (
            <Link href={path("create")} className="ac-btn">
              {t("ابدأ مشروعًا", "Start a project")}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
