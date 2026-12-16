const test = require('node:test');
const assert = require('node:assert/strict');
const { hint, classifyFrame, frameUrl } = require('../js/embed.js');
const visual = require('../js/visual.js');
const { isAdUrl } = require('../js/adfilter.js');
const { selectionToPixels, containRect } = require('../js/crop.js');

function frame(src, href, throws) {
  return {
    src,
    getAttribute() { return src; },
    contentWindow: {
      get location() {
        if (throws) {
          const error = new Error('blocked');
          error.name = 'SecurityError';
          throw error;
        }
        return { href };
      }
    }
  };
}

test('known hosts are hints, not a proxy list', () => {
  assert.equal(hint('https://en.wikipedia.org/wiki/Cat'), 'likely');
  assert.equal(hint('https://docs.python.org/3/'), 'likely');
  assert.equal(hint('https://www.google.com/search?q=cats'), 'blocked');
  assert.equal(hint('https://www.bing.com/search?q=cats'), 'likely');
  assert.equal(hint('https://www.bing.com/images/search?q=cats'), 'likely');
  assert.equal(hint('https://www.bing.com/'), 'blocked');
  assert.equal(hint('https://www.bing.com/maps?q=paris'), 'blocked');
  assert.equal(hint('https://cn.bing.com/search?q=cats'), 'blocked');
  assert.equal(hint('https://www.youtube.com/embed/abc'), 'likely');
  assert.equal(hint('https://www.youtube.com/results?search_query=cats'), 'blocked');
  assert.equal(hint('https://www.desmos.com/calculator'), 'likely');
  assert.equal(hint('https://example.org/page'), 'unknown');
  assert.equal(frameUrl('https://youtu.be/abc123'), 'https://www.youtube.com/embed/abc123');
  assert.equal(frameUrl('https://www.youtube.com/watch?v=abc123'), 'https://www.youtube.com/embed/abc123');
  assert.equal(frameUrl('https://www.youtube.com/shorts/abc123'), 'https://www.youtube.com/embed/abc123');
  assert.equal(frameUrl('https://www.bing.com/search?q=cats'), 'https://www.bing.com/search?q=cats');
});

test('a readable about:blank after load means the frame was refused', () => {
  assert.equal(classifyFrame(frame('https://example.com/', 'about:blank', false), true), 'refused');
  assert.equal(classifyFrame(frame('https://example.com/', 'about:blank', false), false), 'pending');
  assert.equal(classifyFrame(frame('https://example.com/', 'https://example.com/', false), true), 'embedded');
  assert.equal(classifyFrame(frame('https://example.com/', '', true), true, 'http://127.0.0.1:9'), 'embedded');
  assert.equal(classifyFrame(frame('http://127.0.0.1:9/fixture/deny', '', true), true, 'http://127.0.0.1:9'), 'refused');
  assert.equal(classifyFrame(frame('http://127.0.0.1:9/fixture/deny', '', true), false, 'http://127.0.0.1:9'), 'pending');
});

test('visual search URLs are the official hosts only', () => {
  assert.equal(visual.LENS_UPLOAD, 'https://lens.google.com/upload');
  assert.match(visual.lensUrlForImage('https://example.com/a.png'), /^https:\/\/lens\.google\.com\/uploadbyurl\?url=/);
  assert.match(visual.bingUrlForImage('https://example.com/a.png'), /^https:\/\/www\.bing\.com\/images\/search\?view=detailv2&iss=sbi&q=imgurl:/);
  assert.equal(visual.BING_UPLOAD, 'https://www.bing.com/images/search?view=detailv2&iss=sbiupload');
  assert.match(visual.unreachableMessage('lens'), /Google Lens couldn't be reached/);
  assert.match(visual.unreachableMessage('bing'), /Bing couldn't be reached/);
  const combined = JSON.stringify(visual);
  assert.equal(combined.includes('ultraviolet'), false);
  assert.equal(combined.includes('proxy'), false);
});

test('ad hosts match subdomains only', () => {
  assert.equal(isAdUrl('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'), true);
  assert.equal(isAdUrl('https://en.wikipedia.org/wiki/Advertising'), false);
});

test('crop math maps a centered box back to pixels', () => {
  const display = containRect(400, 200, 400, 200);
  assert.equal(display.w, 400);
  assert.equal(display.h, 200);
  const pixels = selectionToPixels(
    { x: display.x + 100, y: display.y + 50, w: 200, h: 100 },
    display,
    400,
    200
  );
  assert.deepEqual(pixels, { x: 100, y: 50, w: 200, h: 100 });
});
