# Submission

**Assignment:** Ajaia AI-Native Full Stack Developer — mini Google Docs
**Live app:** https://ajaia-docs-jet-theta.vercel.app
**Repository:** https://github.com/MahmoudAAbdelrahim/ajaia-docs

## What is included

| Item | Where |
| --- | --- |
| Source code | this folder / the repository above |
| Local setup instructions | `README.md` (English, then Arabic) |
| Architecture note | `ARCHITECTURE.md` (English, then Arabic) |
| AI workflow note | `AI_WORKFLOW.md` (English, then Arabic) |
| Live URL for reviewers | https://ajaia-docs-jet-theta.vercel.app |
| Video walkthrough link | `VIDEO_LINK.txt` (placeholder — the video is recorded by Mahmoud) |
| Screenshots | `screenshots/` (sign-in, dashboard, editor, autosave) |
| Demo accounts | see below and on the sign-in page |

## Demo accounts

| Account | Email | Password | Access |
| --- | --- | --- | --- |
| Owner | `maya@ajaia.dev` | `demo1234` | Owns the sample "Product launch checklist" |
| Collaborator | `omar@ajaia.dev` | `demo1234` | Editor on that document, sees it under "Shared with me" |

To test sharing end to end: sign in as Maya, open the document, use **Share** to invite
another account (any account you create with **Create account** works), then sign in as that
account and check that the document appears under **Shared with me** — and that Maya's other
documents do not.

## Requirement checklist

- [x] Create, rename, edit, save and reopen a document
- [x] Bold / italic / underline, headings, bulleted and numbered lists
- [x] Upload a file (`.txt`, `.md`, `.docx`) and convert it into an editable document
- [x] Sharing: owner, invite another user, separate "my documents" and "shared with me"
- [x] Durable storage (Postgres on Neon, schema in `db/schema.sql`)
- [x] Run instructions, live deployment, validation and clear error messages
- [x] Automated tests (`npm test`, 23 tests including 4 API integration tests)
- [x] Short architecture note
- [x] AI workflow note
- [x] Optional: comments, version history, Markdown/HTML export, print-to-PDF

## Notes for reviewers

- The Vercel project is named `ajaia-docs` but its domain is `ajaia-docs-jet-theta.vercel.app`
  because `ajaia-docs.vercel.app` was already taken on Vercel by another account.
- Imported files are limited to 5 MB (the platform caps a request body at ~4.5 MB, so the
  app's own limit is stated in the UI and in the API error message).
- Sharing requires the invited person to already have an account; the API returns a clear
  message instead of failing silently. Two accounts are provided above so this can be tested
  immediately.

---

## العربي

**التاسك:** Ajaia AI-Native Full Stack Developer — نسخة مصغرة من Google Docs
**الموقع الحي:** https://ajaia-docs-jet-theta.vercel.app
**الريبو:** https://github.com/MahmoudAAbdelrahim/ajaia-docs

### اللي متسلّم

| البند | مكانه |
| --- | --- |
| السورس كود | الفولدر ده / الريبو |
| تعليمات التشغيل المحلي | `README.md` (إنجليزي وتحته عربي) |
| ملاحظة معمارية | `ARCHITECTURE.md` (إنجليزي وتحته عربي) |
| ملاحظة AI workflow | `AI_WORKFLOW.md` (إنجليزي وتحته عربي) |
| لينك الموقع للمراجعين | https://ajaia-docs-jet-theta.vercel.app |
| لينك الفيديو | `VIDEO_LINK.txt` (مكان محجوز — الفيديو محمود بيسجّله) |
| سكرين شوتس | `screenshots/` |
| حسابات تجريبية | تحت |

### الحسابات التجريبية

| الحساب | الإيميل | الباسورد | الصلاحية |
| --- | --- | --- | --- |
| صاحب المستند | `maya@ajaia.dev` | `demo1234` | صاحب مستند "Product launch checklist" |
| متعاون | `omar@ajaia.dev` | `demo1234` | Editor على نفس المستند، بيظهرله في "Shared with me" |

لتجربة المشاركة من الأول للآخر: ادخل بـMaya، افتح المستند، اضغط **Share** واعزم أي حساب
(أي حساب تعمله من **Create account** بيشتغل)، وبعدين ادخل بالحساب التاني واتأكد إن المستند
ظهر في **Shared with me**، وإن باقي مستندات Maya مش ظاهرة ليه.

### ملاحظات للمراجعين

- اسم المشروع على Vercel هو `ajaia-docs` بس الدومين `ajaia-docs-jet-theta.vercel.app`
  لأن `ajaia-docs.vercel.app` كان محجوز على Vercel من حساب تاني.
- حد الاستيراد 5 ميجا (المنصة نفسها بتحدد حجم الطلب بحوالي 4.5 ميجا، والحد مكتوب في
  الواجهة وفي رسالة الخطأ).
- المشاركة محتاجة إن الشخص التاني يكون عنده حساب، والـAPI بيرجع رسالة واضحة بدل ما
  يفشل بصمت. وفيه حسابين جاهزين فوق عشان التجربة تبقى فورية.
