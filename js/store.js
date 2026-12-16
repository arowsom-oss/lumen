/* Bookmarks and history live in localStorage so the address-bar redirect can
   write history synchronously. Screenshots and the custom background are
   blobs, so they live in IndexedDB instead. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenStore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SETTINGS_KEY = 'lumen.settings';
  const BOOKMARKS_KEY = 'lumen.bookmarks';
  const COOKIE = 'lumen_private';
  const DEFAULTS = {
    theme: 'system',
    accent: '#a6d49a',
    engine: 'bing',
    enginesStay: 1,
    provider: 'bing',
    visual: 3,
    hideAdLinks: true,
    answer: true,
    bgColor: ''
  };

  function loadSettings() {
    let stored = {};
    try { stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (e) {}
    const settings = Object.assign({}, DEFAULTS, stored || {});
    if (!settings.engine) settings.engine = 'bing';
    if (!stored || stored.enginesStay !== 1) {
      settings.engine = 'bing';
      settings.enginesStay = 1;
    }
    if (!stored || stored.visual !== 3) {
      settings.provider = 'bing';
      settings.visual = 3;
    }
    if (settings.provider !== 'lens') settings.provider = 'bing';
    if (typeof settings.answer !== 'boolean') settings.answer = true;
    return settings;
  }

  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function loadBookmarks() {
    try {
      const parsed = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveBookmarks(list) {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
  }

  function isPrivate() {
    return /(?:^|;\s*)lumen_private=1(?:;|$)/.test(document.cookie);
  }

  function setPrivate(on) {
    if (on) document.cookie = COOKIE + '=1; Path=/; SameSite=Lax';
    else document.cookie = COOKIE + '=; Path=/; Max-Age=0; SameSite=Lax';
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('lumen', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('caps')) db.createObjectStore('caps', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function idbGet(store, key) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  }

  function idbPut(store, value, key) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const req = key === undefined ? tx.objectStore(store).put(value) : tx.objectStore(store).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    }));
  }

  function idbDelete(store, key) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    }));
  }

  function idbAll(store) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    }));
  }

  function saveCapture(record) {
    return idbPut('caps', record).then(() => idbAll('caps')).then((all) => {
      all.sort((a, b) => b.created - a.created);
      const extra = all.slice(8);
      return Promise.all(extra.map((item) => idbDelete('caps', item.id)));
    });
  }

  function listCaptures() {
    return idbAll('caps').then((all) => all.sort((a, b) => b.created - a.created).slice(0, 8));
  }

  function deleteCapture(id) {
    return idbDelete('caps', id);
  }

  function saveBackground(blob) {
    return idbPut('kv', blob, 'background');
  }

  function getBackground() {
    return idbGet('kv', 'background');
  }

  function clearBackground() {
    return idbDelete('kv', 'background');
  }

  return {
    SETTINGS_KEY,
    DEFAULTS,
    loadSettings,
    saveSettings,
    loadBookmarks,
    saveBookmarks,
    isPrivate,
    setPrivate,
    saveCapture,
    listCaptures,
    deleteCapture,
    saveBackground,
    getBackground,
    clearBackground
  };
});
