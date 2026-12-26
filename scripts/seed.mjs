// Creates the two demo accounts used in the README and one shared sample document.
// Safe to run more than once: existing accounts are left alone.
import { Client } from 'pg';
import { loadEnv } from './env.mjs';
import { hashPassword } from '../lib/auth.js';

loadEnv();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}
if (!process.env.AUTH_SECRET) {
  process.env.AUTH_SECRET = 'seed-only-placeholder-secret-value';
}

const USERS = [
  { name: 'Maya Hassan', email: 'maya@ajaia.dev', password: 'demo1234' },
  { name: 'Omar Khaled', email: 'omar@ajaia.dev', password: 'demo1234' },
];

const SAMPLE = `<h1>Product launch checklist</h1>
<p>This document is shared with <strong>Omar</strong> as an editor so sharing can be tested straight away.</p>
<h2>Before launch</h2>
<ul>
  <li>Freeze the API contract</li>
  <li>Write the migration notes</li>
  <li>Run the load test on the staging database</li>
</ul>
<h2>Launch day</h2>
<ol>
  <li>Deploy behind the feature flag</li>
  <li>Watch error rates for an hour</li>
  <li>Enable for 10% of traffic, then everyone</li>
</ol>
<blockquote>Anything that can be undone in one click ships first.</blockquote>
<h2>Open questions</h2>
<p>Do we keep the old export format for one release? <em>Answer in the comments.</em></p>`;

const client = new Client({ connectionString, ssl: /localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: false } });

try {
  await client.connect();
  const ids = {};
  for (const user of USERS) {
    const existing = await client.query('SELECT id FROM users WHERE lower(email) = $1', [user.email]);
    if (existing.rowCount) {
      ids[user.email] = existing.rows[0].id;
      console.log(`User ${user.email} already exists.`);
      continue;
    }
    const { rows } = await client.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
      [user.name, user.email, hashPassword(user.password)]
    );
    ids[user.email] = rows[0].id;
    console.log(`Created ${user.email}.`);
  }

  const owner = ids['maya@ajaia.dev'];
  const collaborator = ids['omar@ajaia.dev'];

  const sample = await client.query('SELECT id FROM documents WHERE owner_id = $1 AND title = $2', [owner, 'Product launch checklist']);
  let documentId = sample.rows[0]?.id;
  if (!documentId) {
    const { rows } = await client.query(
      'INSERT INTO documents (owner_id, title, content_html) VALUES ($1, $2, $3) RETURNING id',
      [owner, 'Product launch checklist', SAMPLE]
    );
    documentId = rows[0].id;
    console.log('Created the sample document.');
  }

  await client.query(
    `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, 'editor')
     ON CONFLICT (document_id, user_id) DO NOTHING`,
    [documentId, collaborator]
  );
  await client.query(
    'INSERT INTO document_versions (document_id, title, content_html, saved_by) VALUES ($1, $2, $3, $4)',
    [documentId, 'Product launch checklist', SAMPLE, owner]
  );
  console.log('Seed complete. Sign in as maya@ajaia.dev / demo1234 or omar@ajaia.dev / demo1234.');
} catch (error) {
  console.error('Seed failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
