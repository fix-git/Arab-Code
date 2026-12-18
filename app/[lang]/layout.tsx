import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/vazirmatn";
import { logoUrl } from "../../lib/logo";
import "../home.css";
import FocusMode from "../FocusMode";

// Use the browser's theme before first paint. A valid cookie is
// authoritative; users from older releases may have only a stored mode.
const restoreTheme = `(() => {
  let mode = document.documentElement.dataset.themePreference;
  if (!mode) {
    try { mode = localStorage.getItem("bmg-theme") || ""; } catch {}
  }
  const dark = mode === "dark" || (mode !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
})();`;

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const en = (await params).lang === "en";
  const dark = (await cookies()).get("bmg-theme")?.value === "dark";
  return {
    title: en
      ? "Arab code | Arab developer community"
      : "Arab code | مجتمع المطورين العرب",
    description: en
      ? "Explore code and share your projects with Arab developers."
      : "انشر مشاريعك، شارك أكوادك، وتعلّم من تجارب مطورين عرب في Arab code.",
    icons: {
      icon: { url: logoUrl(dark ? "dark" : "light"), type: "image/svg+xml" },
    },
  };
}
export default async function Layout({
  children,
  params,
}: Props & { children: React.ReactNode }) {
  const { lang } = await params;
  if (lang !== "ar" && lang !== "en") notFound();
  const theme = (await cookies()).get("bmg-theme")?.value;
  const nonce = (await headers()).get("x-theme-nonce") ?? undefined;
  return (
    <html
      lang={lang}
      dir={lang === "en" ? "ltr" : "rtl"}
      className={theme === "dark" ? "dark" : undefined}
      data-theme-preference={theme === "dark" || theme === "light" || theme === "system" ? theme : undefined}
      suppressHydrationWarning
    >
      <head>
        {theme !== "dark" && theme !== "light" && (
          <script
            nonce={nonce}
            dangerouslySetInnerHTML={{ __html: restoreTheme }}
          />
        )}
      </head>
      <body>
        <FocusMode />
        {children}
      </body>
    </html>
  );
}
