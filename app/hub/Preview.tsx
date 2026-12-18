import { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Square, ShieldCheck } from "lucide-react";
import type { FileItem } from "../../lib/hub";
import { runnerOrigin, runnerPath } from "../../lib/site";
import { useText } from "./Components";

type Session = { files: FileItem[]; entry: string };

// Mount a fresh browsing context per run. Never upgrade the sandbox on a
// static, user-authored document or send a draft to a wildcard target.
function Execution({
  session,
  ready,
  fail,
}: {
  session: Session;
  ready: () => void;
  fail: () => void;
}) {
  const { t } = useText();
  const frame = useRef<HTMLIFrameElement>(null);
  const callbacks = useRef({ ready, fail });
  callbacks.current = { ready, fail };
  useEffect(() => {
    const node = frame.current!;
    let port: MessagePort | undefined;
    const timeout = window.setTimeout(() => callbacks.current.fail(), 12000);
    function receive(event: MessageEvent) {
      if (
        event.source !== node.contentWindow ||
        event.origin !== "null" ||
        event.data !== "arab-preview-v1" ||
        event.ports.length !== 1
      )
        return;
      window.removeEventListener("message", receive);
      port = event.ports[0];
      port.onmessage = ({ data }) => {
        window.clearTimeout(timeout);
        port?.close();
        if (data === "loaded") callbacks.current.ready();
        else callbacks.current.fail();
      };
      port.postMessage(session);
    }
    window.addEventListener("message", receive);
    const origin =
      location.hostname === "localhost"
        ? "http://127.0.0.1:" + location.port
        : runnerOrigin;
    node.src = origin + runnerPath;
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", receive);
      port?.close();
    };
  }, [session]);
  return (
    <iframe
      ref={frame}
      className="ac-preview"
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      title={t("تشغيل المشروع في بيئة معزولة", "Isolated project runner")}
    />
  );
}

export function Preview({
  files,
  disabled,
}: {
  files: FileItem[];
  disabled?: boolean;
}) {
  const { t } = useText();
  const [session, setSession] = useState<Session | null>(null);
  const [version, bump] = useState(0);
  const [status, setStatus] = useState<
    "static" | "loading" | "running" | "error"
  >("static");
  const html =
    files.find((f) => /^index\.html?$/i.test(f.name)) ??
    files.find((f) => /\.html?$/i.test(f.name));
  const css = files
    .filter((f) => /\.css$/i.test(f.name))
    .map((f) => f.code)
    .join("\n");
  if (!html)
    return (
      <pre className="ac-code" dir="ltr">
        {files[0]?.code}
      </pre>
    );
  const project = files.filter(
    (f) => f === html || /\.(?:m?js|css)$/i.test(f.name),
  );
  const changed =
    session &&
    (html.name !== session.entry ||
      project.length !== session.files.length ||
      project.some(
        (f, i) =>
          f.name !== session.files[i].name || f.code !== session.files[i].code,
      ));
  function stop(error = false) {
    setSession(null);
    setStatus(error ? "error" : "static");
  }
  return (
    <div className="ac-sandbox">
      <div className="ac-between ac-controls">
        <small aria-live="polite">
          <ShieldCheck aria-hidden />
          {status === "loading"
            ? t("جارٍ التشغيل…", "Starting…")
            : changed
              ? t("تغييرات لم تُشغّل", "Changes pending")
              : session
                ? t("قيد التشغيل", "Running")
                : t("معاينة معزولة", "Isolated preview")}
        </small>
        <div className="ac-row">
          {session && (
            <button type="button" className="ac-soft" onClick={() => stop()}>
              <Square aria-hidden />
              {t("إيقاف", "Stop")}
            </button>
          )}
          <button
            type="button"
            className="ac-btn"
            disabled={disabled}
            onClick={() => {
              bump((n) => n + 1);
              setSession({ files: project, entry: html.name });
              setStatus("loading");
            }}
          >
            {session ? <RotateCcw aria-hidden /> : <Play aria-hidden />}
            {session ? t("إعادة التشغيل", "Restart") : t("تشغيل", "Run")}
          </button>
        </div>
      </div>
      {status === "error" && (
        <small role="alert">
          {t(
            "تعذّر بدء المعاينة. راجع الكود أو جرّب مرة تانية.",
            "Preview could not start. Check the code or try again.",
          )}
        </small>
      )}
      {session ? (
        <Execution
          key={version}
          session={session}
          ready={() => setStatus("running")}
          fail={() => stop(true)}
        />
      ) : (
        <iframe
          className="ac-preview"
          sandbox=""
          referrerPolicy="no-referrer"
          title={t("معاينة بدون تشغيل السكربتات", "Preview without scripts")}
          srcDoc={`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'"><style>body{overflow-wrap:anywhere}*{-webkit-tap-highlight-color:transparent}${css}</style>${html.code.replace(/<\s*meta\b[^>]*>/gi, "").replace(/<\s*a\b/gi, "<span")}`}
        />
      )}
      <small className="ac-run-note">
        {t(
          "المعاينة بتشغّل ملفات المشروع بس. ما تدخلش كلمات مرور أو مفاتيح خاصة.",
          "Only project files run here. Never enter passwords or private keys.",
        )}
      </small>
    </div>
  );
}
