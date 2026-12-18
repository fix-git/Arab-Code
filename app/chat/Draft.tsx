import { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { usePreferences } from "../Preferences";
const types: Record<string, string> = {
  html: "html",
  css: "css",
  typescript: "ts",
  javascript: "js",
  python: "py",
  java: "java",
  rust: "rs",
  go: "go",
  php: "php",
  c: "c",
  cpp: "cpp",
  json: "json",
  tsx: "tsx",
  jsx: "jsx",
  ts: "ts",
  js: "js",
  bash: "sh",
  sql: "sql",
};
export function Draft({ code, language }: { code: string; language: string }) {
  const { lang, t } = usePreferences(false);
  const router = useRouter();
  const [state, set] = useState<"idle" | "saving" | "error">("idle");
  const ext = types[language.toLowerCase()];
  if (typeof ext !== "string" || !code.trim()) return null;
  async function create() {
    if (state === "saving") return;
    set("saving");
    try {
      const name = ext === "html" ? "index.html" : "main." + ext;
      const response = await fetch("/api/hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "write",
          kind: ext === "html" ? "web" : "snippet",
          title: t("مسودة من المحادثة", "Chat draft") + " · " + name,
          tech: language,
          summary: "",
          files: [{ name, code }],
          live: false,
          revision: 0,
        }),
      });
      if (!response.ok) throw Error();
      const { id } = await response.json();
      if (!id) throw Error();
      router.push("/" + lang + "/studio/" + id);
    } catch {
      set("error");
    }
  }
  return (
    <button
      className="agent-draft"
      onClick={create}
      disabled={state === "saving"}
    >
      <FilePlus2 />
      {state === "saving"
        ? t("جارٍ الحفظ…", "Saving…")
        : state === "error"
          ? t("تعذّر الحفظ، حاول تاني", "Save failed, retry")
          : t("حفظ وفتح كمسودة خاصة", "Save and open private draft")}
    </button>
  );
}
