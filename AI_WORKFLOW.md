# AI workflow note

## English

### Tools used

- An AI coding agent (Instinct) driving the terminal, the deployment APIs and a browser,
  with the repository, the Neon database and Vercel as the systems of record.
- No AI-generated "black box" library was vendored; every file in this repo was written in
  this session and is readable end to end.

### Where AI helped most

1. **Scaffolding the boring 70%**: table definitions, the access resolver, validation
   helpers, CSS, and the four HTML pages. Fast and low-risk because each piece is small
   and testable.
2. **Writing tests before trusting the code**: the sanitizer, importer and permission tests
   were written alongside the modules; they immediately caught two real defects (below).
3. **Deployment plumbing**: creating the Neon project, the Vercel project, environment
   variables and the production deploy, then reading build logs to diagnose a runtime
   failure.

### What AI produced that I changed or rejected

| Decision | Why |
| --- | --- |
| **Rejected:** Next.js + React + Tiptap (the first plan) | The install alone was slow and the build step added a class of failure (bundling, client/server boundaries) with no behaviour the assignment asks for. Replaced with Express + vanilla ES modules + `contentEditable`. |
| **Changed:** `sanitize-html` version | The latest release pulls an ESM-only `htmlparser2`, which crashed the function at `require()` on Node 22 (`BOOT_ERROR` in the logs). Pinned `sanitize-html@2.13.1` and committed the lockfile so the deploy is reproducible. |
| **Changed:** Vercel function runtime | Setting `runtime: nodejs22.x` in `vercel.json` is invalid in this config shape (`invalid_function_runtime`); pinned the Node version through `package.json` `engines` instead. |
| **Rejected:** `multipart/form-data` upload | Raw bytes plus an `X-Filename` header removes a dependency and an entire parser surface for a single-file upload. |
| **Rejected:** storing a `owner` row in `document_shares` | Two sources of truth for ownership is a bug generator; ownership stays on `documents.owner_id`. |
| **Changed:** sanitizer test expectation | The first version of `plainTextFromHtml` glued words together across tags and left entities encoded; the test caught it and the function now inserts spaces at block boundaries and decodes entities. |
| **Changed:** link attributes | `rel="noopener noreferrer"` was being added by the transform and then stripped by the allowlist; `rel`/`target` were added to the allowed attributes (test now asserts it). |

### How correctness was checked

1. **23 automated tests** (`npm test`), including 4 API integration tests against the real
   Postgres database: a document is invisible before sharing, becomes visible after, an
   editor can write, a demoted viewer gets 403, stored HTML is sanitized, versions and
   comments are created, and the import endpoint returns an editable document.
2. **Live smoke tests** against the deployed URL: `/health` returns the database time,
   sign-in returns a session, `/documents` returns the seeded document, and the editor
   autosaves (the save indicator moved to "Saved just now" after typing in the browser).
3. **Browser walkthrough** of every main screen (sign-in, dashboard with both sections,
   editor with formatted content, share dialog) with screenshots kept in `screenshots/`.
4. **Manual review of the diff** for the security-sensitive parts: the access resolver, the
   sanitizer configuration and the session cookie.

### What I would not delegate to an AI next time

Product decisions with a taste component (what the sharing UX should feel like, which
optional features are worth the time) and the final read of the security-critical code.
Both are cheap to do by hand and expensive to get subtly wrong.

---

## العربي

### الأدوات

- وكيل برمجة بالذكاء الاصطناعي (Instinct) بيشتغل على التيرمنال وAPIs النشر والمتصفح،
  والمصادر الرسمية كانت الريبو وداتابيز Neon وVercel.
- مفيش مكتبة "صندوق أسود" مولّدة بالكامل ومسلّمة زي ما هي: كل ملف في الريبو اتكتب في
  الجلسة دي ومقروء من أوله لآخره.

### الذكاء الاصطناعي ساعد فين أكتر

1. **بناء الهيكل الأساسي:** تعريف الجداول، دالة الصلاحيات، أدوات التحقق، الـCSS،
   والصفحات الأربعة. كل جزء صغير وقابل للاختبار.
