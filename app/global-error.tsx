"use client";

// Last-resort boundary for failures in the root layout itself. Renders its
// own html/body (required by Next.js for global-error) with both languages.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 48 }}>
        <h1>حدث خطأ غير متوقع · Something went wrong</h1>
        <p>جرّب مرة أخرى من فضلك. · Please try again.</p>
        <button type="button" onClick={() => reset()}>حاول مرة أخرى · Try again</button>
      </body>
    </html>
  );
}
