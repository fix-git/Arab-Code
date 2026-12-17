"use client";
import { useState, useEffect } from "react";
import {
  Search,
  Globe,
  Sun,
  Moon,
  Menu,
  X,
  Layers3,
  MessagesSquare,
  Store,
  BrainCircuit,
  Plus,
  Check,
} from "lucide-react";
import { useExamples } from "./Showcase";

function Brand() {
  return (
    <a href="#home" className="brand" dir="ltr" aria-label="Arab code">
      <svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">
        <g transform="translate(256 256) scale(1.7) translate(-256 -256)">
          <polygon points="113,372 165,372 255,140 203,140" />
          <path
            fillRule="evenodd"
            d="M 267 140 L 357 372 L 305 372 L 283 316 L 199 316 Z M 241 206 L 216 272 L 266 272 Z"
          />
          <polygon points="283,140 309,140 399,372 373,372" />
        </g>
      </svg>
      Arab code
    </a>
  );
}

export default function Home({ sources }: { sources: string[] }) {
  const [en, setEn] = useState(false);
  const [dark, setDark] = useState(false);
  const [menu, setMenu] = useState(false);
  const [active, setActive] = useState("home");
  const t = (ar: string, english: string) => (en ? english : ar);
  const { search, gallery, popup, focusSearch } = useExamples({ en, sources });
  useEffect(() => {
    try {
      setEn(localStorage.getItem("arab-lang") === "en");
      setDark(localStorage.getItem("bmg-theme") === "dark");
    } catch {}
    const sections = ["home", "explore", "platform", "plans", "questions"].map(
      (s) => document.getElementById(s)!,
    );
    function scroll() {
      const current = sections
        .filter((s) => s.getBoundingClientRect().top <= 125)
        .pop();
      setActive(
        window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 2
          ? "questions"
          : (current?.id ?? "home"),
      );
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") setMenu(false);
    }
    scroll();
    window.addEventListener("scroll", scroll);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "ar";
    document.documentElement.dir = en ? "ltr" : "rtl";
    document.title = en
      ? "Arab code | Arab developer community"
      : "Arab code | مجتمع المطورين العرب";
  }, [en]);
  function toggleLanguage() {
    setEn(!en);
    setMenu(false);
    try {
      localStorage.setItem("arab-lang", !en ? "en" : "ar");
    } catch {}
  }
  function toggleTheme() {
    setDark(!dark);
    try {
      localStorage.setItem("bmg-theme", !dark ? "dark" : "light");
    } catch {}
  }
  const nav = [
    ["explore", t("كيف تعمل؟", "How it works")],
    ["platform", t("الخدمات", "Services")],
    ["plans", t("الاشتراكات", "Plans")],
    ["questions", t("الأسئلة الشائعة", "FAQ")],
  ];
  const features = [
    {
      Icon: Layers3,
      title: t("انشر أعمالك", "Publish your work"),
      body: t(
        "من سكربت JavaScript صغير إلى مشروع كامل، اعرض الكود مع النتيجة واشرح طريقة تشغيله.",
        "Share anything from a short JavaScript snippet to a full project. Show the result alongside the source and explain how to run it.",
      ),
    },
    {
      Icon: MessagesSquare,
      title: t("تعلّم مع المجتمع", "Learn together"),
      body: t(
        "اسأل عن جزء حيّرك في الكود، وناقش مع مطورين عرب طرقًا مختلفة لحل المشكلة نفسها.",
        "Ask about a tricky line of code and compare different solutions with other Arab developers.",
      ),
    },
    {
      Icon: Store,
      title: t("اعرض مشاريعك للبيع", "Sell your projects"),
      body: t(
        "شارك أعمالك مجانًا أو اعرض قوالبك ومشاريعك للبيع مع شرح لما يحصل عليه المشتري.",
        "Share your work freely or list a paid template with a clear description of what buyers receive.",
      ),
    },
    {
      Icon: BrainCircuit,
      title: t("أدوات للمطوّرين", "Developer tools"),
      body: t(
        "عاين الصفحات وانسخ المقتطفات، واستعن بأدوات الذكاء الاصطناعي لفهم الكود وتطويره.",
        "Preview pages, copy snippets, and use AI tools to understand and improve your code.",
      ),
    },
  ];
  const questions = [
    [
      t("ماذا سأتمكن من نشره على Arab code؟", "What can I share on Arab code?"),
      t(
        "ستتمكن من نشر مشروع كامل، أو صفحة HTML وCSS، أو سكربت JavaScript، أو مقتطفًا صغيرًا يشرح فكرة برمجية.",
        "Publish a complete project, an HTML and CSS page, a JavaScript file, or a small snippet illustrating a programming concept.",
      ),
    ],
    [
      t(
        "هل أحتاج إلى حساب لتجربة الأمثلة؟",
        "Do I need an account to try the examples?",
      ),
      t(
        "لا. افتح أي مثال من عرض المنصة، وبدّل بين المعاينة والكود. يمكنك نسخ الكود مباشرة من المتصفح.",
        "No. Open any example in the live demo, switch between Preview and Code, and copy its source straight from your browser.",
      ),
    ],
    [
      t("هل يمكنني بيع مشروع كامل؟", "Can I sell a full project?"),
      t(
        "سيدعم المتجر بيع المشاريع الكاملة إلى جانب نشر الأكواد المجانية. البيع والدفع غير متاحين في هذه النسخة.",
        "The marketplace will support full projects alongside free code. Selling and payments are not available in this version.",
      ),
    ],
    [
      t("متى تتاح أدوات الذكاء الاصطناعي؟", "When can I use the AI tools?"),
      t(
        "أدوات الذكاء الاصطناعي قيد التجهيز. سنعلن تفاصيل الإتاحة وحدود الاستخدام مع إطلاقها.",
        "AI tools are in development. Access and usage limits will be announced at launch.",
      ),
    ],
  ];
  return (
    <div
      id="home"
      className={dark ? "site dark" : "site"}
      dir={en ? "ltr" : "rtl"}
      lang={en ? "en" : "ar"}
    >
      <header>
        <div className="wrap bar">
          <div className="logoWrap" onClick={() => setMenu(false)}>
            <Brand />
          </div>
          <nav
            id="nav"
            aria-label={t("التنقل الرئيسي", "Main navigation")}
            className={menu ? "open" : ""}
          >
            {nav.map(([id, label]) => (
              <a
                key={id}
                aria-current={active === id ? "location" : undefined}
                href={"#" + id}
                onClick={() => setMenu(false)}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="tools">
            <button
              className="quickSearch"
              onClick={() => {
                setMenu(false);
                focusSearch();
              }}
            >
              <Search />
              {t("بحث…", "Search…")}
              <kbd dir="ltr">Ctrl K</kbd>
            </button>
            <button
              className="languageButton"
              aria-label={en ? "العربية" : "English"}
              onClick={toggleLanguage}
            >
              <Globe />
              {t("EN", "عربي")}
            </button>
            <button
              className="theme"
              aria-label={
                dark
                  ? t("الوضع الفاتح", "Light mode")
                  : t("الوضع الداكن", "Dark mode")
              }
              onClick={toggleTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <a className="login" href="/login.html">
              {t("تسجيل الدخول", "Log in")}
            </a>
            <a className="action start" href="#explore">
              {t("ابدأ الآن", "Get started")}
            </a>
            <button
              className="menu"
              aria-expanded={menu}
              aria-controls="nav"
              aria-label={t("القائمة", "Menu")}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main onClick={() => setMenu(false)}>
        <section className="intro">
          <div className="center">
            <h1>
              {t("شارك مشاريعك مع", "Share your work with")}
              <br />
              {t("مجتمع المطوّرين العرب", "the Arab developer community")}
            </h1>
            <p>
              {t(
                "من مقتطف كود إلى مشروع كامل. انشر أعمالك، وجرّب مشاريع الآخرين، وتعلّم من الكود مباشرةً.",
                "From a small snippet to a full application. Publish your work, try projects in your browser and learn from the source.",
              )}
            </p>
            <div className="ctas">
              <a className="action" href="#explore">
                {t("جرّب المنصة", "Try the platform")}
              </a>
              <button className="login" onClick={focusSearch}>
                {t("تصفّح المشاريع", "Browse projects")}
              </button>
            </div>
          </div>
        </section>
        {gallery}
        <div className="featureBand">
          <section id="platform" className="wrap block">
            <div className="eyebrow">{t("خدمات المنصة", "Services")}</div>{" "}
            <h2>
              {t(
                "من أول سطر إلى مشروع كامل",
                "From a single line to a full project",
              )}
            </h2>
            <div className="features">
              {features.map(({ Icon, title, body }, i) => (
                <div key={title} className="service">
                  <div className={"diagram diagram" + i} aria-hidden="true">
                    <div className="mini">
                      <Icon />
                      <strong dir="ltr">
                        {["index.tsx", "</>", "Store", "AI"][i]}
                      </strong>
                    </div>
                  </div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
        <section id="plans" className="wrap block plans">
          <div>
            <h2>{t("الاشتراكات", "Plans")}</h2>
            <p>
              {t(
                "ابدأ باستكشاف الأمثلة مجانًا، من غير حساب.",
                "Start exploring for free, no account needed.",
              )}
            </p>
          </div>
          <div className="plan">
            <h3>{t("مجاني", "Free")}</h3>
            <p>
              <Check />
              {t("تجربة المشاريع التفاعلية", "Interactive project previews")}
            </p>
            <p>
              <Check />
              {t("عرض الكود ونسخه", "View and copy source code")}
            </p>
            <a href="#explore">{t("جرّب الأمثلة", "Try the examples")}</a>
          </div>
          <div className="plan paid">
            <h3>
              {t("اشتراك مدفوع", "Paid plan")}
              <small>{t("قريبًا", "Coming soon")}</small>
            </h3>
            <p>
              {t(
                "للوصول إلى أدوات إضافية للمطوّرين. سنعلن المزايا والأسعار عند الإطلاق.",
                "For access to additional developer tools. Features and pricing will be announced at launch.",
              )}
            </p>
          </div>
        </section>
        <section id="questions" className="wrap block faq">
          <h2>{t("الأسئلة الشائعة", "Common questions")}</h2>
          <div>
            {questions.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <Brand />
          <span dir="ltr">© 2026 Bmg, Inc.</span>
        </div>
      </footer>
      {search}
      {popup}
    </div>
  );
}
