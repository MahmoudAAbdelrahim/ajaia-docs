'use strict';
const path = require('path');
const express = require('express');
const { q } = require('./db');
const { HttpError, badRequest, forbidden, notFound, conflict } = require('./errors');
const { cleanHtml, plainTextFromHtml } = require('./sanitize');
const { importFile, MAX_BYTES } = require('./import');
const { htmlToMarkdown } = require('./markdown');
const {
  hashPassword, verifyPassword, createSessionToken, sessionCookie, getSessionUser,
  requireUser, tooManyAttempts,
} = require('./auth');
const { getDocumentAccess, canEdit, publicDocument } = require('./access');
const { validateSignup, validateLogin, validateTitle, validateRole, validateComment, normalizeEmail, isUuid } = require('./validate');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

// Vercel rewrites every request to /api/index, so the /api prefix may or may not be
// present. Strip it once here and define routes without it.
app.use((req, _res, next) => {
  if (req.url === '/api') req.url = '/';
  else if (req.url.startsWith('/api/')) req.url = req.url.slice(4);
  next();
});

app.use(express.json({ limit: '4mb' }));
app.use(express.raw({ type: 'application/octet-stream', limit: MAX_BYTES + 1024 }));

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

const preview = (html, length = 160) => {
  const text = plainTextFromHtml(html);
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
};

/* ------------------------------------------------------------------ health */

app.get('/health', asyncRoute(async (_req, res) => {
  const { rows } = await q('SELECT now() AS now');
  res.json({ ok: true, time: rows[0].now });
}));

/* -------------------------------------------------------------------- auth */

app.post('/auth/signup', asyncRoute(async (req, res) => {
  const { name, email, password } = validateSignup(req.body);
  if (tooManyAttempts(`signup:${email}`, 20)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');

  const existing = await q('SELECT 1 FROM users WHERE lower(email) = $1', [email]);
  if (existing.rowCount) throw conflict('An account with that email already exists. Sign in instead.');

  const { rows } = await q(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, created_at',
    [name, email, hashPassword(password)]
  );
  const user = rows[0];
  res.setHeader('Set-Cookie', sessionCookie(createSessionToken(user.id)));
  res.status(201).json({ user: { id: user.id, name: user.name, email: user.email } });
}));

app.post('/auth/login', asyncRoute(async (req, res) => {
  const { email, password } = validateLogin(req.body);
  const key = `login:${email}:${req.ip}`;
  if (tooManyAttempts(key)) throw new HttpError(429, 'Too many sign-in attempts. Wait a few minutes and try again.');

  const { rows } = await q('SELECT id, name, email, password_hash FROM users WHERE lower(email) = $1', [email]);
  const user = rows[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, 'That email and password do not match. Check them and try again.');
  }
  res.setHeader('Set-Cookie', sessionCookie(createSessionToken(user.id)));
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
}));

app.post('/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', sessionCookie('', { clear: true }));
  res.json({ ok: true });
});

app.get('/auth/me', asyncRoute(async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) return res.status(401).json({ user: null });
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
}));

/* --------------------------------------------------------------- documents */

app.get('/documents', asyncRoute(async (req, res) => {
  const user = await requireUser(req);

  const owned = await q(
    `SELECT d.id, d.title, d.content_html, d.created_at, d.updated_at,
            (SELECT count(*)::int FROM document_shares s WHERE s.document_id = d.id) AS share_count
       FROM documents d
      WHERE d.owner_id = $1
      ORDER BY d.updated_at DESC`,
    [user.id]
  );

  const shared = await q(
    `SELECT d.id, d.title, d.content_html, d.created_at, d.updated_at, s.role,
            u.name AS owner_name, u.email AS owner_email
       FROM document_shares s
       JOIN documents d ON d.id = s.document_id
       JOIN users u ON u.id = d.owner_id
      WHERE s.user_id = $1
      ORDER BY d.updated_at DESC`,
    [user.id]
  );

  res.json({
    owned: owned.rows.map((row) => ({
      id: row.id, title: row.title, preview: preview(row.content_html),
      created_at: row.created_at, updated_at: row.updated_at, share_count: row.share_count,
    })),
    shared: shared.rows.map((row) => ({
      id: row.id, title: row.title, preview: preview(row.content_html),
      created_at: row.created_at, updated_at: row.updated_at, role: row.role,
      owner: { name: row.owner_name, email: row.owner_email },
    })),
  });
}));

