const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveQuery, stripTrackers, ENGINES } = require('../js/resolve.js');

test('urls and domains open directly', () => {
  assert.equal(resolveQuery('https://example.com/a', 'google').url, 'https://example.com/a');
  assert.equal(resolveQuery('example.com', 'google').url, 'https://example.com/');
  assert.equal(resolveQuery('docs.python.org/3/', 'google').kind, 'link');
  assert.equal(resolveQuery('localhost:8080/app', 'google').url, 'http://localhost:8080/app'.replace('http://', 'https://'));
});

test('plain words search the chosen engine', () => {
  const result = resolveQuery('how do iframes work', 'ddg');
  assert.equal(result.kind, 'search');
  assert.equal(result.url, ENGINES.ddg.url('how do iframes work'));
});

test('bangs pick official sites', () => {
  assert.match(resolveQuery('!yt cats', 'google').url, /^https:\/\/www\.youtube\.com\/results\?/);
  assert.match(resolveQuery('!b cats', 'google').url, /^https:\/\/www\.bing\.com\/search\?/);
  assert.match(resolveQuery('!ddg cats', 'google').url, /^https:\/\/duckduckgo\.com\/\?/);
  assert.match(resolveQuery('!lens https://example.com/a.png', 'google').url, /^https:\/\/lens\.google\.com\/uploadbyurl\?url=/);
  assert.equal(resolveQuery('!lens', 'google').url, 'https://lens.google.com/');
});

test('javascript URLs are not navigated', () => {
  const result = resolveQuery('javascript:alert(1)', 'google');
  assert.equal(result.kind, 'search');
  assert.match(result.url, /^https:\/\/www\.google\.com\/search\?/);
});

test('tracking parameters are stripped from links', () => {
  const clean = stripTrackers('https://example.com/page?id=5&utm_source=ad&fbclid=abc');
  assert.equal(clean, 'https://example.com/page?id=5');
});

test('empty input does not navigate', () => {
  assert.equal(resolveQuery('   ', 'google'), null);
});
