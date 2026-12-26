# Ajaia Docs

A small collaborative document editor built for the **Ajaia AI-Native Full Stack Developer** assignment: create, rename, format, import, share and keep documents, with real persistence.

- **Live app:** https://ajaia-docs-jet-theta.vercel.app
- **Demo accounts** (also shown on the sign-in page):
  - Owner: `maya@ajaia.dev` / `demo1234`
  - Collaborator: `omar@ajaia.dev` / `demo1234` — already has editor access to the sample document

---

## English

### What it does

| Requirement | Where it lives |
| --- | --- |
| Create, rename, edit, save, reopen documents | `/app.html` (dashboard) and `/doc.html?id=…` (editor). Autosave every ~900 ms plus `Ctrl/Cmd+S`, with a save indicator. |
| Formatting: bold / italic / underline, headings, bullet and numbered lists | Editor toolbar (also strikethrough, blockquote, code block, links, undo/redo, clear formatting) |
| Upload a file and convert it into an editable document | `POST /import` — accepts `.txt`, `.md`, `.docx` (docx via `mammoth`), sanitized and turned into editor HTML |
| Sharing: owner, invite another user, separate "my documents" from "shared with me" | `/documents/:id/shares` + the dashboard's two sections. Roles: `editor` (can change) and `viewer` (read + comment). |
| Durable storage | Postgres (Neon) with a versioned schema in `db/schema.sql` |
| Engineering quality | This README, `ARCHITECTURE.md`, `AI_WORKFLOW.md`, 23 automated tests, clear validation messages, live deployment |
| AI workflow note | `AI_WORKFLOW.md` |
| Optional extras | Comments with resolve, version history with restore, Markdown/HTML export, print-to-PDF |

### Stack and why

