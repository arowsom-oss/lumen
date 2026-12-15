const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBookmarkHtml, exportBookmarkHtml } = require('../js/bookmarks.js');

const SAMPLE = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><A HREF="https://example.com/">Example</A>
  <DT><H3>School</H3>
  <DL><p>
    <DT><A HREF="https://docs.python.org/3/?utm_source=x">Python &amp; docs</A>
    <DT><H3>Nested</H3>
    <DL><p>
      <DT><A HREF="https://en.wikipedia.org/wiki/Cat">Cats</A>
    </DL><p>
  </DL><p>
</DL><p>`;

test('reads Chrome bookmark HTML, including folders', () => {
  const items = parseBookmarkHtml(SAMPLE);
  assert.equal(items.length, 3);
  assert.deepEqual(items[0], { title: 'Example', url: 'https://example.com/', folder: '' });
  assert.equal(items[1].title, 'Python & docs');
  assert.equal(items[1].folder, 'School');
  assert.equal(items[2].folder, 'School / Nested');
});

test('export then import keeps titles, urls, and folders', () => {
  const original = [
    { title: 'Example', url: 'https://example.com/', folder: '' },
    { title: 'Python', url: 'https://docs.python.org/3/', folder: 'School' }
  ];
  const again = parseBookmarkHtml(exportBookmarkHtml(original));
  assert.equal(again.length, 2);
  assert.equal(again[0].url, 'https://example.com/');
  assert.equal(again.find((item) => item.folder === 'School').title, 'Python');
});

test('ignores javascript links in a bookmark file', () => {
  const items = parseBookmarkHtml('<A HREF="javascript:alert(1)">Bad</A><A HREF="https://example.com/">Ok</A>');
  assert.equal(items.length, 1);
  assert.equal(items[0].url, 'https://example.com/');
});
