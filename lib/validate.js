'use strict';
const { badRequest } = require('./errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validateSignup(body) {
  const fields = {};
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === 'string' ? body.password : '';

  if (name.length < 2) fields.name = 'Enter your name (at least 2 characters).';
  if (name.length > 80) fields.name = 'Name must be 80 characters or fewer.';
  if (!EMAIL_RE.test(email)) fields.email = 'Enter a valid email address.';
  if (email.length > 254) fields.email = 'That email address is too long.';
  if (password.length < 8) fields.password = 'Password must be at least 8 characters.';
  if (password.length > 200) fields.password = 'Password must be 200 characters or fewer.';

  if (Object.keys(fields).length) throw badRequest('Please fix the highlighted fields.', fields);
  return { name, email, password };
}

function validateLogin(body) {
  const fields = {};
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email) fields.email = 'Enter your email address.';
  if (!password) fields.password = 'Enter your password.';
  if (Object.keys(fields).length) throw badRequest('Please fix the highlighted fields.', fields);
  return { email, password };
}

function validateTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title) throw badRequest('A document title cannot be empty.', { title: 'Title cannot be empty.' });
  if (title.length > 200) throw badRequest('Title is too long.', { title: 'Keep the title under 200 characters.' });
  return title;
}

function validateRole(value) {
  if (value !== 'editor' && value !== 'viewer') {
    throw badRequest('Choose a valid permission: "editor" or "viewer".', { role: 'Role must be editor or viewer.' });
  }
  return value;
}

function validateComment(value) {
  const body = typeof value === 'string' ? value.trim() : '';
  if (!body) throw badRequest('A comment cannot be empty.', { body: 'Write something first.' });
  if (body.length > 2000) throw badRequest('Comment is too long.', { body: 'Keep comments under 2000 characters.' });
  return body;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value) => typeof value === 'string' && UUID_RE.test(value);

module.exports = { validateSignup, validateLogin, validateTitle, validateRole, validateComment, normalizeEmail, isUuid, EMAIL_RE };
