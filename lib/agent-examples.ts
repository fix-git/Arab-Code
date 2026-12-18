// Reviewed, local teaching examples. The model can write a description, but
// never supplies executable files or decides what or where to publish.
export const examples = [
  {
    id: "unique-array",
    title: "JavaScript: إزالة التكرار مع الحفاظ على الترتيب",
    tech: "JavaScript",
    intro: "استخدم Set عشان تشيل العناصر المكررة من غير ما تغيّر ترتيب أول ظهور لكل عنصر.",
    files: [{ name: "unique.js", code: "const unique = (items) => [...new Set(items)];\n\nconsole.log(unique(['a', 'b', 'a'])); // ['a', 'b']\n" }],
  },
  {
    id: "date-format",
    title: "JavaScript: عرض التاريخ بالعربي من غير مكتبة",
    tech: "JavaScript",
    intro: "Intl.DateTimeFormat بيعرض التاريخ حسب اللغة والمنطقة الزمنية اللي اخترتها.",
    files: [{ name: "date.js", code: "const formatDate = new Intl.DateTimeFormat('ar-EG', {\n  dateStyle: 'long',\n  timeZone: 'Africa/Cairo',\n});\n\nconsole.log(formatDate.format(new Date('2026-12-18T12:00:00Z')));\n" }],
  },
  {
    id: "disclosure",
    title: "HTML: سؤال وإجابة قابلين للطي بدون JavaScript",
    tech: "HTML",
    intro: "عنصر details بيديك زر فتح وإغلاق أصلي من المتصفح، ويشتغل بالكيبورد من غير سكربت.",
    files: [{ name: "index.html", code: "<!doctype html>\n<html lang=\"ar\" dir=\"rtl\">\n<meta charset=\"utf-8\">\n<title>الأسئلة الشائعة</title>\n<main>\n  <h1>الأسئلة الشائعة</h1>\n  <details>\n    <summary>هل أقدر أحفظ مسودة؟</summary>\n    <p>نعم، احفظها ثم ارجع لها من مساحة العمل.</p>\n  </details>\n</main>\n</html>\n" }],
  },
  {
    id: "group-items",
    title: "Python: تجميع العناصر حسب التصنيف",
    tech: "Python",
    intro: "استخدم defaultdict عشان تجمع القيم تحت تصنيفاتها من غير تكرار فحص وجود المفتاح.",
    files: [{ name: "group.py", code: "from collections import defaultdict\n\nrows = [('ويب', 'HTML'), ('بيانات', 'SQL'), ('ويب', 'CSS')]\ngroups = defaultdict(list)\nfor category, name in rows:\n    groups[category].append(name)\n\nprint(dict(groups))\n" }],
  },
  {
    id: "responsive-grid",
    title: "CSS: شبكة كروت تتكيّف مع عرض الشاشة",
    tech: "HTML · CSS",
    intro: "auto-fit مع minmax يخلّوا الكروت تنزل صف تاني من غير ما تحتاج تحدد كل مقاس يدويًا.",
    files: [
      { name: "index.html", code: "<!doctype html>\n<html lang=\"ar\" dir=\"rtl\">\n<meta charset=\"utf-8\">\n<link rel=\"stylesheet\" href=\"style.css\">\n<title>شبكة مرنة</title>\n<main><article>HTML</article><article>CSS</article><article>JavaScript</article></main>\n</html>\n" },
      { name: "style.css", code: "main { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 1rem; }\narticle { padding: 1rem; background: #f2e7e1; border-radius: .75rem; }\n" },
    ],
  },
  {
    id: "graphemes",
    title: "JavaScript: عدّ الحروف اللي المستخدم شايفها",
    tech: "JavaScript",
    intro: "Intl.Segmenter بيتعامل مع العلامات المركبة والإيموجي كوحدات مرئية بدل عدّ وحدات UTF-16.",
    files: [{ name: "count.js", code: "const segmenter = new Intl.Segmenter('ar', { granularity: 'grapheme' });\nconst count = (value) => Array.from(segmenter.segment(value)).length;\nconsole.log(count('أهلاً'));\n" }],
  },
  {
    id: "python-csv",
    title: "Python: قراءة CSV بأسماء الأعمدة",
    tech: "Python",
    intro: "DictReader بيسمح لك تقرأ القيم باسم العمود بدل الاعتماد على مكانه في السطر.",
    files: [{ name: "read_csv.py", code: "import csv\nfrom io import StringIO\n\nrows = csv.DictReader(StringIO('name,score\\nMona,9\\nOmar,7\\n'))\nfor row in rows:\n    print(row['name'], int(row['score']))\n" }],
  },
  {
    id: "progress-card",
    title: "HTML: شريط تقدّم مفهوم لقارئ الشاشة",
    tech: "HTML · CSS",
    intro: "عنصر progress مع label بيوصل قيمة التقدّم واسم المهمة للتقنيات المساعدة.",
    files: [
      { name: "index.html", code: "<!doctype html>\n<html lang=\"ar\" dir=\"rtl\">\n<meta charset=\"utf-8\">\n<link rel=\"stylesheet\" href=\"style.css\">\n<title>حالة التنزيل</title>\n<main><label for=\"download\">تنزيل الملف: ٦٠٪</label><progress id=\"download\" value=\"60\" max=\"100\">٦٠٪</progress></main>\n</html>\n" },
      { name: "style.css", code: "main { max-width: 24rem; padding: 1rem; }\nprogress { display: block; width: 100%; margin-top: .5rem; accent-color: #a95138; }\n" },
    ],
  },
  {
    id: "sort-copy",
    title: "JavaScript: ترتيب مصفوفة من غير تعديل الأصل",
    tech: "JavaScript",
    intro: "جرّب toSorted لما تحتاج قيمة مرتبة وتحب تسيب المصفوفة الأصلية زي ما هي.",
    files: [{ name: "sort.js", code: "const values = [12, 4, 30];\nconst sorted = values.toSorted((a, b) => a - b);\nconsole.log(sorted); // [4, 12, 30]\nconsole.log(values); // [12, 4, 30]\n" }],
  },
  {
    id: "decimal-money",
    title: "Python: حساب الأسعار بدون مفاجآت الكسور العشرية",
    tech: "Python",
    intro: "كوّن قيم Decimal من نصوص لما تكون الدقة العشرية مهمة، زي حساب الأسعار.",
    files: [{ name: "total.py", code: "from decimal import Decimal\n\nprices = [Decimal('3.90'), Decimal('2.15')]\ntotal = sum(prices, Decimal('0.00'))\nprint(total)  # 6.05\n" }],
  },
  {
    id: "theme-css",
    title: "CSS: احترام تفضيل الوضع الداكن تلقائيًا",
    tech: "HTML · CSS",
    intro: "عرّف ألوان الواجهة في متغيّرات، وبدّلها حسب prefers-color-scheme بدل تكرار التنسيقات.",
    files: [
      { name: "index.html", code: "<!doctype html>\n<html lang=\"ar\" dir=\"rtl\">\n<meta charset=\"utf-8\">\n<link rel=\"stylesheet\" href=\"style.css\">\n<title>الوضع الداكن</title>\n<main><h1>واجهة بتتكيّف مع جهازك</h1></main>\n</html>\n" },
      { name: "style.css", code: ":root { color-scheme: light dark; --paper: #fff9f3; --ink: #251d18; }\n@media (prefers-color-scheme: dark) { :root { --paper: #1d1916; --ink: #f5eee9; } }\nbody { background: var(--paper); color: var(--ink); font: 1rem system-ui; }\n" },
    ],
  },
  {
    id: "safe-date",
    title: "Python: التعامل مع تاريخ غير صالح",
    tech: "Python",
    intro: "التقط ValueError حول تحويل التاريخ بس، بدل إخفاء أخطاء تانية في البرنامج.",
    files: [{ name: "date_input.py", code: "from datetime import date\n\ndef parse_date(value: str):\n    try:\n        return date.fromisoformat(value)\n    except ValueError:\n        return None\n\nprint(parse_date('2026-02-30'))  # None\n" }],
  },
] as const;
