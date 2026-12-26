import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { htmlToMarkdown } = require('../lib/markdown.js');

describe('htmlToMarkdown', () => {
  it('converts headings, lists and inline marks', () => {
    const markdown = htmlToMarkdown('<h1>Title</h1><p><strong>bold</strong> and <em>italic</em></p><ul><li>one</li><li>two</li></ul>');
    expect(markdown).toContain('# Title');
    expect(markdown).toContain('**bold**');
    expect(markdown).toContain('_italic_');
    expect(markdown).toContain('- one');
  });

  it('turns links into markdown links', () => {
    expect(htmlToMarkdown('<p><a href="https://example.com">site</a></p>')).toContain('[site](https://example.com)');
  });
});
