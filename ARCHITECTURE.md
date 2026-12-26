# Architecture note

## English

### The shape of the app

```
browser (public/*.html + ES modules)
        │  fetch, session cookie
        ▼
api/index.js  →  lib/app.js (Express: routes, validation, errors)
                     │                    │
                     │                    ├── lib/access.js   who may do what with a document
                     │                    ├── lib/sanitize.js stored HTML allowlist
                     │                    ├── lib/import.js   txt/md/docx → HTML
                     │                    └── lib/auth.js     scrypt, signed cookies, throttle
                     ▼
              lib/db.js (pg pool)  →  Postgres (Neon)
```

On Vercel every request is rewritten to a single serverless function; the same
Express app is started by `server.js` for local development. One code path, two hosts.

### Data model

```
users(id, email unique lower, name, password_hash, created_at)

documents(id, owner_id → users, title, content_html, created_at, updated_at)

document_shares(id, document_id → documents, user_id → users, role, created_at,
                UNIQUE(document_id, user_id))      role ∈ {editor, viewer}

document_versions(id, document_id, title, content_html, saved_by, created_at)

comments(id, document_id, author_id, body, resolved, created_at)
```

The owner is **never** stored in `document_shares`; ownership is `documents.owner_id`.
That removes the classic bug where a share row disagrees with the owner column.
Every child table cascades on delete, so deleting a document cleans up shares,
versions and comments in one statement.

### Permissions

| Action | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| Read document | ✅ | ✅ | ✅ |
| Rename / edit content | ✅ | ✅ | ❌ |
| Comment | ✅ | ✅ | ✅ |
| Resolve/delete own comment | ✅ | ✅ | ✅ |
| Resolve/delete anyone's comment | ✅ | ❌ | ❌ |
| Invite, change role, remove people | ✅ | ❌ | ❌ |
| Delete document | ✅ | ❌ | ❌ |
| Restore a version | ✅ | ✅ | ❌ |

One function, `getDocumentAccess(documentId, userId)`, resolves `owner | editor | viewer`
and everything else asks it. A document you cannot see throws **404**, not 403 — the
response must not confirm that an id exists.

### Saving

`PATCH /documents/:id` accepts `title` and/or `content_html`, sanitizes the HTML, writes
one row, and touches `updated_at`. The client autosaves 900 ms after the last keystroke,
also on `Ctrl/Cmd+S`, and once more on `beforeunload`; a save in flight sets a
`pendingSave` flag so edits made during the request are not lost.

Version history is a snapshot per save, **throttled to one per document per minute** and
pruned to the newest 25. This keeps writes cheap during typing while still giving an
undo trail across a working session. Restoring a version first snapshots the current
state, so a restore is itself undoable.

### Import pipeline

`POST /import` takes the raw file bytes with an `X-Filename` header (no multipart parser
needed) and runs: extension check → size check (5 MB) → `mammoth` (.docx) or `marked`
(.md) or paragraph-splitting with HTML escaping (.txt) → **the same sanitizer used on
save** → a new document. The upload can never inject markup that a normal save would
have rejected.

### Why these choices

- **One Express app instead of Next.js.** The assignment is about the editor, sharing and
  storage; a build pipeline would add failure modes without adding behaviour. The whole
  server is ~450 lines you can read in one sitting.
- **`contentEditable` + `document.execCommand`** instead of a rich-text library. Trade-off:
  smaller and dependency-free, but `execCommand` is deprecated and its behaviour differs
  slightly between browsers; a production build would move to a schema-based editor
  (ProseMirror/Tiptap) for collaborative editing and predictable paste handling.
- **Postgres over SQLite.** Vercel functions are stateless, so a local file is not an
  option; Neon's free Postgres gives real constraints, transactions and a durable store.
- **Signed cookie sessions, not a session table.** One less round trip per request and
  nothing to clean up. The cost is that a session cannot be revoked server-side before it
  expires; a production version would keep a session id with a `revoked_at` column.

### Known limits (and the next step for each)

1. **No real-time collaboration.** Two people editing the same document overwrite each
   other; the last save wins. Next step: optimistic concurrency — return the row's
   `updated_at` as an ETag, reject a save whose base version is stale, and offer a merge.
   After that, CRDTs (Yjs) over a WebSocket service for live co-editing.
2. **Login throttle is per instance.** It lives in process memory, so on serverless it
   limits a single warm instance only. Next step: a shared counter in Postgres or Redis.
3. **Plain-text comments.** No inline anchoring to a selection yet.
4. **No email delivery.** Sharing requires the other person to have an account; the API
   says so explicitly instead of silently failing. Next step: pending invites by email.
5. **Serverless body limit.** Requests over ~4.5 MB are rejected by the platform, which is
   why the import limit is 5 MB with a clear error message.

### Verification

- `npm test`: 23 tests. Unit tests cover the sanitizer (script tags, event handlers,
  `javascript:` URLs), the importer (markdown, plain text, unsupported types, empty files),
  the Markdown exporter and the role ranking. Four API integration tests run against a real
  Postgres: privacy before sharing, role enforcement after sharing, demotion to viewer,
  sanitization on save, versions, comments and the import endpoint.
- Live checks: `/health` returns the database time; sign-in, document list, editing with
  autosave and the dashboard's two sections were exercised in a real browser against the
  deployed URL.

---

## العربي

### شكل التطبيق

المتصفح (صفحات HTML + ملفات JS عادية) بيكلم Express عن طريق `fetch` بجلسة cookie.
الـExpress فيه المسارات والتحقق من البيانات والأخطاء، وبيسأل 4 ملفات صغيرة:
`access.js` (مين يقدر يعمل إيه)، `sanitize.js` (تنضيف الـHTML)، `import.js` (تحويل
الملفات)، و`auth.js` (الباسورد والجلسة). التخزين في Postgres عن طريق `db.js`.

