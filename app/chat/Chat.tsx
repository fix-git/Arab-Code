"use client";
import { withStatus } from "../../lib/error-status";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUp,
  ArrowDown,
  Square,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Trash2,
  PanelRightOpen,
  MessageSquare,
  BotMessageSquare,
  CodeXml,
  Bug,
  Layers,
  Paperclip,
  RotateCcw,
  Brain,
  Search,
  PanelLeftOpen,
  SquarePen,
} from "lucide-react";
import { Mark, PreferenceButtons, usePreferences } from "../Preferences";
import SpotlightCard from "../hub/SpotlightCard";
import {
  models,
  type Reference,
  type Model,
  type Line,
  type StreamEvent,
} from "../../lib/models";
import { Answer, CopyText } from "./Answer";
import { useDecision } from "../Decision";
import { Activity } from "./Activity";
import "./chat.css";
type Reply = {
  id: string;
  question: string;
  answer: string;
  model: string;
  mode: string;
  phase:
    "waiting" | "thinking" | "answer" | "done" | "error" | "stopped" | "length";
  duration?: number;
  summary?: string;
  reasoning?: string;
  searching?: boolean;
  sources?: Reference[];
  error?: number;
};
type Thread = { id: string; turns: Reply[] };
const MAX = 12000;
function Brand({ model }: { model: Model }) {
  return (
    <span className="talk-logo">
      <img src={model.logo} width={22} height={22} alt="" />
    </span>
  );
}
function modelKey(id: string) {
  const key = id.split("/").pop() || "";
  return models.find((m) => key.startsWith(m.id))?.id || "qwen";
}
function HistoryButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="talk-icon"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function pack(thread: Thread | undefined, text: string) {
  const rows: Line[] = [{ role: "user", content: text }];
  const encoder = new TextEncoder();
  for (const turn of [...(thread?.turns || [])].reverse()) {
    if (turn.phase !== "done" || !turn.answer || turn.answer.length > 48000)
      continue;
    const pair: Line[] = [
      { role: "user", content: turn.question },
      { role: "assistant", content: turn.answer },
    ];
    if (
      rows.length >= 21 ||
      encoder.encode(JSON.stringify([...pair, ...rows])).length > 110000
    )
      break;
    rows.unshift(...pair);
  }
  return rows;
}
export default function Chat({ storageKey, article }: { storageKey: string; article?: { slug:string; draft:string; model:string } }) {
  const { ask, modal } = useDecision();
  const prefs = usePreferences(),
    { en, t, lang } = prefs;
  const [model, choose] = useState(models[2]),
    [modes, setModes] = useState<Record<string, string>>({});
  const mode = modes[model.id] || model.initial;
  const [menu, pop] = useState(""),
    [drawer, toggle] = useState(false),
    [fold, collapse] = useState(false);
  const [threads, save] = useState<Thread[]>([]),
    [active, activate] = useState(""),
    [loaded, ready] = useState(false);
  const current = threads.find((t) => t.id === active);
  const [draft, write] = useState(article?.draft ?? ""),
    [busy, working] = useState(false),
    [notice, note] = useState(""),
    [down, jump] = useState(false);
  const [clock, tick] = useState(0);
  const articlePending = useRef(Boolean(article));
  const savedSelection = useRef({active:"",model:models[2].id,modes:{} as Record<string,string>});
  const box = useRef<HTMLTextAreaElement>(null),
    file = useRef<HTMLInputElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    pin = useRef(true);
  const controller = useRef<AbortController | null>(null),
    start = useRef(0),
    frame = useRef(0);
  const errorText = (status?: number) =>
    status === 504
      ? t(
          "انتهت مهلة الوكيل. جرّب مرة تانية أو غيّر الوكيل.",
          "The agent timed out. Retry or select another agent.",
        )
      : status === 429
        ? t(
            "وصلنا لحدّ الطلبات. حاول بعد شوية.",
            "Request limit reached. Try again later.",
          )
        : status === 401
          ? t(
              "انتهت الجلسة. سجّل الدخول مجددًا.",
              "Your session expired. Sign in again.",
            )
          : status === 400
            ? t(
                "الرسالة طويلة. اختصرها وحاول تاني.",
                "Shorten your message and retry.",
              )
            : status === 503
              ? t(
                  "المساعد غير متاح حاليًا.",
                  "The assistant is unavailable right now.",
                )
              : t(
                  "تعذّر إكمال الرد. جرّب مرة تانية أو غيّر النموذج.",
                  "Could not finish the reply. Try again or switch models.",
                );
  const labels: Record<string, string> = {
    off: t("من غير تفكير", "Thinking off"),
    on: t("تفكير", "Thinking on"),
    low: t("تفكير خفيف", "Low effort"),
    medium: t("تفكير متوسط", "Medium effort"),
    xhigh: t("تفكير مكثّف", "Extra high effort"),
    high: t("تفكير عميق", "High effort"),
    max: t("أقصى تفكير", "Max effort"),
  };
  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (stored && Array.isArray(stored.threads)) {
        save(
          stored.threads.map((thread: Thread) => ({
            ...thread,
            turns: thread.turns.map((turn) => ({
              ...turn,
              model: modelKey(turn.model),
              phase: ["waiting", "thinking", "answer"].includes(turn.phase)
                ? "stopped"
                : turn.phase,
            })),
          })),
        );
        const restoredModel=models.find(m=>m.id===modelKey(stored.model||""))??models[2];
        const restoredModes=Object.fromEntries(
          Object.entries(stored.modes||{}).map(([k,v])=>[modelKey(k),String(v)]),
        );
        savedSelection.current={
          active:typeof stored.active==="string"?stored.active:"",
          model:restoredModel.id,modes:restoredModes,
        };
        activate(savedSelection.current.active);
        choose(restoredModel);
        setModes(restoredModes);
      }
    } catch {}
    if (article && articlePending.current) {
      // Start a fresh draft, not a continuation of an existing thread. Nothing is sent here.
      activate("");
      choose(models.find(m=>m.id===article.model)??models[2]);
    }
    ready(true);
    return () => {
      controller.current?.abort();
      cancelAnimationFrame(frame.current);
    };
  }, [storageKey, article]);
  useEffect(() => {
    if (!loaded || busy) return;
    try {
      // An unopened article conversation is a draft, not the last-used chat.
      // Keep any explicit deletions, but preserve the normal selection until Send.
      const saved=savedSelection.current;
      const selection=articlePending.current ? {
        ...saved,active:threads.some(thread=>thread.id===saved.active)?saved.active:"",
      } : {active,model:model.id,modes};
      sessionStorage.setItem(storageKey,JSON.stringify({threads,...selection}));
      if(article&&!articlePending.current){
        const url=new URL(window.location.href);
        if(url.searchParams.get("article")===article.slug){
          url.searchParams.delete("article");
          url.searchParams.delete("agent");
          // Normalize only after saving: reload now restores the conversation,
          // without remounting the composer or repeating the request.
          window.history.replaceState(null,"",url);
        }
      }
    } catch {
      note(
        t(
          "لا توجد مساحة كافية لحفظ الدردشة في التبويب.",
          "Not enough space to save this tab’s chat history.",
        ),
      );
    }
  }, [loaded, busy, threads, active, model, modes, storageKey, article]);
  useEffect(() => {
    const dismiss = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".talk-picker")) pop("");
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        pop("");
        toggle(false);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => tick(Date.now() - start.current), 500);
    return () => clearInterval(timer);
  }, [busy]);
  useEffect(() => {
    const el = box.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight + 3, 210) + "px";
    }
  }, [draft]);
  function bottom() {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
    pin.current = true;
    jump(false);
  }
  useEffect(() => {
    if (pin.current) bottom();
  }, [active, current?.turns]);
  function switchTo(id: string) {
    if (busy) return;
    if(articlePending.current){
      articlePending.current=false;
      const saved=savedSelection.current;
      choose(models.find(m=>m.id===saved.model)??models[2]);
      setModes(saved.modes);
    }
    activate(id);
    write("");
    note("");
    pop("");
    toggle(false);
    pin.current = true;
    if (!id) box.current?.focus();
  }
  async function remove(id: string) {
    if (
      busy ||
      !(await ask({
        kind: "remove",
        title: t("حذف المحادثة؟", "Delete chat?"),
        description: t(
          "هتتحذف كل رسائل المحادثة من التبويب ده. المسودات المحفوظة هتفضل موجودة.",
          "This removes the chat from this tab. Saved drafts will stay in your workspace.",
        ),
        preview: threads.find((c) => c.id === id)?.turns[0]?.question,
        action: t("حذف", "Delete"),
      }))
    )
      return;
    save((list) => list.filter((c) => c.id !== id));
    if (active === id) switchTo("");
  }
  async function send(question = draft, repeat = false) {
    const text = question.trim();
    if (!text || text.length > MAX || controller.current || !loaded) return;
    articlePending.current=false;
    const session = active || crypto.randomUUID();
    const previous = repeat ? current?.turns.slice(0, -1) : current?.turns;
    const messages = pack({ id: session, turns: previous || [] }, text);
    const reply: Reply = {
      question: text,
      id: crypto.randomUUID(),
      model: model.id,
      mode,
      answer: "",
      phase: "waiting",
    };
    const thread = { id: session, turns: [...(previous || []), reply] };
    const control = new AbortController();
    controller.current = control;
    start.current = Date.now();
    pin.current = true;
    tick(0);
    working(true);
    pop("");
    note("");
    write("");
    activate(session);
    save((list) => [thread, ...list.filter((c) => c.id !== session)]);
    let turn = { ...reply };
    function paint() {
      const snap = { ...turn };
      save((list) =>
        list.map((c) =>
          c.id !== session
            ? c
            : { ...c, turns: [...c.turns.slice(0, -1), snap] },
        ),
      );
    }
    let final = false;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: control.signal,
        body: JSON.stringify({
          model: model.id,
          mode,
          messages,
          guardianNotice: 1,
        }),
      });
      if (!res.ok || !res.body) {
        turn.error = res.status;
        throw Error("response");
      }
      const reader = res.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const parts = buffer.split("\n");
        buffer = parts.pop()!;
        for (const row of parts) {
          const event: StreamEvent = JSON.parse(row);
          if (event.phase === "waiting") continue;
          if (event.phase === "search") turn.searching = true;
          if (event.phase === "sources") {
            turn.searching = false;
            turn.sources = event.sources;
          }
          if (event.phase === "summary") turn.summary = event.text;
          if (event.phase === "limited" || event.phase === "timeout") {
            turn.phase = "error";
            turn.error = event.phase === "limited" ? 429 : 504;
            final = true;
          }
          if (
            event.phase === "thinking" &&
            turn.phase !== "answer" &&
            mode !== "off"
          ) {
            if (event.text)
              turn.reasoning = (turn.reasoning || "") + event.text;
            if (turn.phase === "waiting") {
              start.current = Date.now();
              tick(0);
              turn.phase = "thinking";
            }
          }
          if (event.phase === "answer") {
            if (turn.phase === "thinking")
              turn.duration = Math.max(1, Date.now() - start.current);
            turn.phase = "answer";
            turn.answer += event.text || "";
          }
          if (
            event.phase === "error" ||
            event.phase === "length" ||
            event.phase === "done"
          ) {
            turn.phase = event.phase;
            final = true;
          }
        }
        if (!frame.current)
          frame.current = requestAnimationFrame(() => {
            frame.current = 0;
            paint();
          });
      }
      if (!final) turn.phase = "error";
    } catch {
      turn.phase = control.signal.aborted ? "stopped" : "error";
    } finally {
      if (turn.reasoning && !turn.duration)
        turn.duration = Math.max(1, Date.now() - start.current);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      paint();
      working(false);
      controller.current = null;
      if (matchMedia("(pointer:fine)").matches) box.current?.focus();
    }
  }
  const suggestions = [
    [
      Search,
      t("ابحث في المنصة", "Search Arab code"),
      t(
        "ابحث في أعمال Arab code المنشورة عن مشاريع ويب وورّيني الأنسب للمبتدئين.",
        "Search the public Arab code catalog for web projects suitable for beginners.",
      ),
    ],
    [
      CodeXml,
      t("اكتب كود", "Write code"),
      t(
        "اكتب دالة TypeScript لتحويل تاريخ إلى وقت نسبي بالعربية مع أمثلة للاختبار.",
        "Write a TypeScript function for Arabic relative dates and include example tests.",
      ),
    ],
    [
      Bug,
      t("راجع مشكلة", "Debug"),
      t(
        "ساعدني أفهم الخطأ ده وأصلحه خطوة بخطوة. الكود ورسالة الخطأ هنا\n",
        "Help me find the cause of this problem and fix it step by step. Here is my code and error message.\n",
      ),
    ],
    [
      Layers,
      t("خطّط لمشروع", "Plan a project"),
      t(
        "اقترح هيكل مشروع Next.js لمعرض أعمال مطوّر يدعم العربي والإنجليزي.",
        "Plan a bilingual Next.js portfolio with Arabic and English pages.",
      ),
    ],
  ] as const;
  const Sidebar = en ? PanelLeftOpen : PanelRightOpen;
  const history = (
    <>
      <div className="talk-side-head">
        <Link href={"/" + lang + "/home"} dir="ltr">
          <Mark />
          Arab code
        </Link>
        <HistoryButton
          label={t("طي القائمة", "Collapse sidebar")}
          onClick={() => {
            if (drawer) toggle(false);
            else collapse(true);
          }}
        >
          <Sidebar />
        </HistoryButton>
      </div>
      <button className="talk-new" disabled={busy} onClick={() => switchTo("")}>
        <SquarePen />
        {t("محادثة جديدة", "New chat")}
      </button>
      <small>{t("محادثات التبويب", "Chats in this tab")}</small>
      <div className="talk-list">
        {!threads.length && (
          <p>
            {t("محادثاتك هتظهر هنا.", "Your conversations will appear here.")}
          </p>
        )}
        {threads.map((c) => (
          <div key={c.id} className={c.id === active ? "chosen" : ""}>
            <button disabled={busy} onClick={() => switchTo(c.id)}>
              <MessageSquare />
              <span dir="auto">{c.turns[0]?.question}</span>
            </button>
            <button
              className="talk-icon"
              aria-label={t("حذف المحادثة", "Delete chat")}
              disabled={busy}
              onClick={() => remove(c.id)}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      <div className="talk-side-bottom">
        <Link href={"/" + lang + "/home"}>
          {en ? <ChevronLeft /> : <ChevronRight />}
          {t("الرئيسية", "Home")}
        </Link>
        <PreferenceButtons preferences={prefs} />
      </div>
    </>
  );
  const has = !!current?.turns.length;
  return (
    <div
      className={
        "talk " +
        (fold ? "fold " : "") +
        (drawer ? "drawer " : "") +
        (has ? "has-chat" : "welcome")
      }
    >
      {modal}
      {drawer && (
        <button
          className="talk-shade"
          onClick={() => toggle(false)}
          aria-label={t("إغلاق", "Close")}
        />
      )}
      <aside>{history}</aside>
      <div className="talk-body">
        <div className="talk-head">
          <button
            className="talk-icon talk-nav"
            aria-label={t("المحادثات", "Chat history")}
            onClick={() => {
              if (matchMedia("(max-width: 840px)").matches) toggle(true);
              else collapse(false);
            }}
          >
            <Sidebar />
          </button>
          <div className="talk-picker">
            <button
              disabled={busy}
              aria-expanded={menu === "models"}
              onClick={() => pop(menu === "models" ? "" : "models")}
            >
              <Brand model={model} />
              <b dir="ltr">{model.name}</b>
              <ChevronDown />
            </button>
            {menu === "models" && (
              <div className="talk-pop">
                <small>{t("وكلاء Arab code", "Arab code agents")}</small>
                {models.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      choose(m);
                      pop("");
                    }}
                  >
                    <Brand model={m} />
                    <span>
                      <b dir="ltr">{m.name}</b>
                      <small dir="ltr">{m.maker}</small>
                    </span>
                    {model === m && <Check />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            className="talk-icon"
            title={t("محادثة جديدة", "New chat")}
            aria-label={t("محادثة جديدة", "New chat")}
            disabled={busy}
            onClick={() => switchTo("")}
          >
            <SquarePen />
          </button>
        </div>
        <div
          className="talk-scroll"
          ref={scroll}
          onScroll={(e) => {
            const el = e.currentTarget;
            pin.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
            jump(!pin.current);
          }}
        >
          {has ? (
            <section className="talk-log">
              {current.turns.map((turn, i) => {
                const m = models.find((x) => x.id === turn.model) || models[0];
                return (
                  <article key={turn.id}>
                    <div className="talk-question">
                      <div dir="auto">{turn.question}</div>
                      <CopyText text={turn.question} en={en} />
                    </div>
                    <div className="talk-reply">
                      <div className="talk-author">
                        <Brand model={m} />
                        <b dir="ltr">{m.name}</b>
                        <small>{t("وكيل Arab code", "Arab code agent")}</small>
                      </div>
                      <Activity
                        {...turn}
                        latest={i === current.turns.length - 1}
                        clock={i === current.turns.length - 1 ? clock : 0}
                      />
                      {!!turn.answer && (
                        <Answer
                          en={en}
                          value={turn.answer}
                          complete={turn.phase === "done"}
                        />
                      )}
                      {turn.phase === "error" && (
                        <p className="talk-error" role="alert">
                          {withStatus(turn.error,errorText(turn.error))}
                        </p>
                      )}
                      {turn.phase === "length" && (
                        <p>
                          {t(
                            "وصل الرد للحد الأقصى. اطلب إجابة أقصر.",
                            "The response reached its limit. Try a shorter request.",
                          )}
                        </p>
                      )}
                      {turn.phase === "stopped" && (
                        <small>{t("تم إيقاف الرد", "Response stopped")}</small>
                      )}
                      <div className="talk-actions">
                        {turn.answer && <CopyText text={turn.answer} en={en} />}
                        {i === current.turns.length - 1 && !busy && (
                          <button
                            disabled={!!draft.trim()}
                            onClick={() => send(turn.question, true)}
                          >
                            <RotateCcw />
                            {t("إعادة المحاولة", "Retry")}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          ) : (
            <div className="talk-intro">
              <div className="talk-emblem">
                <BotMessageSquare />
              </div>
              <h1>
                {t("إيه اللي هنبنيه النهارده؟", "What shall we build today?")}
              </h1>
            </div>
          )}
        </div>
        <div className="talk-entry">
          {down && has && (
            <button
              className="talk-icon talk-bottom"
              onClick={bottom}
              aria-label={t("آخر رد", "Jump to latest")}
            >
              <ArrowDown />
            </button>
          )}
          <form
            className="talk-form"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <textarea
              ref={box}
              rows={2}
              maxLength={MAX}
              value={draft}
              dir={draft ? "auto" : en ? "ltr" : "rtl"}
              aria-label={t("رسالتك", "Your message")}
              placeholder={t(
                "اسأل عن كود أو اشرح فكرتك…",
                "Ask about code or describe your idea…",
              )}
              onChange={(e) => {
                write(e.target.value);
                note("");
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  !matchMedia("(pointer:coarse)").matches
                ) {
                  e.preventDefault();
                  if (!busy) send();
                }
              }}
            />
            <div className="talk-controls">
              <input
                hidden
                type="file"
                ref={file}
                accept=".txt,.tsx,.ts,.js,.py,.json,.css,.html,.md,.sql,.jsx,.cpp,.java,.go,.rs"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (
                    f.size > 48000 ||
                    !/[.](txt|tsx?|jsx?|py|json|css|html|md|sql|cpp|java|go|rs)$/i.test(
                      f.name,
                    )
                  ) {
                    note(
                      t(
                        "اختار ملف كود نصي صغير.",
                        "Choose a small source file.",
                      ),
                    );
                    return;
                  }
                  const body = await f.text(),
                    next =
                      draft +
                      "\n" +
                      f.name +
                      "\n\x60\x60\x60\n" +
                      body +
                      "\n\x60\x60\x60\n";
                  if (next.length > MAX || body.includes("\0")) {
                    note(
                      t(
                        "الملف غير نصي أو يتخطى حد الرسالة.",
                        "Not a text file or too large.",
                      ),
                    );
                    return;
                  }
                  write(next.trimStart());
                  box.current?.focus();
                }}
              />
              <HistoryButton
                label={t("إدراج ملف نصي", "Insert text file")}
                onClick={() => file.current?.click()}
              >
                <Paperclip />
              </HistoryButton>
              <div className="talk-picker">
                <button
                  disabled={busy}
                  className="talk-mode"
                  aria-expanded={menu === "mode"}
                  onClick={(e) => {
                    e.preventDefault();
                    pop(menu === "mode" ? "" : "mode");
                  }}
                  type="button"
                >
                  <Brain />
                  {labels[mode]}
                  <ChevronDown />
                </button>
                {menu === "mode" && (
                  <div className="talk-pop">
                    <small>{t("التفكير", "Reasoning")}</small>
                    {model.modes.map((v) => (
                      <button
                        type="button"
                        key={v}
                        onClick={() => {
                          setModes((old) => ({ ...old, [model.id]: v }));
                          pop("");
                        }}
                      >
                        {labels[v]}
                        {mode === v && <Check />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {draft.length > 9000 && (
                <small dir="ltr">
                  {draft.length}/{MAX}
                </small>
              )}
              {busy ? (
                <button
                  key="stop"
                  type="button"
                  className="talk-send"
                  aria-label={t("إيقاف", "Stop")}
                  onClick={() => controller.current?.abort()}
                >
                  <Square fill="currentColor" />
                </button>
              ) : (
                <button
                  key="send"
                  className="talk-send"
                  disabled={!draft.trim() || !loaded}
                  type="submit"
                  aria-label={t("إرسال", "Send")}
                >
                  <ArrowUp />
                </button>
              )}
            </div>
          </form>
          {notice && (
            <p role="alert" className="talk-error">
              {notice}
            </p>
          )}
          {!has && (
            <div className="talk-ideas">
              {suggestions.map(([Icon, title, value]) => (
                <SpotlightCard
                  key={title}
                  spotlightColor="#cc785c"
                  intensity={0.24}
                  proximity={0}
                  borderGlow={0}
                  grain={0}
                >
                  <button
                    onClick={() => {
                      write(value);
                      box.current?.focus();
                    }}
                  >
                    <Icon />
                    {title}
                  </button>
                </SpotlightCard>
              ))}
            </div>
          )}
          <p className="talk-hint">
            {t(
              "عند الإرسال، ممكن Groq تفحص نص الرسالة الحالية فقط، بما فيه أي نص ملف أضفته إليها، من غير الرسائل السابقة. لو اتعمل بلاغ، الإدارة تشوف بياناته المحدودة مش المحادثة. ما تشاركش أسرار.",
              "On send, Groq may screen only this message, including any file text you inserted, not earlier messages. If it’s flagged, staff see limited report details, not the conversation. Keep secrets out of chat.",
            )}{" "}
            <Link href={"/" + lang + "/privacy"}>
              {t("الخصوصية", "Privacy")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
