/* Query routing for the address bar and for Chrome's site-search redirect.
   A string with a scheme or a bare domain becomes a link. Anything else is a
   search on the chosen engine. Bang prefixes (!yt, !b, !ddg, !lens) pick a
   specific official site. This file is plain JS so the instant redirect in
   the page head and the unit tests share one implementation. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenResolve = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ENGINES = {
    google: {
      id: 'google',
      name: 'Google',
      url: (q) => 'https://www.google.com/search?q=' + encodeURIComponent(q)
    },
    bing: {
      id: 'bing',
      name: 'Bing',
      url: (q) => 'https://www.bing.com/search?q=' + encodeURIComponent(q)
    },
    ddg: {
      id: 'ddg',
      name: 'DuckDuckGo',
      url: (q) => 'https://duckduckgo.com/?q=' + encodeURIComponent(q)
    },
    ecosia: {
      id: 'ecosia',
      name: 'Ecosia',
      url: (q) => 'https://www.ecosia.org/search?q=' + encodeURIComponent(q)
    },
    brave: {
      id: 'brave',
      name: 'Brave',
      url: (q) => 'https://search.brave.com/search?q=' + encodeURIComponent(q)
    }
  };

  const TRACKERS = new Set([
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
    'utm_id', 'utm_name', 'fbclid', 'gclid', 'gbraid', 'wbraid', 'dclid',
    'msclkid', 'mc_eid', 'mc_cid', 'igshid', 'yclid', 'twclid', 'ttclid',
    'sccid', '_hsenc', '_hsmi', 'oly_anon_id', 'oly_enc_id', 'rb_clickid',
    'vero_id', 'si'
  ]);

  function engineById(id) {
    return ENGINES[id] || ENGINES.google;
  }

  function stripTrackers(url) {
    let parsed;
    try { parsed = new URL(url); } catch (e) { return url; }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return url;
    const kept = [];
    parsed.searchParams.forEach((value, key) => {
      if (!TRACKERS.has(key.toLowerCase())) kept.push([key, value]);
    });
    parsed.search = '';
    kept.forEach(([key, value]) => parsed.searchParams.append(key, value));
    return parsed.toString();
  }

  function looksLikeUrl(text) {
    if (/^(javascript|data|file|vbscript|blob):/i.test(text)) return false;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return /^https?:\/\//i.test(text);
    if (/\s/.test(text)) return false;
    if (/^localhost(?::\d+)?(?:[/?#]|$)/i.test(text)) return true;
    if (/^\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:[/?#]|$)/.test(text)) return true;
    return /^(?:[^\s/?#]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s]*)?$/i.test(text);
  }

  function toUrl(text) {
    // A colon in "localhost:8080" is a port, not a scheme. Only treat a
    // leading scheme as real when it is followed by :// or is a known
    // non-navigation scheme we must refuse.
    if (/^(javascript|data|file|vbscript|blob):/i.test(text)) return null;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
      if (/^https?:\/\//i.test(text)) return stripTrackers(text);
      return null;
    }
    if (!looksLikeUrl(text)) return null;
    return stripTrackers('https://' + text);
  }

  function lensDestination(rest) {
    if (!rest) {
      return { url: 'https://lens.google.com/', kind: 'lens', title: 'Google Lens', query: '!lens' };
    }
    const asUrl = toUrl(rest);
    if (asUrl) {
      const url = 'https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(asUrl);
      return { url, kind: 'lens', title: 'Lens: ' + rest, query: '!lens ' + rest };
    }
    const url = 'https://www.google.com/search?udm=26&q=' + encodeURIComponent(rest);
    return { url, kind: 'lens', title: 'Lens: ' + rest, query: '!lens ' + rest };
  }

  function resolveQuery(raw, engineId) {
    const text = String(raw == null ? '' : raw).trim();
    if (!text) return null;
    const bang = text.match(/^!([a-z0-9]+)(?:\s+([\s\S]*))?$/i);
    if (bang) {
      const name = bang[1].toLowerCase();
      const rest = (bang[2] || '').trim();
      if (name === 'lens') return lensDestination(rest);
      if (name === 'yt' || name === 'youtube') {
        const url = rest
          ? 'https://www.youtube.com/results?search_query=' + encodeURIComponent(rest)
          : 'https://www.youtube.com/';
        return { url, kind: 'search', title: rest || 'YouTube', query: text, engine: 'youtube' };
      }
      if (name === 'b' || name === 'bing') {
        const engine = ENGINES.bing;
        if (!rest) return { url: 'https://www.bing.com/', kind: 'link', title: 'Bing', query: text };
        return { url: engine.url(rest), kind: 'search', title: rest, query: text, engine: 'bing' };
      }
      if (name === 'ddg' || name === 'duckduckgo') {
        const engine = ENGINES.ddg;
        if (!rest) return { url: 'https://duckduckgo.com/', kind: 'link', title: 'DuckDuckGo', query: text };
        return { url: engine.url(rest), kind: 'search', title: rest, query: text, engine: 'ddg' };
      }
      if (name === 'g' || name === 'google') {
        const engine = ENGINES.google;
        if (!rest) return { url: 'https://www.google.com/', kind: 'link', title: 'Google', query: text };
        return { url: engine.url(rest), kind: 'search', title: rest, query: text, engine: 'google' };
      }
    }
    const direct = toUrl(text);
    if (direct) return { url: direct, kind: 'link', title: text, query: text };
    const engine = engineById(engineId);
    return { url: engine.url(text), kind: 'search', title: text, query: text, engine: engine.id };
  }

  const HISTORY_KEY = 'lumen.history';
  const HISTORY_LIMIT = 400;

  function readHistory() {
    if (typeof localStorage === 'undefined') return [];
    try {
      const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function remember(result) {
    if (!result || typeof localStorage === 'undefined') return null;
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      kind: result.kind || 'link',
      title: result.title || result.url,
      url: result.url,
      query: result.query || '',
      at: Date.now()
    };
    const list = readHistory();
    list.unshift(entry);
    if (list.length > HISTORY_LIMIT) list.length = HISTORY_LIMIT;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    return entry;
  }

  return {
    ENGINES,
    engineById,
    stripTrackers,
    looksLikeUrl,
    resolveQuery,
    HISTORY_KEY,
    readHistory,
    remember
  };
});
