/* In-page viewer.
   A normal browser tab is not available to a web page, so Lumen tries an
   iframe and then asks the browser whether the document actually landed.

   Pattern used by embedding shells (and by the web-platform tests for
   frame-ancestors): if reading contentWindow.location throws, a cross-origin
   page loaded. If the read succeeds and the location is still about:blank
   after the load event, Chrome substituted an empty document because
   X-Frame-Options or CSP frame-ancestors refused the frame.

   There is no proxy behind this. Sites that refuse the frame are opened in
   a real Chrome tab instead. Chrome's blocked-frame page looks the same to
   this page as a site that loaded, so hosts that are known to refuse are
   opened in Chrome without a blank wait. Checked December 2026: Bing search,
   images, news, videos, and shopping stay in the frame. Bing's homepage and
   maps do not. Google, DuckDuckGo, Ecosia, Brave, and YouTube's own site do
   not. YouTube's /embed/ player does. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenEmbed = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const BLOCKED = [
    'google.com',
    'youtube.com',
    'youtu.be',
    'gstatic.com',
    'googleusercontent.com',
    'microsoft.com',
    'office.com',
    'live.com',
    'facebook.com',
    'instagram.com',
    'fb.com',
    'twitter.com',
    'x.com',
    'reddit.com',
    'github.com',
    'linkedin.com',
    'netflix.com',
    'tiktok.com',
    'developer.mozilla.org',
    'news.ycombinator.com',
    'openai.com',
    'chatgpt.com',
    'duckduckgo.com',
    'ecosia.org',
    'search.brave.com',
    'brave.com'
  ];

  const EMBEDDABLE = [
    { name: 'Wikipedia', host: 'wikipedia.org', url: 'https://en.wikipedia.org/wiki/Main_Page', home: true },
    { name: 'Wikipedia mobile', host: 'wikipedia.org', url: 'https://en.m.wikipedia.org/wiki/Main_Page' },
    { name: 'Wiktionary', host: 'wiktionary.org', url: 'https://en.wiktionary.org/wiki/Wiktionary:Main_Page' },
    { name: 'Python docs', host: 'docs.python.org', url: 'https://docs.python.org/3/' },
    { name: 'Node.js docs', host: 'nodejs.org', url: 'https://nodejs.org/en/docs' },
    { name: 'React docs', host: 'react.dev', url: 'https://react.dev/' },
    { name: 'Tailwind docs', host: 'tailwindcss.com', url: 'https://tailwindcss.com/docs' },
    { name: 'Rust book', host: 'doc.rust-lang.org', url: 'https://doc.rust-lang.org/book/' },
    { name: 'Three.js docs', host: 'threejs.org', url: 'https://threejs.org/docs/' },
    { name: 'Internet Archive', host: 'archive.org', url: 'https://archive.org/' },
    { name: 'Desmos', host: 'desmos.com', url: 'https://www.desmos.com/calculator', home: true },
    { name: 'GeoGebra', host: 'geogebra.org', url: 'https://www.geogebra.org/calculator', home: true },
    { name: 'Maths Is Fun', host: 'mathsisfun.com', url: 'https://www.mathsisfun.com/', home: true },
    { name: 'OpenStax', host: 'openstax.org', url: 'https://openstax.org/subjects', home: true },
    { name: 'Project Gutenberg', host: 'gutenberg.org', url: 'https://www.gutenberg.org/', home: true },
    { name: 'Example', host: 'example.com', url: 'https://example.com/' }
  ];

  function frameUrl(url) {
    let parsed;
    try { parsed = new URL(url); } catch (e) { return url; }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      if (id && id !== 'watch') return 'https://www.youtube.com/embed/' + encodeURIComponent(id);
      return url;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        return 'https://www.youtube.com/embed/' + parsed.pathname.slice('/embed/'.length).split('/')[0];
      }
      const watch = parsed.pathname === '/watch' ? parsed.searchParams.get('v') : '';
      const shorts = parsed.pathname.match(/^\/shorts\/([^/?#]+)/);
      const id = watch || (shorts && shorts[1]);
      if (id) return 'https://www.youtube.com/embed/' + encodeURIComponent(id);
    }
    return url;
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    } catch (e) {
      return '';
    }
  }

  function matches(host, domain) {
    return host === domain || host.endsWith('.' + domain);
  }

  function hint(url) {
    const host = hostOf(url);
    if (!host) return 'unknown';
    let path = '/';
    try { path = new URL(url).pathname || '/'; } catch (e) { path = '/'; }
    if ((host === 'youtube.com' || host === 'youtube-nocookie.com') && path.startsWith('/embed/')) return 'likely';
    if (host === 'bing.com' || host.endsWith('.bing.com')) {
      if (host !== 'bing.com') return 'blocked';
      if (path === '/maps' || path.startsWith('/maps/')) return 'blocked';
      const stay = ['/search', '/images', '/videos', '/news', '/shop'];
      if (stay.some((prefix) => path === prefix || path.startsWith(prefix + '/'))) return 'likely';
      return 'blocked';
    }
    if (BLOCKED.some((domain) => matches(host, domain))) return 'blocked';
    if (EMBEDDABLE.some((item) => matches(host, item.host))) return 'likely';
    return 'unknown';
  }

  function classifyFrame(iframe, loadEventFired, pageOrigin) {
    if (!iframe) return 'pending';
    const src = (iframe.getAttribute && iframe.getAttribute('src')) || iframe.src || '';
    if (!src || src === 'about:blank') return 'pending';
    let origin = pageOrigin || '';
    if (!origin) {
      try { origin = location.origin; } catch (e) { origin = ''; }
    }
    let href = '';
    try {
      href = iframe.contentWindow.location.href;
    } catch (e) {
      if (!loadEventFired) return 'pending';
      // Current Chrome shows a blocked frame as a cross-origin error page, so a
      // SecurityError looks like a successful cross-origin embed. The one case
      // we can still tell apart: the address we asked for is this site's own
      // origin, and the document is not readable.
      try {
        if (origin && new URL(src, origin).origin === origin) return 'refused';
      } catch (err) {}
      return 'embedded';
    }
    if (!href || href === 'about:blank') return loadEventFired ? 'refused' : 'pending';
    return 'embedded';
  }

  return { BLOCKED, EMBEDDABLE, hostOf, hint, frameUrl, classifyFrame };
});
