import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = path.join(root, 'docs', 'screenshots');
fs.mkdirSync(shots, { recursive: true });

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.xml': 'application/opensearchdescription+xml',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip'
};

function serve(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/fixture/ok') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><title>ok</title><h1 id="mark">EMBED_OK</h1>');
    return;
  }
  if (url.pathname === '/fixture/deny') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Frame-Options': 'DENY'
    });
    res.end('<!doctype html><h1 id="secret">SECRET</h1>');
    return;
  }
  if (url.pathname === '/fixture/csp') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "script-src 'self'"
    });
    res.end('<!doctype html><title>csp</title><p id="csp-page">CSP page</p><img id="photo" alt="photo" src="/favicon.svg">');
    return;
  }
  if (url.pathname === '/fixture/photo') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><title>photo</title><img id="photo" alt="photo" src="/favicon.svg"><p>Bookmarklet target</p>');
    return;
  }
  let filePath = decodeURIComponent(url.pathname);
  if (filePath.endsWith('/')) filePath += 'index.html';
  const abs = path.join(root, filePath);
  if (!abs.startsWith(root) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(abs)] || 'application/octet-stream' });
  fs.createReadStream(abs).pipe(res);
}

const server = http.createServer(serve);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const origin = `http://127.0.0.1:${port}`;
const failures = [];

function check(name, cond, detail) {
  if (!cond) failures.push(name + (detail ? ': ' + detail : ''));
  else console.log('ok', name);
}

const browser = await chromium.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu']
});

const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
await page.addInitScript(() => {
  if (!localStorage.getItem('lumen.settings')) {
    localStorage.setItem('lumen.settings', JSON.stringify({
      theme: 'dark',
      accent: '#a6d49a',
      engine: 'google',
      provider: 'bing',
      visual: 3,
      hideAdLinks: true,
      bgColor: ''
    }));
  }
  if (!localStorage.getItem('lumen.bookmarks')) {
    localStorage.setItem('lumen.bookmarks', JSON.stringify([
      { id: 'b1', title: 'Python docs', url: 'https://docs.python.org/3/', folder: 'School', created: 1 },
      { id: 'b2', title: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page', folder: '', created: 2 }
    ]));
  }
});

await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
await page.evaluate(() => {
  localStorage.setItem('lumen.history', JSON.stringify([
    { id: 'h1', kind: 'search', title: 'how iframes work', url: 'https://www.google.com/search?q=how%20iframes%20work', query: 'how iframes work', at: Date.now() }
  ]));
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lens-panel h1');
check('home title', (await page.locator('#lens-title').textContent()) === 'Look up a picture');
check('bookmark visible', await page.getByRole('button', { name: 'Python docs' }).count() > 0);
await page.screenshot({ path: path.join(shots, 'home-dark.png') });
const overflow1366 = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
check('no horizontal overflow at 1366', !overflow1366);
await page.setViewportSize({ width: 1280, height: 800 });
await page.screenshot({ path: path.join(shots, 'home-dark-1280.png') });
const overflow1280 = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
check('no horizontal overflow at 1280', !overflow1280);
await page.setViewportSize({ width: 1366, height: 768 });

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem('lumen.settings'));
  settings.theme = 'light';
  localStorage.setItem('lumen.settings', JSON.stringify(settings));
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lens-panel');
const theme = await page.evaluate(() => document.documentElement.dataset.theme);
check('light theme', theme === 'light', theme);
await page.screenshot({ path: path.join(shots, 'home-light.png') });

await page.getByRole('button', { name: 'See all' }).first().click();
await page.waitForSelector('#bookmark-list .row');
await page.screenshot({ path: path.join(shots, 'bookmarks-light.png') });

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem('lumen.settings'));
  settings.theme = 'dark';
  localStorage.setItem('lumen.settings', JSON.stringify(settings));
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.locator('#address').fill(origin + '/fixture/ok');
await page.locator('#address').press('Enter');
await page.waitForSelector('iframe');
const embeddedText = await page.frameLocator('#frame-host iframe').locator('#mark').textContent({ timeout: 8000 }).catch((err) => err.message);
check('embed allowed page', embeddedText === 'EMBED_OK', String(embeddedText));
const chipOk = await page.locator('#embed-chip').textContent();
check('embed chip', chipOk === 'In this page', chipOk);

await page.locator('#address').fill(origin + '/fixture/deny');
await page.locator('#address').press('Enter');
await page.waitForFunction(() => {
  const chip = document.querySelector('#embed-chip');
  return chip && /Not embeddable|Chrome tab|Checking/.test(chip.textContent || '');
});
await page.waitForFunction(() => {
  const chip = document.querySelector('#embed-chip');
  return chip && chip.textContent !== 'Checking…';
}, null, { timeout: 10000 });
const chipDeny = await page.locator('#embed-chip').textContent();
const fallback = await page.locator('.fallback-card h2').textContent().catch(() => '');
check('deny is not treated as embedded', chipDeny !== 'In this page', chipDeny + ' / ' + fallback);
const secretCount = await page.frameLocator('#frame-host iframe').locator('#secret').count().catch(() => 0);
check('denied body is not visible', secretCount === 0, String(secretCount));

const popupPromise = page.waitForEvent('popup', { timeout: 4000 }).catch(() => null);
await page.locator('#address').fill('cats');
await page.locator('#address').press('Enter');
const popup = await popupPromise;
check('typed search does not open chrome', !popup, popup ? popup.url() : '');
if (popup) await popup.close().catch(() => {});
await page.waitForFunction(() => {
  const chip = document.querySelector('#embed-chip');
  return chip && chip.textContent === 'In this page';
}, null, { timeout: 15000 });
const typedFrame = page.frames().find((frame) => frame !== page.mainFrame() && /bing\.com\/search\?q=cats/.test(frame.url()));
check('typed search stays on bing', !!typedFrame, page.frames().map((frame) => frame.url()).join(' '));

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem('lumen.settings') || '{}');
  settings.engine = 'google';
  settings.enginesStay = 1;
  localStorage.setItem('lumen.settings', JSON.stringify(settings));
});
await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
const googlePopupPromise = page.waitForEvent('popup', { timeout: 8000 }).catch(() => null);
await page.locator('#address').fill('dogs');
await page.locator('#address').press('Enter');
const googlePopup = await googlePopupPromise;
check('google search opens a chrome tab', !!googlePopup, googlePopup ? googlePopup.url() : 'no popup');
if (googlePopup) await googlePopup.close().catch(() => {});

