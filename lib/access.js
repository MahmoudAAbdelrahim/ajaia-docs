'use strict';
const { q } = require('./db');
const { isUuid } = require('./validate');
const { notFound } = require('./errors');

const ROLE_RANK = { viewer: 1, editor: 2, owner: 3 };

/**
 * Resolve what a user may do with a document.
 * Returns { document, role } where role is 'owner' | 'editor' | 'viewer', or throws 404
 * (a document the user cannot see is reported as not found, so ids are not enumerable).
 */
async function getDocumentAccess(documentId, userId) {
  if (!isUuid(documentId) || !isUuid(userId)) throw notFound('Document not found.');
  const { rows } = await q(
    `SELECT d.id, d.title, d.content_html, d.created_at, d.updated_at, d.owner_id,
            u.name AS owner_name, u.email AS owner_email
       FROM documents d
       JOIN users u ON u.id = d.owner_id
      WHERE d.id = $1`,
    [documentId]
  );
  const document = rows[0];
  if (!document) throw notFound('Document not found.');
  if (document.owner_id === userId) return { document, role: 'owner' };

  const share = await q('SELECT role FROM document_shares WHERE document_id = $1 AND user_id = $2', [documentId, userId]);
  if (!share.rowCount) throw notFound('Document not found.');
  return { document, role: share.rows[0].role };
}

const canEdit = (role) => ROLE_RANK[role] >= ROLE_RANK.editor;
const canManage = (role) => role === 'owner';

function publicDocument(document, role) {
  return {
    id: document.id,
    title: document.title,
    content_html: document.content_html,
    created_at: document.created_at,
    updated_at: document.updated_at,
    role,
    owner: { name: document.owner_name, email: document.owner_email },
  };
}

module.exports = { getDocumentAccess, canEdit, canManage, publicDocument, ROLE_RANK };