app.post('/documents', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const rawTitle = req.body?.title;
  const title = rawTitle === undefined || rawTitle === '' ? 'Untitled document' : validateTitle(rawTitle);
  const { rows } = await q(
    `INSERT INTO documents (owner_id, title, content_html) VALUES ($1, $2, '')
     RETURNING id, title, content_html, created_at, updated_at, owner_id`,
    [user.id, title]
  );
  res.status(201).json({ document: { ...rows[0], role: 'owner', owner: { name: user.name, email: user.email } } });
}));

app.get('/documents/:id', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document, role } = await getDocumentAccess(req.params.id, user.id);

  let shares = [];
  if (role === 'owner') {
    const { rows } = await q(
      `SELECT s.user_id, s.role, s.created_at, u.name, u.email
         FROM document_shares s JOIN users u ON u.id = s.user_id
        WHERE s.document_id = $1 ORDER BY s.created_at ASC`,
      [document.id]
    );
    shares = rows;
  }

  res.json({
    document: publicDocument(document, role),
    permissions: { can_edit: canEdit(role), can_manage: role === 'owner', can_comment: true },
    shares,
  });
}));

app.patch('/documents/:id', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document, role } = await getDocumentAccess(req.params.id, user.id);
  if (!canEdit(role)) throw forbidden('This document is read-only for you.');

  const updates = [];
  const values = [];
  let index = 1;
  let contentChanged = false;

  if (req.body?.title !== undefined) {
    updates.push(`title = $${index++}`);
    values.push(validateTitle(req.body.title));
  }
  if (req.body?.content_html !== undefined) {
    if (typeof req.body.content_html !== 'string') throw badRequest('content_html must be a string.');
    if (req.body.content_html.length > 2_000_000) throw badRequest('This document is too large to save (2 MB of text).');
    const cleaned = cleanHtml(req.body.content_html);
    contentChanged = cleaned !== document.content_html;
    updates.push(`content_html = $${index++}`);
    values.push(cleaned);
  }
  if (!updates.length) throw badRequest('Nothing to update. Send a title or content_html.');

  updates.push('updated_at = now()');
  values.push(document.id);

  const { rows } = await q(
    `UPDATE documents SET ${updates.join(', ')} WHERE id = $${index}
     RETURNING id, title, content_html, created_at, updated_at, owner_id`,
    values
  );
  const updated = rows[0];

  // Keep a snapshot for version history, throttled to one per minute per document.
  if (contentChanged) {
    const last = await q(
      'SELECT created_at FROM document_versions WHERE document_id = $1 ORDER BY created_at DESC LIMIT 1',
      [document.id]
    );
    const stale = !last.rowCount || Date.now() - new Date(last.rows[0].created_at).getTime() > 60_000;
    if (stale) {
      await q(
        'INSERT INTO document_versions (document_id, title, content_html, saved_by) VALUES ($1, $2, $3, $4)',
        [document.id, updated.title, updated.content_html, user.id]
      );
      await q(
        `DELETE FROM document_versions WHERE document_id = $1 AND id NOT IN (
           SELECT id FROM document_versions WHERE document_id = $1 ORDER BY created_at DESC LIMIT 25)`,
        [document.id]
      );
    }
  }

  res.json({ document: { ...updated, role }, saved_at: updated.updated_at });
}));

app.delete('/documents/:id', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document, role } = await getDocumentAccess(req.params.id, user.id);
  if (role !== 'owner') throw forbidden('Only the owner can delete this document.');
  await q('DELETE FROM documents WHERE id = $1', [document.id]);
  res.json({ ok: true });
}));

/* ----------------------------------------------------------------- sharing */

async function listShares(documentId) {
  const { rows } = await q(
    `SELECT s.user_id, s.role, s.created_at, u.name, u.email
       FROM document_shares s JOIN users u ON u.id = s.user_id
      WHERE s.document_id = $1 ORDER BY s.created_at ASC`,
    [documentId]
  );
  return rows;
}