const bingPopups = [];
const onBingPopup = (popup) => { bingPopups.push(popup.url()); };
page.on('popup', onBingPopup);
await page.locator('#address').fill('https://www.bing.com/search?q=cats');
await page.locator('#address').press('Enter');
await page.waitForFunction(() => {
  const chip = document.querySelector('#embed-chip');
  return chip && chip.textContent === 'In this page';
}, null, { timeout: 15000 });
const bingFrame = page.frames().find((frame) => /bing\.com\/search/.test(frame.url()));
check('bing search stays in this tab', !!bingFrame, page.frames().map((frame) => frame.url()).join(' '));
check('bing search does not open chrome', bingPopups.length === 0, bingPopups.join(' '));
page.off('popup', onBingPopup);

await page.goto(origin + '/?q=example.com', { waitUntil: 'domcontentloaded' });
check('q= domain redirects', page.url().startsWith('https://example.com'), page.url());

await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
await page.evaluate(() => { document.cookie = 'lumen_private=1; Path=/'; localStorage.setItem('lumen.history', '[]'); });
await page.goto(origin + '/?q=private-query-should-not-save', { waitUntil: 'domcontentloaded' });
await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
const saved = await page.evaluate(() => localStorage.getItem('lumen.history'));
check('private query is not stored', saved === '[]' || saved === null, saved);

