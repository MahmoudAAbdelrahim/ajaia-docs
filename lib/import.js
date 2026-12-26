'use strict';
const path = require('path');
const { marked } = require('marked');
const mammoth = require('mammoth');
const { cleanHtml, plainTextFromHtml } = require('./sanitize');
const { badRequest } = require('./errors');

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const SUPPORTED = ['txt', 'md', 'markdown', 'docx'];

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function textToHtml(text) {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\r?\n/g, '<br>')}</p>`)
    .join('');
}

/**
 * Turn an uploaded file into { title, html }. Supports plain text, Markdown and .docx.
 * Anything else is rejected with a message that tells the user what to upload instead.
 */
async function importFile(filename, buffer) {
  const safeName = path.basename(String(filename || 'upload')).replace(/[\u0000-\u001f]/g, '');
  const ext = safeName.includes('.') ? safeName.split('.').pop().toLowerCase() : '';
  const baseTitle = safeName.replace(/\.[^.]+$/, '').trim() || 'Imported document';

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw badRequest('The uploaded file is empty.');
  if (buffer.length > MAX_BYTES) throw badRequest('That file is larger than the 5 MB import limit.');
  if (!SUPPORTED.includes(ext)) {
    throw badRequest(`Unsupported file type ".${ext || 'unknown'}". Upload a .txt, .md or .docx file.`);
  }

  let html = '';
  if (ext === 'docx') {
    const result = await mammoth.convertToHtml({ buffer });
    html = result.value;
  } else if (ext === 'md' || ext === 'markdown') {
    html = marked.parse(buffer.toString('utf8'), { async: false });
  } else {
    html = textToHtml(buffer.toString('utf8'));
  }

  const cleaned = cleanHtml(html);
  if (!plainTextFromHtml(cleaned)) throw badRequest('That file has no readable text to import.');

  return { title: baseTitle.slice(0, 120), html: cleaned };
}

module.exports = { importFile, textToHtml, escapeHtml, MAX_BYTES, SUPPORTED };