- **Node.js 22 + Express 4** — one small HTTP app; no framework build step, so the deploy is the code you review.
- **Postgres (Neon)** — real relational storage with foreign keys and constraints; the sharing model is naturally relational.
- **Vanilla JS front end (ES modules) + one stylesheet** — the editor is `contentEditable` plus the browser's own editing commands. This keeps the bundle tiny and the whole app readable in a few files. Trade-off noted in `ARCHITECTURE.md`.
- **`pg`** for the database, **`mammoth`** for `.docx`, **`marked`** for Markdown, **`sanitize-html`** for the HTML allowlist, **`scrypt`** (Node's `crypto`) for passwords.
- **Vercel** for hosting: the whole Express app runs as one serverless function (`api/index.js`); static files are served from `public/`.

### Run it locally

```bash
# 1. install
npm install

# 2. configure
cp .env.example .env
#   DATABASE_URL=postgresql://user:pass@host/db?sslmode=require
#   AUTH_SECRET=<any random string, 16+ characters>

# 3. create the tables, then optional demo data
npm run migrate
npm run seed

# 4. start
npm run dev          # http://localhost:3000
```

Node 20+ is required. Any Postgres 13+ works (Neon, Supabase, a local server).

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app on `PORT` (default 3000) |
| `npm run migrate` | Apply `db/schema.sql` (idempotent) |
| `npm run seed` | Create the two demo accounts and one shared sample document |
| `npm test` | Run the test suite (`vitest`); the 4 API integration tests run when `DATABASE_URL` is set and are skipped otherwise |

### API

| Method & path | Purpose |
| --- | --- |
| `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Session cookie (HttpOnly, signed, 7 days) |
| `GET /documents` | `{ owned: [...], shared: [...] }` for the signed-in user |
| `POST /documents` | Create a document |
| `GET /documents/:id` | Document + your role + (for the owner) the share list |
| `PATCH /documents/:id` | Rename and/or save content (owner or editor) |
| `DELETE /documents/:id` | Owner only |
| `POST /documents/:id/shares`, `PATCH …/shares/:userId`, `DELETE …/shares/:userId` | Invite by email, change role, remove access |
| `GET /documents/:id/versions`, `POST …/versions/:versionId/restore` | Version history |
| `GET /documents/:id/comments`, `POST …/comments`, `PATCH /comments/:id`, `DELETE /comments/:id` | Comments |
| `POST /import` | Raw file bytes + `X-Filename` header → new document |
| `GET /documents/:id/export?format=md\|html` | Download |
| `GET /health` | Liveness + database check |

### Security notes

- Every document read/write goes through one access resolver; a document you cannot see answers **404**, so ids are not enumerable.
- All stored HTML passes a server-side allowlist (`sanitize-html`): scripts, event handlers and `javascript:` links are stripped on save, not just in the browser.
- Passwords are hashed with `scrypt` (per-password salt, timing-safe compare); sessions are HMAC-signed cookies, not database rows.
- Login and signup are throttled per email/IP (in-memory, so per serverless instance — see `ARCHITECTURE.md` for why and what production would use).
- `vercel.json`, `.env` and `node_modules` are excluded from git.

### Project layout

```
api/index.js          Vercel entry point (wraps the Express app)
server.js             Local dev server
lib/app.js            Routes, middleware, error handling
lib/db.js             Postgres pool
lib/auth.js           Password hashing, session cookies, login throttle
lib/access.js         Document access + role resolution
lib/sanitize.js       HTML allowlist and plain-text extraction
lib/import.js         .txt / .md / .docx → editor HTML
lib/markdown.js       Editor HTML → Markdown export
db/schema.sql         Tables and indexes
scripts/              migrate.mjs, seed.mjs
public/               index.html (auth), app.html (dashboard), doc.html (editor), css, js
tests/                Unit tests + API integration tests
```

---

## العربي

### التطبيق بيعمل إيه

نسخة مصغّرة من Google Docs: بتنشئ مستند، تسمّيه، تكتب فيه، تنسّقه، تحفظه، وتفتحه تاني في أي وقت. كل حاجة بتتحفظ في قاعدة بيانات Postgres حقيقية، فمفيش حاجة بتضيع لو قفلت التاب.

- **اللينك الحي:** https://ajaia-docs-jet-theta.vercel.app
- **حسابات للتجربة** (موجودة كمان في صفحة الدخول):
  - صاحب المستند: `maya@ajaia.dev` / `demo1234`
  - متعاون: `omar@ajaia.dev` / `demo1234` — عنده صلاحية تعديل على المستند التجريبي

### المطلوب في التاسك وردّه في التطبيق

| المطلوب | فين في التطبيق |
| --- | --- |
| إنشاء مستند، إعادة تسميته، الكتابة والتعديل، الحفظ، وفتحه تاني | صفحة المستندات `/app.html` والمحرّر `/doc.html?id=…`. حفظ تلقائي كل أقل من ثانية + `Ctrl+S` مع مؤشر بيقول "Saved". |
| Bold / Italic / Underline، عناوين، قوايم نقط وأرقام | شريط الأدوات في المحرّر (وكمان Strikethrough، اقتباس، كود، لينكات، تراجع/إعادة، مسح التنسيق) |
| رفع ملف واحد على الأقل وتحويله لمستند قابل للتعديل | `POST /import` — بيقبل `.txt` و`.md` و`.docx` (الـdocx عن طريق `mammoth`)، وبيتنضّف ويتحوّل لصفحة قابلة للتعديل |
| المشاركة: صاحب المستند، دعوة مستخدم تاني، وفصل مستنداتي عن المشتركة معايا | `POST /documents/:id/shares` + قسمين في الداشبورد. الصلاحيات: `editor` (يعدّل) و`viewer` (يقرأ ويعلّق بس). |
| تخزين دائم | Postgres على Neon، والجداول موثّقة في `db/schema.sql` |
| جودة هندسية | الملفات دي + `ARCHITECTURE.md` + `AI_WORKFLOW.md` + 23 اختبار آلي + رسائل أخطاء واضحة + موقع حي |
| ملاحظة AI workflow | `AI_WORKFLOW.md` |
| اختياري (اتعمل) | كومنتات مع resolve، تاريخ نسخ مع استرجاع، تصدير Markdown/HTML، طباعة PDF |

### التشغيل على جهازك

```bash
npm install
cp .env.example .env     # حدّد DATABASE_URL و AUTH_SECRET
npm run migrate          # ينشئ الجداول
npm run seed             # (اختياري) حسابات ومستند تجريبي
npm run dev              # http://localhost:3000
```

محتاج Node 20 أو أحدث، وأي Postgres من إصدار 13 وطالع.

### الاختبارات

```bash
npm test
```

23 اختبار: اختبارات وحدة للتنسيق والاستيراد والتحويل والصلاحيات، و4 اختبارات تكامل على قاعدة بيانات حقيقية بتتأكد إن المستند مقفول قبل المشاركة، وإن الدور بيتطبّق صح (editor يعدّل، viewer لأ)، وإن الـHTML بيتنضّف، وإن الاستيراد بيشتغل. اختبارات التكامل بتتخطّى لو `DATABASE_URL` مش موجود.

### الأمان (باختصار)

- أي مستند مش من حقك بيرجع **404** مش 403، فمحدش يقدر يخمّن روابط مستندات غيره.
- كل HTML بيتحفظ بيعدّي على allowlist على السيرفر، فالـscripts والـevent handlers بتتشال قبل التخزين مش في المتصفح بس.
- الباسورد بـ`scrypt`، والجلسة cookie موقّعة HttpOnly مدتها 7 أيام، وفيه حد أقصى لمحاولات الدخول.