await page.evaluate(() => { document.cookie = 'lumen_private=; Path=/; Max-Age=0'; });
const bm = fs.readFileSync(path.join(root, 'bookmarklet/lens.js'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .trim();
await page.goto(origin + '/fixture/photo', { waitUntil: 'domcontentloaded' });
await page.evaluate((code) => {
  window.__opened = [];
  window.open = (url) => { window.__opened.push(String(url)); return { close() {} }; };
  const link = document.createElement('a');
  link.id = 'bm';
  link.href = 'javascript:' + code;
  link.textContent = 'Lens';
  document.body.appendChild(link);
}, bm);
await page.click('#bm');
await page.waitForSelector('#lumen-lens-root');
check('bookmarklet overlay', await page.locator('#lumen-lens-root').count() === 1);
await page.locator('#lumen-lens-root button', { hasText: 'Click an image' }).click();
await page.locator('#photo').click();
await page.waitForFunction(() => window.__opened && window.__opened.length > 0, null, { timeout: 8000 });
const opened = await page.evaluate(() => window.__opened);
check('bookmarklet image uses Bing imgurl', /bing\.com\/images\/search\?view=detailv2&iss=sbi&q=imgurl:/.test(opened[0] || ''), opened[0]);
await page.locator('#lumen-lens-root button', { hasText: 'Lens' }).click();
await page.evaluate(() => { window.__opened = []; });
await page.locator('#photo').click();
await page.waitForFunction(() => window.__opened && window.__opened.length > 0, null, { timeout: 8000 });
const lensOpened = await page.evaluate(() => window.__opened);
check('bookmarklet image uses uploadbyurl', /lens\.google\.com\/uploadbyurl\?url=/.test(lensOpened[0] || ''), lensOpened[0]);

await page.goto(origin + '/fixture/csp', { waitUntil: 'domcontentloaded' });
await page.evaluate((code) => {
  const link = document.createElement('a');
  link.id = 'bm-csp';
  link.href = 'javascript:' + code;
  link.textContent = 'Lens';
  document.body.appendChild(link);
}, bm);
await page.click('#bm-csp');
const cspOverlay = await page.locator('#lumen-lens-root').count();
console.log('csp bookmarklet overlay count', cspOverlay);

await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
const popups = [];
page.on('popup', (popup) => { popups.push(popup.url()); });
const stayed = page.url();
await page.locator('#file-input').setInputFiles({
  name: 'eiffel.jpg',
  mimeType: 'image/jpeg',
  buffer: fs.readFileSync('/tmp/eiffel.jpg')
});
await page.waitForFunction(() => {
  const frame = document.getElementById('visual-frame');
  const status = document.querySelector('#lens-status');
  return (frame && !frame.hidden) || /couldn't be reached/i.test((status && status.textContent) || '');
}, null, { timeout: 15000 });
const status = await page.locator('#lens-status').textContent();
console.log('status', status, 'page', page.url());
if (/couldn't be reached/i.test(status || '')) {
  check('bing reachable from the page', false, status);
} else {
  const frame = page.frame({ name: 'lumen-results' });
  await frame.waitForURL(/bcid=|bing\.com\/search/, { timeout: 20000 });
  console.log('matches', frame.url());
  check('matches stay on this page', page.url() === stayed, page.url());
  check('no extra tab', popups.length === 0, popups.join(' '));
  check('bing accepted the picture', /bcid=/.test(frame.url()), frame.url());
  check('answer starts on', (await page.locator('#answer-toggle').getAttribute('aria-pressed')) === 'true');
  check('answer note is visible', await page.locator('#answer-note').isVisible());
  await frame.waitForFunction(() => /Overview|Eiffel|Visual Matches/i.test(document.body.innerText), null, { timeout: 15000 });
  check('written answer is in the matches', true);
  await page.locator('#answer-toggle').click();
  check('answer can turn off', (await page.locator('#answer-toggle').getAttribute('aria-pressed')) === 'false');
  check('answer note hides', await page.locator('#answer-note').isHidden());
  check('turning answer off stays on this page', page.url() === stayed, page.url());
  await page.locator('#answer-toggle').click();
  await page.setViewportSize({ width: 1366, height: 768 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
  check('no horizontal overflow with matches', !overflow);
  const history = await page.evaluate(() => localStorage.getItem('lumen.history') || '');
  check('picture search is remembered', history.includes('Picture search'), history.slice(0, 180));
  await page.locator('#crop-current').click();
  await page.waitForSelector('#crop:not([hidden])');
  await page.locator('#crop-all').click();
  await page.waitForFunction(() => document.querySelector('#crop').hidden);
  const afterCrop = page.url();
  check('crop stays on this page', afterCrop.startsWith(origin), afterCrop);
  await page.locator('#preview-clear').click();
  const frameHidden = await page.locator('#visual-frame').isHidden();
  check('clear hides matches', frameHidden);
  const beforePrivate = await page.evaluate(() => localStorage.getItem('lumen.history'));
  await page.locator('#private-btn').click();
  await page.locator('#file-input').setInputFiles({
    name: 'eiffel.jpg',
    mimeType: 'image/jpeg',
    buffer: fs.readFileSync('/tmp/eiffel.jpg')
  });
  await page.waitForFunction(() => {
    const frame = document.getElementById('visual-frame');
    return frame && !frame.hidden;
  }, null, { timeout: 15000 });
  const afterPrivate = await page.evaluate(() => localStorage.getItem('lumen.history'));
  check('private picture is not saved', beforePrivate === afterPrivate, afterPrivate);
  await page.locator('#private-btn').click();
  await page.locator('#preview-clear').click();
  await page.locator('[data-open="bookmarks"]').click();
  await page.waitForFunction(() => !document.querySelector('#view-bookmarks').hidden);
  check('bookmarks page opens', await page.locator('#bookmark-list').count() > 0);
  await page.locator('#setup-link').click();
  await page.waitForSelector('#site-search-url');
  const copied = await page.locator('#site-search-url').textContent();
  check('setup explains picture search', (await page.locator('#view-setup').innerText()).includes('Look up a picture'));
  check('site search string', /\/\?q=%s$/.test(copied || ''), copied);
}

await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
const problems = [
  ['algebra.jpg', 'x = 5'],
  ['arith.jpg', '1728'],
  ['fraction.jpg', '23/20'],
  ['quadratic.jpg', 'x = 2 or x = 3'],
  ['system.jpg', 'x = 7, y = 3'],
  ['area.jpg', '60'],
  ['triangle.jpg', '10']
];
for (const [file, expect] of problems) {
  await page.locator('#file-input').setInputFiles({
    name: file,
    mimeType: 'image/jpeg',
    buffer: fs.readFileSync(path.join(root, 'tests', 'fixtures', file))
  });
  const value = page.locator('#worked-value');
  await value.waitFor({ state: 'visible', timeout: 40000 });
  await page.waitForFunction((expected) => {
    const node = document.querySelector('#worked-value');
    return node && node.textContent.trim() === expected;
  }, expect, { timeout: 40000 });
  check('worked ' + file, (await value.textContent()).trim() === expect, await value.textContent());
  await page.screenshot({ path: path.join(shots, 'answer-' + file.replace('.jpg', '') + '.png') });
}
await page.waitForFunction(() => document.querySelectorAll('#kept-list .kept-answer').length >= 5);
const keptText = await page.locator('#kept-list').innerText();
check('answers stack while you stay on the page', keptText.includes('x = 5') && keptText.includes('1728'), keptText.slice(0, 180));
const franceStay = page.url();
await page.locator('#file-input').setInputFiles({
  name: 'france.jpg',
  mimeType: 'image/jpeg',
  buffer: fs.readFileSync(path.join(root, 'tests', 'fixtures', 'france.jpg'))
});
await page.waitForFunction(() => {
  const node = document.querySelector('#worked-value');
  return node && /No problem to solve|Paris/.test(node.textContent || '');
}, null, { timeout: 40000 });
check('a question that is not math is not given a made-up number', (await page.locator('#worked-value').textContent()).includes('No problem'));
check('france stays on this page', page.url() === franceStay, page.url());

await page.locator('#code-btn').click();
await page.locator('#code-run').click();
await page.waitForFunction(() => document.querySelector('#code-out').textContent.includes('1,4,9') || document.querySelector('#code-out').textContent.includes('[1,4,9]') || document.querySelector('#code-out').textContent.includes('1, 4, 9'), null, { timeout: 8000 });
check('code runs in the page', /1,\s*4,\s*9/.test(await page.locator('#code-out').textContent()));

await page.locator('#blocks-btn').click();
await page.waitForFunction(() => {
  const stats = window.LumenBlocks && LumenBlocks.stats();
  return stats && stats.gl && stats.frames > 2;
}, null, { timeout: 8000 });
const blocks = await page.evaluate(() => LumenBlocks.stats());
check('blocks world draws', blocks.solid > 1000 && blocks.pixel.some((channel) => channel > 8), JSON.stringify(blocks.pixel) + ' ' + blocks.error);
await page.screenshot({ path: path.join(shots, 'blocks.png') });
const before = await page.evaluate(() => LumenBlocks.aim());
const dug = await page.evaluate(() => LumenBlocks.dig());
const after = await page.evaluate(() => LumenBlocks.aim());
check('blocks break changes the block in front', !!(dug && before && after && (before.x !== after.x || before.y !== after.y || before.z !== after.z)));
await page.locator('#blocks-close').click();
check('blocks closes', await page.locator('#blocks-layer').isHidden());

await browser.close();
server.close();
if (failures.length) {
  console.error('FAILURES');
  failures.forEach((item) => console.error(' -', item));
  process.exit(1);
}
console.log('browser checks passed');