app.post('/documents/:id/shares', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document, role } = await getDocumentAccess(req.params.id, user.id);
  if (role !== 'owner') throw forbidden('Only the owner can share this document.');

  const email = normalizeEmail(req.body?.email);
  const roleValue = validateRole(req.body?.role);
  if (!email) throw badRequest('Enter the email of the person you want to share with.', { email: 'Email is required.' });

  const found = await q('SELECT id, name, email FROM users WHERE lower(email) = $1', [email]);
  if (!found.rowCount) {
    throw notFound('No account uses that email yet. Ask them to sign up first, then share again.');
  }
  const target = found.rows[0];
  if (target.id === user.id) throw badRequest('You already own this document.');

  await q(
    `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (document_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
    [document.id, target.id, roleValue]
  );
  res.status(201).json({ shares: await listShares(document.id) });
}));

app.patch('/documents/:id/shares/:userId', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document, role } = await getDocumentAccess(req.params.id, user.id);
  if (role !== 'owner') throw forbidden('Only the owner can change permissions.');
  const roleValue = validateRole(req.body?.role);
  if (!isUuid(req.params.userId)) throw notFound('That person is not on this document.');
  const result = await q('UPDATE document_shares SET role = $1 WHERE document_id = $2 AND user_id = $3', [roleValue, document.id, req.params.userId]);
  if (!result.rowCount) throw notFound('That person is not on this document.');
  res.json({ shares: await listShares(document.id) });
}));

app.delete('/documents/:id/shares/:userId', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document, role } = await getDocumentAccess(req.params.id, user.id);
  const removingSelf = req.params.userId === user.id;
  if (role !== 'owner' && !removingSelf) throw forbidden('Only the owner can remove people from this document.');
  if (!isUuid(req.params.userId)) throw notFound('That person is not on this document.');
  const result = await q('DELETE FROM document_shares WHERE document_id = $1 AND user_id = $2', [document.id, req.params.userId]);
  if (!result.rowCount) throw notFound('That person is not on this document.');
  res.json({ ok: true });
}));

/* ---------------------------------------------------------- version history */

app.get('/documents/:id/versions', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document } = await getDocumentAccess(req.params.id, user.id);
  const { rows } = await q(
    `SELECT v.id, v.title, v.content_html, v.created_at, u.name AS saved_by_name
       FROM document_versions v LEFT JOIN users u ON u.id = v.saved_by
      WHERE v.document_id = $1 ORDER BY v.created_at DESC LIMIT 25`,
    [document.id]
  );
  res.json({
    versions: rows.map((row) => ({
      id: row.id, title: row.title, created_at: row.created_at,
      saved_by: row.saved_by_name, preview: preview(row.content_html, 120),
    })),
  });
}));

app.post('/documents/:id/versions/:versionId/restore', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document, role } = await getDocumentAccess(req.params.id, user.id);
  if (!canEdit(role)) throw forbidden('This document is read-only for you.');
  if (!isUuid(req.params.versionId)) throw notFound('Version not found.');

  const found = await q('SELECT title, content_html FROM document_versions WHERE id = $1 AND document_id = $2', [req.params.versionId, document.id]);
  if (!found.rowCount) throw notFound('Version not found.');

  // Snapshot the current state first so a restore is itself undoable.
  await q('INSERT INTO document_versions (document_id, title, content_html, saved_by) VALUES ($1, $2, $3, $4)', [document.id, document.title, document.content_html, user.id]);

  const { rows } = await q(
    'UPDATE documents SET title = $1, content_html = $2, updated_at = now() WHERE id = $3 RETURNING id, title, content_html, created_at, updated_at, owner_id',
    [found.rows[0].title, found.rows[0].content_html, document.id]
  );
  res.json({ document: { ...rows[0], role } });
}));

/* ----------------------------------------------------------------- comments */

app.get('/documents/:id/comments', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document } = await getDocumentAccess(req.params.id, user.id);
  const { rows } = await q(
    `SELECT c.id, c.body, c.resolved, c.created_at, c.author_id, u.name AS author_name, u.email AS author_email
       FROM comments c JOIN users u ON u.id = c.author_id
      WHERE c.document_id = $1 ORDER BY c.created_at ASC`,
    [document.id]
  );
  res.json({ comments: rows });
}));

app.post('/documents/:id/comments', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document } = await getDocumentAccess(req.params.id, user.id);
  const body = validateComment(req.body?.body);
  const { rows } = await q(
    'INSERT INTO comments (document_id, author_id, body) VALUES ($1, $2, $3) RETURNING id, body, resolved, created_at, author_id',
    [document.id, user.id, body]
  );
  res.status(201).json({ comment: { ...rows[0], author_name: user.name, author_email: user.email } });
}));

async function commentForUser(commentId, userId) {
  if (!isUuid(commentId)) throw notFound('Comment not found.');
  const { rows } = await q('SELECT id, document_id, author_id, resolved FROM comments WHERE id = $1', [commentId]);
  if (!rows[0]) throw notFound('Comment not found.');
  const { role } = await getDocumentAccess(rows[0].document_id, userId);
  return { comment: rows[0], role };
}

app.patch('/comments/:id', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { comment, role } = await commentForUser(req.params.id, user.id);
  if (comment.author_id !== user.id && role !== 'owner') throw forbidden('Only the comment author or the document owner can do that.');
  const resolved = Boolean(req.body?.resolved);
  const { rows } = await q('UPDATE comments SET resolved = $1 WHERE id = $2 RETURNING id, body, resolved, created_at, author_id', [resolved, comment.id]);
  res.json({ comment: rows[0] });
}));

app.delete('/comments/:id', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { comment, role } = await commentForUser(req.params.id, user.id);
  if (comment.author_id !== user.id && role !== 'owner') throw forbidden('Only the comment author or the document owner can delete a comment.');
  await q('DELETE FROM comments WHERE id = $1', [comment.id]);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------- import */

app.post('/import', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const filename = req.get('x-filename');
  if (!filename) throw badRequest('Send the file name in the X-Filename header.');
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw badRequest('The upload was empty. Choose a file and try again.');

  const { title, html } = await importFile(decodeURIComponent(filename), req.body);
  const { rows } = await q(
    `INSERT INTO documents (owner_id, title, content_html) VALUES ($1, $2, $3)
     RETURNING id, title, created_at, updated_at`,
    [user.id, title, html]
  );
  res.status(201).json({ document: { ...rows[0], role: 'owner' } });
}));

/* ------------------------------------------------------------------- export */

app.get('/documents/:id/export', asyncRoute(async (req, res) => {
  const user = await requireUser(req);
  const { document } = await getDocumentAccess(req.params.id, user.id);
  const format = String(req.query.format || 'md').toLowerCase();
  const safeName = document.title.replace(/[^\w\-. ]+/g, '').trim().replace(/\s+/g, '-') || 'document';

  if (format === 'md' || format === 'markdown') {
    const body = `# ${document.title}\n\n${htmlToMarkdown(document.content_html)}\n`;
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.md"`);
    return res.send(body);
  }
  if (format === 'html') {
    const body = `<!doctype html><html><head><meta charset="utf-8"><title>${document.title}</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:46rem;margin:3rem auto;padding:0 1.25rem;line-height:1.65;color:#111827}h1,h2,h3{line-height:1.25}blockquote{border-left:3px solid #d1d5db;margin-left:0;padding-left:1rem;color:#4b5563}code{background:#f3f4f6;padding:.1rem .3rem;border-radius:4px}</style>
</head><body><h1>${document.title}</h1>${document.content_html}</body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.html"`);
    return res.send(body);
  }
  throw badRequest('Choose format=md or format=html.');
}));

/* ------------------------------------------------------- static files + errors */

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: '1h', index: 'index.html' }));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/documents') || req.path.startsWith('/auth') || req.path.startsWith('/comments')) {
    return next(new HttpError(404, 'Endpoint not found.'));
  }
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
});

app.use((err, req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { message: err.message, fields: err.fields || undefined } });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: { message: 'That request is too large. The limit is 5 MB per file.' } });
  }
  if (err?.code === '23505') {
    return res.status(409).json({ error: { message: 'That already exists. Refresh and try again.' } });
  }
  console.error('Unhandled error', err);
  res.status(500).json({ error: { message: 'Something went wrong on our side. Try again in a moment.' } });
});

module.exports = app;