2. **كتابة الاختبارات قبل الثقة في الكود:** اختبارات التنضيف والاستيراد والصلاحيات
   اتكتبت مع الموديولات، ولقطت عيبين حقيقيين (تحت).
3. **إعداد النشر:** إنشاء مشروع Neon ومشروع Vercel، متغيرات البيئة، النشر، وقراءة
   اللوجز لتشخيص فشل وقت التشغيل.

### حاجات اتغيّرت أو اترفضت

| القرار | السبب |
| --- | --- |
| **اترفض:** Next.js + React + Tiptap (الخطة الأولى) | التثبيت لوحده كان بطيء، وخط البناء بيضيف نوع أخطاء (bundling وحدود client/server) من غير أي سلوك مطلوب في التاسك. اتبدل بـExpress + ES modules عادية + `contentEditable`. |
| **اتغيّر:** إصدار `sanitize-html` | آخر إصدار بيجرّ `htmlparser2` بنسخة ESM بس، وده وقّع الـfunction عند `require()` على Node 22 (ظهر كـ`BOOT_ERROR` في اللوجز). اتثبّت `sanitize-html@2.13.1` واترفع معاه lockfile عشان النشر يبقى قابل للتكرار. |
| **اتغيّر:** runtime الـVercel | `runtime: nodejs22.x` في `vercel.json` غير صالح بالشكل ده (`invalid_function_runtime`)، فاتثبّت إصدار Node من `engines` في `package.json`. |
| **اترفض:** رفع `multipart/form-data` | bytes خام + هيدر `X-Filename` بيشيل مكتبة وكل سطح parser لمجرد ملف واحد. |
| **اترفض:** تخزين صف "owner" في جدول المشاركة | مصدرين للحقيقة في الملكية = مصدر باجز؛ الملكية فضلت على `documents.owner_id`. |
| **اتغيّر:** توقّع اختبار التنضيف | أول نسخة من `plainTextFromHtml` كانت بتلزق الكلمات مع بعضها وتسييب الـentities مشفّرة؛ الاختبار لقطها وبقى فيه مسافة عند حدود البلوكات وفك للـentities. |
| **اتغيّر:** خصائص اللينكات | `rel="noopener noreferrer"` كان بيتضاف وبعدين الـallowlist بتشيله؛ اتضاف `rel` و`target` للمسموح (والاختبار بيتأكد دلوقتي). |

### إزاي اتأكدنا إن الحاجة صح

1. **23 اختبار آلي** (`npm test`)، منهم 4 تكامل على Postgres حقيقي: المستند مخفي قبل
   المشاركة، بيظهر بعدها، الـeditor بيقدر يكتب، الـviewer بعد التنزيل بياخد 403،
   الـHTML بيتنضّف، النسخ والكومنتات بتتعمل، والاستيراد بيرجع مستند قابل للتعديل.
2. **فحص حي على اللينك المنشور:** `/health` بيرجع وقت الداتابيز، تسجيل الدخول بيرجع
   جلسة، `/documents` بيرجع المستند التجريبي، والحفظ التلقائي اشتغل (المؤشر بقى
   "Saved just now" بعد الكتابة في المتصفح).
3. **تجربة كل شاشة في متصفح حقيقي** (تسجيل الدخول، الداشبورد بقسميه، المحرّر بمحتوى
   منسّق، نافذة المشاركة) والسكرين شوتس محفوظة في `screenshots/`.
4. **مراجعة يدوية** للأجزاء الحساسة أمنيًا: دالة الصلاحيات، إعدادات التنضيف، وكوكي الجلسة.

### حاجات مش هسلّمها للذكاء الاصطناعي المرة الجاية

قرارات المنتج اللي فيها ذوق (إحساس تجربة المشاركة، وأنهي اختياري يستحق الوقت)،
والقراءة الأخيرة لكود الأمان. الاتنين رخيصين يدويًا وغاليين جدًا لو غلطوا بهدوء.
