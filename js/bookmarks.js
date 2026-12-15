/* Chrome's "Export bookmarks" file is the old Netscape format: nested DL lists,
   H3 for a folder, and A for a link. These two functions read and write that
   file without a library so import and export can be tested in plain Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenBookmarks = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function decode(text) {
    return String(text || '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#0*39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
      .trim();
  }

  function encode(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function attr(source, name) {
    const re = new RegExp(name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i');
    const match = String(source || '').match(re);
    if (!match) return '';
    return decode(match[2] != null ? match[2] : match[3]);
  }

  function parseBookmarkHtml(html) {
    const items = [];
    const stack = [];
    let pending = null;
    const re = /<DL\b[^>]*>|<\/DL\s*>|<H3\b[^>]*>([\s\S]*?)<\/H3\s*>|<A\b([^>]*)>([\s\S]*?)<\/A\s*>/gi;
    let match;
    while ((match = re.exec(String(html || '')))) {
      const tag = match[0];
      if (/^<H3/i.test(tag)) {
        pending = decode(match[1].replace(/<[^>]+>/g, ''));
      } else if (/^<DL/i.test(tag)) {
        if (pending !== null) {
          stack.push(pending);
          pending = null;
        }
      } else if (/^<\/DL/i.test(tag)) {
        if (stack.length) stack.pop();
        pending = null;
      } else if (/^<A/i.test(tag)) {
        const url = attr(match[2], 'href');
        if (!/^https?:\/\//i.test(url)) continue;
        const title = decode(match[3].replace(/<[^>]+>/g, '')) || url;
        items.push({
          title,
          url,
          folder: stack.filter(Boolean).join(' / ')
        });
      }
    }
    return items;
  }

  function exportBookmarkHtml(bookmarks) {
    const loose = [];
    const folders = new Map();
    (bookmarks || []).forEach((item) => {
      const folder = (item.folder || '').trim();
      if (!folder) loose.push(item);
      else {
        if (!folders.has(folder)) folders.set(folder, []);
        folders.get(folder).push(item);
      }
    });
    const link = (item) =>
      '        <DT><A HREF="' + encode(item.url) + '">' + encode(item.title || item.url) + '</A>\n';
    let body = '';
    loose.forEach((item) => { body += link(item); });
    folders.forEach((items, folder) => {
      body += '        <DT><H3>' + encode(folder) + '</H3>\n        <DL><p>\n';
      items.forEach((item) => { body += link(item); });
      body += '        </DL><p>\n';
    });
    return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n' +
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n' +
      '<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n' +
      body +
      '</DL><p>\n';
  }

  return { parseBookmarkHtml, exportBookmarkHtml, decode, encode };
});
