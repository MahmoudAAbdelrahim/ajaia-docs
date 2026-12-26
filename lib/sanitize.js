'use strict';
const sanitizeHtml = require('sanitize-html');

// The editor only ever produces this subset. Everything else is stripped on save,
// so a crafted request cannot store a script tag that another user's browser runs.
const OPTIONS = {
  allowedTags: [
    'p', 'br', 'div', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'strike',
    'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
    'a', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'rel', 'target'],
    span: ['style'],
    p: ['style'],
    div: ['style'],
    li: ['style'],
    th: ['style'],
    td: ['style'],
    ol: ['start'],
  },
  allowedStyles: {
    '*': {
      'text-align': [/^(left|right|center|justify)$/],
      'font-style': [/^(normal|italic)$/],
      'font-weight': [/^(normal|bold|[1-9]00)$/],
      'text-decoration': [/^(none|underline|line-through)$/],
    },
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }),
    b: 'strong',
    i: 'em',
  },
  disallowedTagsMode: 'discard',
};

function cleanHtml(html) {
  return sanitizeHtml(typeof html === 'string' ? html : '', OPTIONS);
}

function plainTextFromHtml(html) {
  const spaced = (typeof html === 'string' ? html : '')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote|pre|tr)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ');
  return sanitizeHtml(spaced, { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = { cleanHtml, plainTextFromHtml, OPTIONS };
