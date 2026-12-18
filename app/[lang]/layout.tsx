import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/vazirmatn";
import { logoUrl } from "../../lib/logo";
import "../home.css";
import FocusMode from "../FocusMode";

// Existing visitors may only have a localStorage preference. Apply it before
// the browser can paint the body, even if the React bundle is still loading.
const restoreTheme = `try {
  if (localStorage.getItem("bmg-theme") === "dark") {
    document.documentElement.classList.add("dark");
  }
} catch {}`;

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
