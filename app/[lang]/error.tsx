"use client";
import { useParams } from "next/navigation";

// Segment error boundary: a render/data failure in one area must not take
// down the whole shell. Bilingual, no layout/design changes beyond this
// fallback state.
export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const lang = useParams()?.lang === "en" ? "en" : "ar";
  const en = lang === "en";
  return (
    <main dir={en ? "ltr" : "rtl"} lang={lang} style={{ maxWidth: 480, margin: "80px auto", padding: 24, textAlign: "center" }}>
      <h1>{en ? "Something went wrong" : "حدث خطأ غير متوقع"}</h1>
      <p>{en ? "The page could not be loaded. Your data is safe — try again." : "تعذّر تحميل الصفحة. بياناتك بأمان — جرّب مرة أخرى."}</p>
      <p>
        <button type="button" onClick={() => reset()}>{en ? "Try again" : "حاول مرة أخرى"}</button>
        {" · "}
        <a href={"/" + lang}>{en ? "Home" : "الرئيسية"}</a>
      </p>
    </main>
  );
}
