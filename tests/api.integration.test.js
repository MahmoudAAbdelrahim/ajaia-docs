/**
 * End-to-end API test against a real Postgres database.
 * Runs when DATABASE_URL is set (npm test on a machine with .env), skipped otherwise.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)('documents API', () => {
  let server;
  let base;
  let pgClient;
  const createdEmails = [];
  const stamp = Date.now();

  const call = async (path, { method = 'GET', body, cookie, raw, headers = {} } = {}) => {
    const options = { method, headers: { ...headers } };
    if (cookie) options.headers.Cookie = cookie;
    if (raw) options.body = raw;
    else if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const response = await fetch(base + path, options);
    const type = response.headers.get('content-type') || '';
    const payload = type.includes('json') ? await response.json() : await response.text();
    const setCookie = response.headers.get('set-cookie');
    return { status: response.status, payload, cookie: setCookie ? setCookie.split(';')[0] : null };
  };

  const signup = async (name, email) => {
    createdEmails.push(email);
    const result = await call('/auth/signup', { method: 'POST', body: { name, email, password: 'secret123' } });
    expect(result.status).toBe(201);
    return result.cookie;
  };

  beforeAll(async () => {
    process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'integration-test-secret-value';
    const app = require('../lib/app.js');
    const { Client } = require('pg');
    pgClient = new Client({
      connectionString: process.env.DATABASE_URL,
      ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? undefined : { rejectUnauthorized: false },
    });
    await pgClient.connect();
    await pgClient.query(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
    await new Promise((resolve) => {
      server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
    });
  });

  afterAll(async () => {
    if (pgClient) {
      await pgClient.query('DELETE FROM users WHERE lower(email) = ANY($1)', [createdEmails]);
      await pgClient.end();
    }
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  it('keeps a document private until it is shared, then applies the shared role', async () => {
    const ownerCookie = await signup('Integration Owner', `owner-${stamp}@test.dev`);
    const otherCookie = await signup('Integration Collaborator', `collab-${stamp}@test.dev`);

    const created = await call('/documents', { method: 'POST', body: { title: 'Integration doc' }, cookie: ownerCookie });
    expect(created.status).toBe(201);
    const documentId = created.payload.document.id;

    const blocked = await call(`/documents/${documentId}`, { cookie: otherCookie });
    expect(blocked.status).toBe(404);

    const shared = await call(`/documents/${documentId}/shares`, {
      method: 'POST',
      body: { email: `collab-${stamp}@test.dev`, role: 'editor' },
      cookie: ownerCookie,
    });
    expect(shared.status).toBe(201);

    const visible = await call(`/documents/${documentId}`, { cookie: otherCookie });
    expect(visible.status).toBe(200);
    expect(visible.payload.document.role).toBe('editor');

    const edited = await call(`/documents/${documentId}`, {
      method: 'PATCH',
      body: { content_html: '<h1>Edited by a collaborator</h1>' },
      cookie: otherCookie,
    });
    expect(edited.status).toBe(200);
    expect(edited.payload.document.content_html).toContain('Edited by a collaborator');

    const demoted = await call(`/documents/${documentId}/shares`, {
      method: 'POST',
      body: { email: `collab-${stamp}@test.dev`, role: 'viewer' },
      cookie: ownerCookie,
    });
    expect(demoted.status).toBe(201);

    const forbidden = await call(`/documents/${documentId}`, {
      method: 'PATCH',
      body: { content_html: '<p>should not save</p>' },
      cookie: otherCookie,
    });
    expect(forbidden.status).toBe(403);
  });

  it('sanitizes stored content, keeps versions and accepts comments', async () => {
    const ownerCookie = await signup('Sanitize Owner', `sanitize-${stamp}@test.dev`);
    const created = await call('/documents', { method: 'POST', body: {}, cookie: ownerCookie });
    const documentId = created.payload.document.id;

    const saved = await call(`/documents/${documentId}`, {
      method: 'PATCH',
      body: { title: 'Sanitize check', content_html: '<p>safe</p><script>alert(1)</script>' },
      cookie: ownerCookie,
    });
    expect(saved.status).toBe(200);
    expect(saved.payload.document.content_html).not.toContain('script');

    const versions = await call(`/documents/${documentId}/versions`, { cookie: ownerCookie });
    expect(versions.status).toBe(200);
    expect(versions.payload.versions.length).toBeGreaterThan(0);

    const comment = await call(`/documents/${documentId}/comments`, {
      method: 'POST',
      body: { body: 'First note' },
      cookie: ownerCookie,
    });
    expect(comment.status).toBe(201);

    const emptyComment = await call(`/documents/${documentId}/comments`, { method: 'POST', body: { body: '  ' }, cookie: ownerCookie });
    expect(emptyComment.status).toBe(400);
  });

  it('rejects a bad signup with field errors and blocks unauthenticated access', async () => {
    const bad = await call('/auth/signup', { method: 'POST', body: { name: 'A', email: 'not-an-email', password: 'short' } });
    expect(bad.status).toBe(400);
    expect(bad.payload.error.fields.email).toBeTruthy();
    expect(bad.payload.error.fields.password).toBeTruthy();

    const anonymous = await call('/documents');
    expect(anonymous.status).toBe(401);
  });

  it('imports a Markdown file into a new editable document', async () => {
    const ownerCookie = await signup('Import Owner', `import-${stamp}@test.dev`);
    const imported = await call('/import', {
      method: 'POST',
      raw: Buffer.from('# Imported heading\n\nBody text'),
      headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent('imported.md') },
      cookie: ownerCookie,
    });
    expect(imported.status).toBe(201);
    expect(imported.payload.document.title).toBe('imported');

    const opened = await call(`/documents/${imported.payload.document.id}`, { cookie: ownerCookie });
    expect(opened.payload.document.content_html).toContain('<h1>Imported heading</h1>');
  });
});
