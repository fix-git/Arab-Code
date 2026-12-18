import type { FileItem } from "../../lib/hub";
import { runnerOrigin, siteOrigin } from "../../lib/site";

// Self-contained browser entry point. User markup is never inserted into this
// document. Only the inner, separately sandboxed frame sees executable source.
function boot(app: string) {
  if (parent === window) return;
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = ({
    data,
  }: MessageEvent<{ entry: string; files: FileItem[] }>) => {
    port1.onmessage = null;
    try {
      const { files, entry } = data;
      const source = files.find((f) => f.name === entry)!;
      const doc = new DOMParser().parseFromString(source.code, "text/html");
      doc
        .querySelectorAll("base,meta[http-equiv],link,iframe,object,embed")
        .forEach((el) => el.remove());
      const base = new URL(entry, "https://local.invalid/");
      const scripts = files.filter((f) => /\.m?js$/i.test(f.name));
      const paths = new Map(
        scripts.map((f) => [
          new URL(f.name, "https://local.invalid/").pathname,
          f,
        ]),
      );
      const local = (f: FileItem) =>
        "data:text/javascript;charset=utf-8," + encodeURIComponent(f.code);
      let linked = false;
      for (const tag of doc.querySelectorAll<HTMLScriptElement>(
        "script[src]",
      )) {
        const src = tag.getAttribute("src")!.trim();
        const path = /^(?:[\w+.-]+:|[/\\]{2})/.test(src)
          ? ""
          : new URL(src, base).pathname;
        const file = path && paths.get(path);
        if (!file) {
          tag.remove();
          continue;
        }
        // Avoid amplifying a large source file through repeated tags.
        paths.delete(path);
        linked = true;
        tag.src = local(file);
      }
      // A linked script keeps its original position, async/defer and type.
      // With no local script tags, run editor tabs in order after the markup.
      if (!linked) {
        for (const file of scripts) {
          if (!file.code.trim()) continue;
          const tag = doc.createElement("script");
          if (/\.mjs$/i.test(file.name)) tag.type = "module";
          tag.src = local(file);
          doc.body.append(tag);
        }
      }
      const css = files
        .filter((f) => /\.css$/i.test(f.name))
        .map((f) => f.code)
        .join("\n");
      const style = doc.createElement("style");
      style.textContent =
        "body{overflow-wrap:anywhere}*{-webkit-tap-highlight-color:transparent}\n" +
        css.replace(/<\/style/gi, "<\\/style");
      doc.head.prepend(style);
      // Enforce the same limits inside the srcdoc document itself instead of
      // relying on every browser inheriting the runner document's CSP.
      const policy = doc.createElement("meta");
      policy.setAttribute("http-equiv", "Content-Security-Policy");
      policy.setAttribute(
        "content",
        "default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; frame-src 'none'; base-uri 'none'; object-src 'none'; worker-src 'none'",
      );
      doc.head.prepend(policy);
      const frame = document.createElement("iframe");
      frame.title = "Project";
      frame.sandbox.add("allow-scripts");
      frame.referrerPolicy = "no-referrer";
      frame.addEventListener("load", () => port1.postMessage("loaded"), {
        once: true,
      });
      frame.srcdoc = "<!doctype html>" + doc.documentElement.outerHTML;
      document.body.append(frame);
    } catch {
      port1.postMessage("error");
    }
  };
  parent.postMessage("arab-preview-v1", app, [port2]);
}

export function GET(request: Request) {
  const host = request.headers.get("host");
  const local = !process.env.VERCEL && /^127\.0\.0\.1:\d+$/.test(host || "");
  if (!local && host !== new URL(runnerOrigin).host)
    return new Response(null, { status: 404 });
  const app = local ? "http://localhost:" + host!.split(":")[1] : siteOrigin;
  const policy = [
    "sandbox allow-scripts",
    "frame-ancestors " + app,
    "default-src 'none'",
    "script-src 'unsafe-inline' data:",
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
    "media-src data: blob:",
    "font-src data:",
    "base-uri 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "object-src 'none'",
    "form-action 'none'",
  ].join("; ");
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <style>body{margin:0}iframe{display:block;width:100%;height:100vh;border:0}</style>
    <body><script>(${boot.toString()})(${JSON.stringify(app)})</script></body>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": policy,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "X-DNS-Prefetch-Control": "off",
        "Permissions-Policy":
          "camera=(), microphone=(), geolocation=(), display-capture=(), payment=(), usb=(), clipboard-read=(), clipboard-write=(), fullscreen=(), autoplay=()",
      },
    },
  );
}
