import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { cleanHtml, plainTextFromHtml } = require('../lib/sanitize.js');

describe('cleanHtml', () => {
  it('keeps the formatting the editor produces', () => {
    const html = '<h1>Title</h1><p><strong>bold</strong> <em>italic</em> <u>under</u></p><ul><li>one</li></ul>';
    expect(cleanHtml(html)).toBe(html);
  });

  it('removes script tags and their content', () => {
    const cleaned = cleanHtml('<p>hello</p><script>alert(1)</script>');
    expect(cleaned).not.toContain('script');
    expect(cleaned).not.toContain('alert');
  });

  it('drops event handler attributes', () => {
    const cleaned = cleanHtml('<p onclick="steal()">click</p><img src=x onerror="steal()">');
    expect(cleaned).not.toContain('onclick');
    expect(cleaned).not.toContain('onerror');
    expect(cleaned).not.toContain('<img');
  });

  it('rejects javascript: links but keeps safe ones', () => {
    const cleaned = cleanHtml('<a href="javascript:alert(1)">bad</a><a href="https://example.com">good</a>');
    expect(cleaned).not.toContain('javascript:');
    expect(cleaned).toContain('https://example.com');
    expect(cleaned).toContain('rel="noopener noreferrer"');
  });

  it('handles a non-string value without throwing', () => {
    expect(cleanHtml(null)).toBe('');
    expect(cleanHtml(undefined)).toBe('');
  });
});

describe('plainTextFromHtml', () => {
  it('produces readable text for previews', () => {
    expect(plainTextFromHtml('<h1>Hello</h1><p>world &amp; friends</p>')).toBe('Hello world & friends');
  });
});