على Vercel كل الطلبات بتتحول لـfunction واحدة، ونفس التطبيق بيشتغل محليًا بـ`server.js`.
كود واحد، مكانين للتشغيل.

### قاعدة البيانات

5 جداول: `users`, `documents`, `document_shares`, `document_versions`, `comments`.
صاحب المستند مش متخزّن في جدول المشاركة خالص — ملكيته في `documents.owner_id`، وده بيمنع
التناقض الكلاسيكي بين عمود الملكية وجدول المشاركة. أي حذف مستند بيمسح المشاركات
والنسخ والكومنتات معاه (cascade).

### الصلاحيات

| العملية | الصاحب | Editor | Viewer |
| --- | --- | --- | --- |
| قراءة المستند | ✅ | ✅ | ✅ |
| تعديل الاسم والمحتوى | ✅ | ✅ | ❌ |
| تعليق | ✅ | ✅ | ✅ |
| حذف/حل تعليق حد تاني | ✅ | ❌ | ❌ |
| دعوة، تغيير دور، إزالة شخص | ✅ | ❌ | ❌ |
| حذف المستند | ✅ | ❌ | ❌ |
| استرجاع نسخة | ✅ | ✅ | ❌ |

كل ده بيتحدد من دالة واحدة `getDocumentAccess`، وأي مستند مش من حقك بيرجع **404** مش 403
عشان مفيش حد يعرف إن المستند موجود أصلًا.

### الحفظ والنسخ

الحفظ التلقائي بيبعت بعد 900 مللي من آخر حرف، وكمان بـ`Ctrl+S`، ومرة قبل ما تقفل
الصفحة. لو فيه حفظ شغال، التعديلات اللي بعده بتستنى دوره (مفيش ضياع).

تاريخ النسخ: نسخة عند الحفظ بس بحد أقصى نسخة كل دقيقة لكل مستند، وبيتحفظ آخر 25 نسخة.
والاسترجاع بياخد نسخة من الحالة الحالية الأول، فتقدر ترجع في الاسترجاع نفسه.

### الاستيراد

الملف بيوصل كـbytes مع اسمه في هيدر `X-Filename` (مش محتاجين multipart). بعدين:
فحص الامتداد → فحص الحجم (5 ميجا) → تحويل بـ`mammoth` للـdocx أو `marked` للـMarkdown
أو تقسيم لفقرات للـtxt → **نفس التنضيف المستخدم في الحفظ** → مستند جديد. يعني الملف
المرفوع مستحيل يعدّي حاجة كان الحفظ العادي هيرفضها.

### ليه الاختيارات دي

- **Express واحد مش Next.js:** التاسك عن المحرّر والمشاركة والتخزين؛ خط بناء زيادة =
  أعطال زيادة من غير سلوك زيادة. السيرفر كله حوالي 450 سطر تقدر تقراهم مرة واحدة.
- **`contentEditable` مش مكتبة محرّر:** أخف ومن غير تبعيات، بس `execCommand` قديم
  (deprecated) وسلوكه بيختلف شوية بين المتصفحات. في نسخة إنتاج كنت هأنقل لمحرّر
  schema-based زي ProseMirror/Tiptap عشان التحرير الجماعي والـpaste المضمون.
- **Postgres مش SQLite:** فنكشنز Vercel بلا حالة، فملف محلي مش خيار. Neon بيدي قيود
  وtransactions وتخزين حقيقي ببلاش.
- **جلسة cookie موقّعة مش جدول sessions:** أوفر في الطلبات، بس مش ممكن تلغي الجلسة من
  السيرفر قبل انتهائها. في الإنتاج: session id مع عمود `revoked_at`.

### الحدود المعروفة والخطوة اللي بعدها

1. **مفيش تحرير لحظي (real-time).** اتنين بيعدّلوا نفس المستند = آخر حفظ بيكسب. الخطوة
   الجاية: optimistic concurrency بـ`updated_at` كـETag ورفض الحفظ القديم، وبعدها CRDT
   زي Yjs على WebSocket للتحرير اللحظي.
2. **حد محاولات الدخول في الذاكرة** — بيحمي instance واحد بس. الخطوة الجاية: عدّاد مشترك
   في Postgres أو Redis.
3. **الكومنتات نصية** مش مربوطة بتحديد في النص.
4. **مفيش إرسال إيميلات:** المشاركة محتاجة إن التاني يكون عنده حساب، والـAPI بيقول كده
   بوضوح بدل ما يفشل بصمت. الخطوة الجاية: دعوات معلّقة بالايميل.
5. **حد حجم الطلب على Vercel** حوالي 4.5 ميجا، وعشان كده حد الاستيراد 5 ميجا برسالة واضحة.

### إزاي اتأكدنا إنه صح

- `npm test`: 23 اختبار. الوحدة بتغطي التنضيف (script، event handlers، لينكات
  `javascript:`)، الاستيراد (Markdown، نص عادي، امتداد غير مدعوم، ملف فاضي)، تصدير
  Markdown، وترتيب الأدوار. و4 اختبارات تكامل على Postgres حقيقي: الخصوصية قبل
  المشاركة، تطبيق الدور بعد المشاركة، التنزيل لـviewer، التنضيف عند الحفظ، النسخ،
  الكومنتات، والاستيراد.
- فحص حي: `/health` بيرجع وقت الداتابيز، وتسجيل الدخول وقائمة المستندات والتحرير مع
  الحفظ التلقائي اتجربوا في متصفح حقيقي على اللينك المنشور.
