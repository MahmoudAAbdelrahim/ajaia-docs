import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { importFile, textToHtml } = require('../lib/import.js');

describe('textToHtml', () => {
  it('turns blank-line separated blocks into paragraphs', () => {
    expect(textToHtml('first block\n\nsecond block')).toBe('<p>first block</p><p>second block</p>');
  });

  it('escapes markup in plain text files', () => {
    expect(textToHtml('<script>alert(1)</script>')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  });

  it('keeps single newlines as line breaks', () => {
    expect(textToHtml('line one\nline two')).toBe('<p>line one<br>line two</p>');
  });
});

describe('importFile', () => {
  it('converts Markdown into editor HTML and derives the title from the file name', async () => {
    const result = await importFile('notes.md', Buffer.from('# Heading\n\nSome **bold** text.'));
    expect(result.title).toBe('notes');
    expect(result.html).toContain('<h1>Heading</h1>');
    expect(result.html).toContain('<strong>bold</strong>');
  });

  it('imports a plain text file', async () => {
    const result = await importFile('readme.txt', Buffer.from('hello\n\nworld'));
    expect(result.html).toBe('<p>hello</p><p>world</p>');
  });

  it('rejects unsupported file types with a helpful message', async () => {
    await expect(importFile('photo.png', Buffer.from('x'))).rejects.toThrow(/Unsupported file type/);
  });

  it('rejects an empty file', async () => {
    await expect(importFile('empty.txt', Buffer.alloc(0))).rejects.toThrow(/empty/i);
  });

  it('rejects a file whose text is only markup', async () => {
    await expect(importFile('blank.md', Buffer.from('<div></div>'))).rejects.toThrow(/no readable text/i);
  });
});
