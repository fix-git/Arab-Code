import { cookies } from "next/headers";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/vazirmatn";
import { StatusPage } from "./StatusPage";

// A URL without either language prefix can miss the localized layout entirely.
export default async function NotFound() {
  const prefs = await cookies();
  const en = prefs.get("arab-lang")?.value === "en";
  const lang = en ? "en" : "ar";
  const theme = prefs.get("bmg-theme")?.value;
  return (
    <html
      lang={lang}
      dir={en ? "ltr" : "rtl"}
      className={theme === "dark" ? "dark" : undefined}
      data-theme-preference={theme === "light" || theme === "dark" ? theme : undefined}
    >
      <body style={{ margin: 0 }}>
        <StatusPage lang={lang} status={404} />
      </body>
    </html>
  );
}
