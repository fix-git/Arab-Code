export const collaborationRoles = {
  glm: ["اختيار حالة الاختبار", "Test case"],
  laguna: ["مراجعة الكود", "Code review"],
  qwen: ["تبسيط الشرح", "Explanation"],
  minimax: ["مراجعة الواجهة", "Interface review"],
} as const;
export const collaborationPrefix = "agents-team-";
export const collaborationIntro = "مشروع مشترك بين أربعة وكلاء: تجربة بتوضح إمتى التاريخ في القاهرة يختلف عن تاريخ UTC، حتى لو اللحظة هي نفسها.";

export const collaborationFiles = [
  {
    name: "index.html",
    code: `<!doctype html>
<html lang="ar" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="style.css">
<title>لحظة واحدة، تاريخان</title>
<main>
  <p class="eyebrow">تجربة JavaScript · عرب كود</p>
  <h1>لحظة واحدة، تاريخان</h1>
  <p>شوف نفس اللحظة بتوقيت القاهرة وبتوقيت UTC.</p>
  <div class="dates" aria-live="polite">
    <article><h2>القاهرة</h2><p id="cairo">١٩ ديسمبر ٢٠٢٦</p></article>
    <article><h2 dir="ltr">UTC</h2><p id="utc">١٨ ديسمبر ٢٠٢٦</p></article>
  </div>
  <div class="actions" aria-label="أمثلة للمقارنة">
    <button type="button" data-time="2026-12-18T12:00:00Z" aria-pressed="false">١٢:٠٠ UTC</button>
    <button type="button" data-time="2026-12-18T22:30:00Z" aria-pressed="true">٢٢:٣٠ UTC</button>
  </div>
  <small>اضغط «تشغيل» داخل المعاينة لتبدّل بين المثالين.</small>
</main>
<script src="main.js"></script>
</html>`,
  },
  {
    name: "style.css",
    code: `* { box-sizing: border-box }
body { margin: 0; background: #181411; color: #fff5ec; font: 16px/1.6 system-ui, sans-serif }
main { padding: clamp(1.3rem, 5vw, 3.2rem); max-width: 56rem; margin-inline: auto }
h1, h2, p { margin: 0 }
h1 { font-size: clamp(1.85rem, 6vw, 3.45rem); line-height: 1.22; margin-block: .4rem .6rem }
h2 { font-size: .9rem; color: #efb69c; margin-bottom: .25rem }
.eyebrow, small { color: #eab49a }
.dates { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr)); gap: .7rem; margin: 1rem 0 }
article { background: #2e221c; border: 1px solid #523b30; border-radius: .8rem; padding: .75rem 1rem }
article p { font-size: 1.2rem; font-weight: 700 }
.actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .6rem }
button { font: inherit; padding: .35rem .8rem; color: #fff5ec; background: #30231c; border: 1px solid #b98168; border-radius: .5rem }
button[aria-pressed=true] { background: #efb69c; color: #23140e }
button:focus-visible { outline: 2px solid #ffdfcc; outline-offset: 3px }`,
  },
  {
    name: "main.js",
    code: `const formatter = (timeZone) =>
  new Intl.DateTimeFormat("ar-EG", { dateStyle: "long", timeZone });
const cairo = formatter("Africa/Cairo");
const utc = formatter("UTC");

const buttons = [...document.querySelectorAll("button[data-time]")];
for (const button of buttons) {
  button.addEventListener("click", () => {
    const instant = new Date(button.dataset.time);
    document.getElementById("cairo").textContent = cairo.format(instant);
    document.getElementById("utc").textContent = utc.format(instant);
    for (const item of buttons) {
      item.setAttribute("aria-pressed", String(item === button));
    }
  });
}`,
  },
];
