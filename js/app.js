/* Lumen's window: tab strip, address bar, and either the Lens new-tab page
   or an iframe. If a site refuses the frame, we open a real Chrome tab.
   There is no proxy. */
(function () {
  const ICONS = {
    back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
    forward: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    reload: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.2-5.5"/><path d="M20 4v5h-5"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.6l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.8 7.2 18.5l.9-5.4L4.2 9.3l5.4-.8z"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 3.6l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.8 7.2 18.5l.9-5.4L4.2 9.3l5.4-.8z"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.2-.8L19 8.4 15.6 5 4.8 15.8z"/><path d="M13.8 6.8l3.4 3.4"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/></svg>',
    gear: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18"/></svg>',
    lens: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="11" cy="11" r="6"/><path d="M16 16l4 4" stroke-linecap="round"/></svg>'
  };

  const SWATCHES = ['#a6d49a', '#a8c7fa', '#d0bcff', '#ffb4a8', '#ffd88a', '#9fd4c8'];
  const frames = new Map();
  const thumbUrls = new Map();
  let seq = 1;
  let maxSeq = 1;
  let editingId = null;
  let revealAds = false;
  let menuOpen = false;
  let toastTimer = 0;
  let workToken = 0;
  let bgObjectUrl = '';
  let campTimer = 0;
  let campStream = null;
  let campVideo = null;
  let campPrev = null;
  let campCanvas = null;

  const state = {
    tabs: [],
    activeId: null,
    settings: LumenStore.loadSettings(),
    bookmarks: LumenStore.loadBookmarks(),
    history: LumenResolve.readHistory(),
    private: false,
    lens: blankLens(),
    kept: []
  };

  const $ = (id) => document.getElementById(id);

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function icon(name) {
    const span = document.createElement('span');
    span.className = 'ico';
    span.innerHTML = ICONS[name] || '';
    return span;
  }

  function blankLens() {
    return { mode: null, blob: null, png: null, bingB64: null, previewUrl: '', imageUrl: '', reachable: null, worked: null };
  }

  function toast(message) {
    const node = $('toast');
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 3200);
  }

  function active() {
    return state.tabs.find((tab) => tab.id === state.activeId) || state.tabs[0];
  }

  function currentEntry() {
    const tab = active();
    if (!tab) return null;
    return tab.stack[tab.index] || null;
  }

  function homeEntry() {
    return { kind: 'home', title: 'New tab' };
  }

  function entryFromHash(hash) {
    const value = hash || '';
    if (value === '#bookmarks') return { kind: 'bookmarks', title: 'Bookmarks' };
    if (value === '#history') return { kind: 'history', title: 'History' };
    if (value === '#setup') return { kind: 'setup', title: 'Setup' };
    if (value.startsWith('#go=')) {
      const url = decodeURIComponent(value.slice(4));
      return { kind: 'web', url, title: url, resultKind: 'link' };
    }
    return homeEntry();
  }

  function makeTab(entry) {
    return {
      id: uid(),
      title: entry.title || 'New tab',
      stack: [entry],
      index: 0,
      embed: null,
      externalOpened: false
    };
  }

  function snapshot() {
    return {
      seq,
      maxSeq,
      activeId: state.activeId,
      tabs: state.tabs.map((tab) => ({
        id: tab.id,
        title: tab.title,
        stack: tab.stack.map((entry) => Object.assign({}, entry)),
        index: tab.index,
        embed: tab.embed,
        externalOpened: tab.externalOpened
      }))
    };
  }

  function hashForCurrent() {
    const entry = currentEntry();
    if (!entry || entry.kind === 'home') return '#home';
    if (entry.kind === 'web') return '#go=' + encodeURIComponent(entry.url || '');
    return '#' + entry.kind;
  }

  function commit(replace) {
    if (!replace) {
      seq += 1;
      maxSeq = seq;
    }
    const snap = snapshot();
    const hash = hashForCurrent();
    if (replace) history.replaceState(snap, '', hash);
    else history.pushState(snap, '', hash);
  }

  function restore(snap) {
    state.tabs = (snap.tabs || []).map((tab) => ({
      id: tab.id,
      title: tab.title,
      stack: (tab.stack || []).map((entry) => Object.assign({}, entry)),
      index: tab.index || 0,
      embed: tab.embed || null,
      externalOpened: !!tab.externalOpened
    }));
    if (!state.tabs.length) state.tabs = [makeTab(homeEntry())];
    state.activeId = state.tabs.some((tab) => tab.id === snap.activeId) ? snap.activeId : state.tabs[0].id;
    seq = snap.seq || 1;
    maxSeq = Math.max(maxSeq, snap.maxSeq || seq);
    const entry = currentEntry();
    if (entry && entry.kind === 'web') prepareEmbed(active(), entry, false);
  }

  function navigate(entry, opts) {
    opts = opts || {};
    const tab = active();
    if (opts.replace) tab.stack[tab.index] = entry;
    else {
      tab.stack = tab.stack.slice(0, tab.index + 1);
      tab.stack.push(entry);
      tab.index = tab.stack.length - 1;
    }
    tab.title = entry.title || 'Lumen';
    tab.externalOpened = false;
    if (!opts.skipRemember && !state.private && entry.kind === 'web' && entry.url) {
      try {
        LumenResolve.remember({
          kind: entry.resultKind || 'link',
          title: entry.title,
          url: entry.url,
          query: entry.query || entry.title
        });
        state.history = LumenResolve.readHistory();
      } catch (err) {
        toast('Lumen could not save that to history.');
      }
    }
    if (entry && entry.url && LumenEmbed.frameUrl) {
      const framed = LumenEmbed.frameUrl(entry.url);
      if (framed) entry.url = framed;
    }
    prepareEmbed(tab, entry, !!opts.userGesture);
    render();
    commit(!!opts.replace);
  }

  function newTab() {
    const tab = makeTab(homeEntry());
    state.tabs.push(tab);
    state.activeId = tab.id;
    render();
    commit(false);
    $('address').focus();
  }

  function switchTab(id) {
    if (state.activeId === id) return;
    state.activeId = id;
    const entry = currentEntry();
    if (entry && entry.kind === 'web' && !frames.has(id)) prepareEmbed(active(), entry, false);
    render();
    commit(false);
  }

  function closeTab(tab) {
    if (state.tabs.length === 1) {
      navigate(homeEntry(), { replace: true, skipRemember: true });
      return;
    }
    const index = state.tabs.findIndex((item) => item.id === tab.id);
    state.tabs.splice(index, 1);
    const rec = frames.get(tab.id);
    if (rec) {
      rec.slot.remove();
      frames.delete(tab.id);
    }
    if (state.activeId === tab.id) {
      state.activeId = state.tabs[Math.max(0, index - 1)].id;
    }
    render();
    commit(false);
  }

  function openExternal(url) {
    const opened = window.open(url, '_blank');
    if (opened) opened.opener = null;
    return !!opened;
  }

  function showLensHelp(copied) {
    const copy = $('lens-help-copy');
    const title = $('lens-help-title');
    if (copied) {
      title.textContent = 'Press Ctrl+V';
      copy.textContent = 'The picture is copied. Click the Google tab and press Ctrl+V. On a Mac, press Command+V. That page says “Search any image with Google Lens.”';
    } else {
      title.textContent = 'Drag the picture';
      copy.textContent = 'This browser blocked the copy. Download the picture, open Google Lens in this tab, and drag the picture onto the page.';
    }
    const link = $('lens-download');
    if (state.lens.png) {
      if (link.href && link.href.startsWith('blob:')) URL.revokeObjectURL(link.href);
      link.href = URL.createObjectURL(state.lens.png);
    }
    $('modal-lens').hidden = false;
  }

  function prepareEmbed(tab, entry, userGesture) {
    if (!entry || entry.kind !== 'web' || !entry.url) {
      tab.embed = null;
      return;
    }
    const framed = LumenEmbed.frameUrl(entry.url);
    if (framed) entry.url = framed;
    const hint = LumenEmbed.hint(entry.url);
    if (hint === 'blocked') {
      tab.embed = 'external';
      tab.externalOpened = userGesture ? openExternal(entry.url) : false;
      const rec = ensureFrame(tab);
      rec.iframe.classList.add('dimmed');
      rec.iframe.removeAttribute('src');
      fillFallback(rec, entry.url, tab, true);
      return;
    }
    tab.embed = 'loading';
    watchFrame(tab, entry.url);
  }

  function ensureFrame(tab) {
    let rec = frames.get(tab.id);
    if (rec) return rec;
    const slot = document.createElement('div');
    slot.className = 'web-slot';
    const iframe = document.createElement('iframe');
    iframe.title = 'Web page';
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    // No sandbox attribute. With sandbox, Chrome's blocked-frame document is an
    // opaque origin, so a SecurityError looks the same as a successful
    // cross-origin page and we can no longer tell them apart. A site that
    // allows embedding can still navigate this tab; Setup mentions that.
    const fallback = document.createElement('div');
    fallback.className = 'fallback';
    fallback.hidden = true;
    slot.append(iframe, fallback);
    $('frame-host').appendChild(slot);
    rec = { slot, iframe, fallback, loaded: false, token: 0 };
    frames.set(tab.id, rec);
    return rec;
  }

  function watchFrame(tab, url) {
    const rec = ensureFrame(tab);
    rec.token += 1;
    const token = rec.token;
    rec.loaded = false;
    rec.fallback.hidden = true;
    rec.iframe.classList.remove('dimmed');
    const already = rec.iframe.getAttribute('src');
    if (already && already === url) {
      try { rec.iframe.contentWindow.location.reload(); } catch (err) { rec.iframe.src = url; }
    } else {
      rec.iframe.src = url;
    }
    const started = Date.now();
    const finish = (result) => {
      if (rec.token !== token) return;
      if (!state.tabs.some((item) => item.id === tab.id)) return;
      if (result === 'embedded') {
        tab.embed = 'embedded';
        rec.fallback.hidden = true;
        rec.iframe.classList.remove('dimmed');
      } else {
        tab.embed = 'refused';
        rec.iframe.classList.add('dimmed');
        fillFallback(rec, url, tab, false);
      }
      if (active() && active().id === tab.id) updateChrome();
    };
    const check = () => {
      if (rec.token !== token) return;
      const status = LumenEmbed.classifyFrame(rec.iframe, rec.loaded, location.origin);
      if (status === 'embedded') finish('embedded');
      else if (status === 'refused') finish('refused');
    };
    rec.iframe.onload = () => {
      if (rec.token !== token) return;
      const src = rec.iframe.getAttribute('src') || '';
      if (!src || src === 'about:blank') return;
      rec.loaded = true;
      check();
    };
    const timer = setInterval(() => {
      if (rec.token !== token) {
        clearInterval(timer);
        return;
      }
      check();
      if (tab.embed === 'embedded' || tab.embed === 'refused') clearInterval(timer);
      else if (Date.now() - started > 8000) {
        clearInterval(timer);
        finish('timeout');
      }
    }, 250);
  }

  function fillFallback(rec, url, tab, knownBlocked) {
    rec.fallback.hidden = false;
    rec.fallback.replaceChildren();
    const card = document.createElement('div');
    card.className = 'fallback-card';
    const heading = document.createElement('h2');
    heading.textContent = knownBlocked ? 'Opened in a Chrome tab' : 'This site can’t be shown inside Lumen';
    const copy = document.createElement('p');
    const host = LumenEmbed.hostOf(url) || url;
    copy.textContent = knownBlocked
      ? host + ' does not allow embedding. Lumen asked Chrome to open it in a new tab.'
      : host + ' refused the embedded view (or never finished loading). Lumen does not proxy or rewrite sites.';
    if (knownBlocked && !tab.externalOpened) {
      copy.textContent = host + ' does not allow embedding. Chrome blocked the new tab. Use the button to open it.';
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pill fill';
    button.textContent = 'Open in Chrome tab';
    button.addEventListener('click', () => {
      tab.externalOpened = openExternal(url);
      tab.embed = 'external';
      if (!tab.externalOpened) toast('Allow pop-ups for Lumen, then try again.');
      else copy.textContent = 'Opened in a Chrome tab.';
      updateChrome();
    });
    card.append(heading, copy, button);
    rec.fallback.appendChild(card);
  }

  function reloadTab() {
    const entry = currentEntry();
    const tab = active();
    if (!entry || entry.kind !== 'web') {
      location.reload();
      return;
    }
    prepareEmbed(tab, entry, true);
    render();
  }

  function render() {
    const entry = currentEntry();
    const kind = entry ? entry.kind : 'home';
    $('frame-host').hidden = kind !== 'web';
    $('view-home').hidden = kind !== 'home';
    $('view-bookmarks').hidden = kind !== 'bookmarks';
    $('view-history').hidden = kind !== 'history';
    $('view-setup').hidden = kind !== 'setup';
    frames.forEach((rec, id) => {
      rec.slot.hidden = kind !== 'web' || id !== state.activeId;
    });
    const view = $('view-' + (kind === 'web' ? 'home' : kind));
    document.querySelectorAll('.view').forEach((node) => node.classList.remove('is-entering'));
    if (view && kind !== 'web') {
      void view.offsetWidth;
      view.classList.add('is-entering');
    }
    renderTabs();
    updateChrome();
    renderBookmarksBar();
    renderHomeLists();
    if (kind === 'bookmarks') renderBookmarkPage();
    if (kind === 'history') renderHistoryPage();
    if (kind === 'setup') renderSetup();
    document.title = (active().title || 'Lumen') + ' — Lumen';
  }

  function renderTabs() {
    const strip = $('tabstrip');
    strip.replaceChildren();
    state.tabs.forEach((tab) => {
      const node = document.createElement('div');
      node.className = 'tab' + (tab.id === state.activeId ? ' active' : '');
      node.setAttribute('role', 'tab');
      node.tabIndex = 0;
      node.setAttribute('aria-selected', tab.id === state.activeId ? 'true' : 'false');
      const label = document.createElement('span');
      label.className = 'tab-title';
      label.textContent = tab.title || 'New tab';
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'tab-close';
      close.setAttribute('aria-label', 'Close ' + (tab.title || 'tab'));
      close.append(icon('close'));
      close.addEventListener('click', (event) => {
        event.stopPropagation();
        closeTab(tab);
      });
      node.append(label, close);
      node.addEventListener('click', () => switchTab(tab.id));
      node.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          switchTab(tab.id);
        }
      });
      strip.appendChild(node);
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'tab-add';
    add.setAttribute('aria-label', 'New tab');
    add.append(icon('plus'));
    add.addEventListener('click', newTab);
    strip.appendChild(add);
  }

  function updateChrome() {
    const entry = currentEntry();
    $('back').disabled = seq <= 1;
    $('forward').disabled = seq >= maxSeq;
    const address = $('address');
    if (document.activeElement !== address) {
      address.value = entry && entry.kind === 'web' ? entry.url : '';
    }
    const chip = $('embed-chip');
    const tab = active();
    if (entry && entry.kind === 'web') {
      chip.hidden = false;
      if (tab.embed === 'embedded') chip.textContent = 'In this page';
      else if (tab.embed === 'external') chip.textContent = tab.externalOpened ? 'Chrome tab' : 'Needs a Chrome tab';
      else if (tab.embed === 'refused') chip.textContent = 'Not embeddable';
      else chip.textContent = 'Checking…';
    } else chip.hidden = true;
    const bookmarked = !!(entry && entry.kind === 'web' && state.bookmarks.some((item) => item.url === entry.url));
    $('star').setAttribute('aria-pressed', bookmarked ? 'true' : 'false');
    $('star').replaceChildren(icon(bookmarked ? 'starFill' : 'star'));
    $('star').disabled = !(entry && entry.kind === 'web');
    const engine = LumenResolve.engineById(state.settings.engine);
    $('engine-btn').textContent = engine.name;
    $('private-btn').classList.toggle('private-on', state.private);
    $('private-btn').setAttribute('aria-pressed', state.private ? 'true' : 'false');
    $('private-btn').textContent = state.private ? 'Private on' : 'Private';
    const lede = $('lens-lede');
    if (lede) lede.textContent = ledeText();
    updateAnswerUi();
  }

  function ledeText() {
    if (state.private && state.settings.answer) {
      return 'Private is on, so this picture is not saved. A math problem is still worked on this page.';
    }
    if (state.private) {
      return 'Private is on, so this picture is not saved. Similar pictures and matching pages still stay on this screen.';
    }
    if (state.settings.answer) {
      return 'Capture the screen, drop a photo, or paste one. A math problem is worked on this page.';
    }
    return 'Capture the screen, drop a photo, or paste one. Similar pictures and matching pages stay on this screen.';
  }

  function filteredItems(items, query) {
    const q = (query || '').trim().toLowerCase();
    const hidden = [];
    const shown = [];
    items.forEach((item) => {
      const hay = ((item.title || '') + ' ' + (item.url || '') + ' ' + (item.query || '') + ' ' + (item.folder || '')).toLowerCase();
      if (q && !hay.includes(q)) return;
      if (!revealAds && state.settings.hideAdLinks && LumenAds.isAdUrl(item.url)) hidden.push(item);
      else shown.push(item);
    });
    return { shown, hidden };
  }

  function row(item, handlers) {
    const line = document.createElement('div');
    line.className = 'row';
    line.style.setProperty('--i', String(Math.min(handlers.index || 0, 10)));
    const avatar = document.createElement('span');
    avatar.className = 'avatar';
    avatar.textContent = (item.title || item.url || '?').trim().charAt(0).toUpperCase() || '?';
    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'row-main';
    const title = document.createElement('span');
    title.className = 'row-title';
    title.textContent = item.title || item.url;
    const sub = document.createElement('span');
    sub.className = 'row-sub';
    sub.textContent = item.subtitle || item.url || '';
    main.append(title, sub);
    main.addEventListener('click', () => handlers.open(item));
    line.append(avatar, main);
    if (handlers.edit) {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'icon-btn';
      edit.setAttribute('aria-label', 'Edit');
      edit.append(icon('pencil'));
      edit.addEventListener('click', () => handlers.edit(item));
      line.appendChild(edit);
    }
    if (handlers.menu) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'icon-btn';
      more.setAttribute('aria-label', 'More');
      more.append(icon('more'));
      more.addEventListener('click', (event) => {
        const rect = more.getBoundingClientRect();
        openMenu(rect.left, rect.bottom + 4, handlers.menu(item));
        event.stopPropagation();
      });
      line.appendChild(more);
    }
    return line;
  }

  function adNote(hidden, host) {
    if (!hidden.length) return null;
    const note = document.createElement('div');
    note.className = 'ad-note';
    note.textContent = hidden.length + ' ad-network link' + (hidden.length === 1 ? '' : 's') + ' hidden. ';
    const show = document.createElement('button');
    show.type = 'button';
    show.className = 'text-btn';
    show.textContent = 'Show';
    show.addEventListener('click', () => {
      revealAds = true;
      render();
    });
    note.appendChild(show);
    return note;
  }

  function openItem(item) {
    navigate({
      kind: 'web',
      url: LumenResolve.stripTrackers(item.url),
      title: item.title || item.url,
      query: item.query || item.title || '',
      resultKind: item.kind || 'link'
    }, { userGesture: true });
  }

  function renderHomeLists() {
    const bookmarks = filteredItems(state.bookmarks.slice(0, 8), '');
    const history = filteredItems(state.history.slice(0, 8), '');
    const bHost = $('home-bookmarks');
    const hHost = $('home-history');
    bHost.replaceChildren();
    hHost.replaceChildren();
    if (!bookmarks.shown.length) bHost.appendChild(emptyNode('No bookmarks yet.'));
    bookmarks.shown.forEach((item, index) => bHost.appendChild(row(item, { index, open: openItem })));
    if (!history.shown.length) {
      hHost.appendChild(emptyNode(state.private ? 'Private mode is not saving history.' : 'Searches and opened links show up here.'));
    }
    history.shown.forEach((item, index) => {
      hHost.appendChild(row(Object.assign({}, item, { subtitle: item.url }), { index, open: openItem }));
    });
    const embedHost = $('home-embed');
    if (embedHost) {
      embedHost.replaceChildren();
      LumenEmbed.EMBEDDABLE.filter((item) => item.home).forEach((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'pill outline';
        button.textContent = item.name;
        button.addEventListener('click', () => {
          navigate({ kind: 'web', url: item.url, title: item.name, resultKind: 'link' }, { userGesture: true });
        });
        embedHost.appendChild(button);
      });
    }
  }

  function emptyNode(text) {
    const node = document.createElement('div');
    node.className = 'empty';
    node.textContent = text;
    return node;
  }

  function renderBookmarksBar() {
    const bar = $('bookmarks-bar');
    const items = state.bookmarks.filter((item) => !state.settings.hideAdLinks || !LumenAds.isAdUrl(item.url)).slice(0, 20);
    bar.hidden = items.length === 0;
    bar.replaceChildren();
    items.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bookmark-chip';
      button.textContent = item.title || item.url;
      button.title = (item.folder ? item.folder + ' — ' : '') + item.url;
      button.addEventListener('click', () => openItem(item));
      bar.appendChild(button);
    });
  }

  function renderBookmarkPage() {
    const host = $('bookmark-list');
    const { shown, hidden } = filteredItems(state.bookmarks, $('bookmark-filter').value);
    host.replaceChildren();
    if (!shown.length) host.appendChild(emptyNode('No bookmarks match.'));
    const groups = new Map();
    shown.forEach((item) => {
      const key = item.folder || '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    });
    let index = 0;
    groups.forEach((items, folder) => {
      if (folder) {
        const label = document.createElement('div');
        label.className = 'group-label';
        label.textContent = folder;
        host.appendChild(label);
      }
      items.forEach((item) => {
        host.appendChild(row(item, {
          index: index++,
          open: openItem,
          edit: (entry) => openBookmarkDialog(entry),
          menu: (entry) => [
            { label: 'Open', run: () => openItem(entry) },
            { label: 'Edit', run: () => openBookmarkDialog(entry) },
            { label: 'Delete', run: () => deleteBookmark(entry.id) }
          ]
        }));
      });
    });
    const note = adNote(hidden);
    if (note) host.appendChild(note);
  }

  function dayLabel(time) {
    const date = new Date(time);
    const today = new Date();
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    if (start === startToday) return 'Today';
    if (start === startToday - 86400000) return 'Yesterday';
    return 'Earlier';
  }

  function renderHistoryPage() {
    const host = $('history-list');
    const { shown, hidden } = filteredItems(state.history, $('history-filter').value);
    host.replaceChildren();
    if (state.private) host.appendChild(emptyNode('Private is on, so new searches are not saved. Older history is still listed below.'));
    if (!shown.length) host.appendChild(emptyNode('No history yet.'));
    let last = '';
    shown.forEach((item, index) => {
      const group = dayLabel(item.at || 0);
      if (group !== last) {
        last = group;
        const label = document.createElement('div');
        label.className = 'group-label';
        label.textContent = group;
        host.appendChild(label);
      }
      const when = item.at ? new Date(item.at).toLocaleString() : '';
      host.appendChild(row(Object.assign({}, item, { subtitle: when + (item.url ? ' · ' + item.url : '') }), {
        index,
        open: openItem,
        menu: (entry) => [
          { label: 'Open', run: () => openItem(entry) },
          { label: 'Remove', run: () => removeHistory(entry.id) }
        ]
      }));
    });
    const note = adNote(hidden);
    if (note) host.appendChild(note);
  }

  function renderSetup() {
    $('site-search-url').textContent = siteSearchUrl();
    const host = $('embed-examples');
    host.replaceChildren();
    LumenEmbed.EMBEDDABLE.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pill outline';
      button.textContent = item.name;
      button.addEventListener('click', () => {
        navigate({ kind: 'web', url: item.url, title: item.name, resultKind: 'link' }, { userGesture: true });
      });
      host.appendChild(button);
    });
  }

  function siteSearchUrl() {
    const url = new URL(location.href);
    let path = url.pathname.replace(/index\.html$/, '');
    if (!path.endsWith('/')) path += '/';
    return url.origin + path + '?q=%s';
  }

  function saveBookmarks() {
    try { LumenStore.saveBookmarks(state.bookmarks); }
    catch (err) { toast('Could not save bookmarks. Storage may be full.'); }
  }

  function openBookmarkDialog(entry) {
    editingId = entry ? entry.id : null;
    $('bookmark-dialog-title').textContent = entry ? 'Edit bookmark' : 'Add bookmark';
    $('bm-title').value = entry ? entry.title : '';
    $('bm-url').value = entry ? entry.url : (currentEntry() && currentEntry().kind === 'web' ? currentEntry().url : '');
    $('bm-folder').value = entry ? (entry.folder || '') : '';
    const list = $('folder-list');
    list.replaceChildren();
    const names = new Set(state.bookmarks.map((item) => item.folder).filter(Boolean));
    names.forEach((name) => {
      const option = document.createElement('option');
      option.value = name;
      list.appendChild(option);
    });
    $('modal-bookmark').hidden = false;
    $('bm-title').focus();
  }

  function deleteBookmark(id) {
    state.bookmarks = state.bookmarks.filter((item) => item.id !== id);
    saveBookmarks();
    render();
  }

  function removeHistory(id) {
    state.history = state.history.filter((item) => item.id !== id);
    localStorage.setItem(LumenResolve.HISTORY_KEY, JSON.stringify(state.history));
    render();
  }

  function openMenu(x, y, items) {
    const menu = $('menu');
    menu.replaceChildren();
    items.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        closeMenu();
        item.run();
      });
      menu.appendChild(button);
    });
    menu.hidden = false;
    menuOpen = true;
    const width = 200;
    menu.style.left = Math.max(8, Math.min(x, window.innerWidth - width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, window.innerHeight - 180)) + 'px';
  }

  function closeMenu() {
    $('menu').hidden = true;
    menuOpen = false;
  }

  function closeScrims() {
    document.querySelectorAll('.scrim').forEach((node) => { node.hidden = true; });
  }

  function luminance(hex) {
    const raw = hex.replace('#', '');
    const num = parseInt(raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw, 16);
    const channels = [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255].map((v) =>
      v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }

  function mix(a, b, t) {
    const parse = (hex) => {
      const raw = hex.replace('#', '');
      const num = parseInt(raw, 16);
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    };
    const pa = parse(a);
    const pb = parse(b);
    return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }

  function isDarkTheme() {
    return document.documentElement.dataset.theme !== 'light';
  }

  function applyAccent(hex) {
    const color = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#a6d49a';
    const lum = luminance(color);
    const dark = isDarkTheme();
    const text = dark ? (lum > 0.42 ? color : mix(color, '#ffffff', 0.55)) : (lum < 0.35 ? color : mix(color, '#0e2a12', 0.62));
    const fill = dark ? text : (lum > 0.45 ? color : mix(color, '#ffffff', 0.35));
    const ink = luminance(fill) > 0.62 ? '#10210f' : '#f4f6f1';
    const style = document.documentElement.style;
    style.setProperty('--accent', text);
    style.setProperty('--accent-fill', fill);
    style.setProperty('--accent-ink', ink);
  }

  function applyTheme() {
    const choice = state.settings.theme || 'system';
    const dark = choice === 'dark' || (choice !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    if (state.settings.bgColor) document.documentElement.style.setProperty('--bg', state.settings.bgColor);
    else document.documentElement.style.removeProperty('--bg');
    applyAccent(state.settings.accent || '#a6d49a');
    document.querySelectorAll('[data-theme]').forEach((button) => {
      if (button.dataset.theme) button.setAttribute('aria-checked', button.dataset.theme === choice ? 'true' : 'false');
    });
  }

  function saveSettings() {
    LumenStore.saveSettings(state.settings);
    applyTheme();
    updateProviderUi();
    render();
  }

  function updateProviderUi() {
    $('lens-title').textContent = 'Look up a picture';
    $('lens-lede').textContent = ledeText();
    updateAnswerUi();
  }

  function updateAnswerUi() {
    const on = !!state.settings.answer;
    const button = $('answer-toggle');
    if (button) {
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.classList.toggle('fill', on);
      button.classList.toggle('outline', !on);
    }
    const frame = $('visual-frame');
    if (frame) frame.title = 'Similar pages';
    const frameOpen = !!(frame && !frame.hidden);
    const worked = state.lens.worked;
    const note = $('answer-note');
    if (note) note.hidden = !(on && frameOpen);
    const similar = $('similar-label');
    if (similar) similar.hidden = !frameOpen;
    const box = $('worked');
    if (box) {
      box.hidden = !(on && worked && state.lens.mode === 'file');
      box.classList.toggle('is-pending', !!(worked && worked.pending));
      box.classList.toggle('is-miss', !!(worked && worked.miss));
      if (worked) {
        $('worked-kicker').textContent = worked.pending ? 'Reading' : 'Answer';
        $('worked-value').textContent = worked.pending ? 'Looking at the picture…' : (worked.answer || 'No problem to solve');
        const steps = $('worked-steps');
        steps.replaceChildren();
        (worked.steps || []).forEach((line) => {
          const item = document.createElement('li');
          item.textContent = line;
          steps.appendChild(item);
        });
        const read = $('worked-read');
        if (worked.pending) read.textContent = 'The picture stays here while this finishes.';
        else if (worked.miss) read.textContent = worked.detail || 'The pages below are similar pictures, and they can be a different question.';
        else read.textContent = worked.read ? 'From the picture: ' + worked.read : '';
      }
    }
    $('lens-panel').classList.toggle('is-answer', !!(on && worked && worked.answer));
  }

  function matchesMessage() {
    if (state.settings.answer) return 'The answer is on this page when the picture is a problem. Similar pages load underneath.';
    return 'Similar pages are on this page. Crop searches one part of the picture.';
  }

  function readyMessage() {
    if (state.lens.mode === 'url') return 'This sends the image address, not a copy of the file.';
    return state.settings.answer ? 'A math problem is worked on this page.' : 'Similar pages stay on this page.';
  }

  function visualReady() {
    if (state.lens.reachable !== true) return false;
    if (state.lens.mode === 'url') return !!state.lens.imageUrl;
    if (state.lens.mode !== 'file') return false;
    if (state.settings.provider === 'bing') return !!state.lens.bingB64;
    return !!state.lens.png;
  }

  function setLensStatus(text) {
    $('lens-status').textContent = text || '';
  }

  function showPreview() {
    const has = state.lens.mode === 'file' || state.lens.mode === 'url';
    $('drop-empty').hidden = has;
    $('preview').hidden = state.lens.mode !== 'file';
    if (state.lens.mode === 'file' && state.lens.previewUrl) $('preview').src = state.lens.previewUrl;
    $('preview-url').hidden = state.lens.mode !== 'url';
    $('preview-url').textContent = state.lens.imageUrl || '';
    $('preview-actions').hidden = !has;
    const crop = $('crop-current');
    if (crop) crop.hidden = state.lens.mode !== 'file';
  }

  function showMatches() {
    const frame = $('visual-frame');
    const first = !$('lens-panel').classList.contains('is-results');
    frame.hidden = false;
    $('lens-panel').classList.add('is-results');
    $('home-grid').classList.add('is-results');
    updateAnswerUi();
    if (!first) return;
    const scroller = $('view-home');
    if (scroller) scroller.scrollTop = 0;
  }

  function clearPreview() {
    stopCamp(true);
    workToken += 1;
    if (state.lens.previewUrl) URL.revokeObjectURL(state.lens.previewUrl);
    state.lens = blankLens();
    const frame = $('visual-frame');
    frame.hidden = true;
    frame.src = 'about:blank';
    $('lens-panel').classList.remove('is-results');
    $('home-grid').classList.remove('is-results');
    updateAnswerUi();
    showPreview();
    setLensStatus('');
  }

  async function blobToBase64(blob) {
    const data = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(data);
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function recompress(blob) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob((jpeg) => resolve(jpeg || blob), 'image/jpeg', 0.86);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(blob); };
      img.src = url;
    });
  }

  function toPng(blob) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 1;
        canvas.height = img.naturalHeight || 1;
        canvas.getContext('2d').drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        canvas.toBlob((png) => resolve(png), 'image/png');
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  function checkReachable(provider) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    return fetch(LumenVisual.reachUrl(provider), { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal })
      .then(() => true, () => false)
      .finally(() => clearTimeout(timer));
  }

  function refreshReachability() {
    const provider = state.settings.provider === 'bing' ? 'bing' : 'lens';
    if (!state.lens.mode) return;
    state.lens.reachable = null;
    showPreview();
    setLensStatus('Checking…');
    checkReachable(provider).then((ok) => {
      if ((state.settings.provider === 'bing' ? 'bing' : 'lens') !== provider) return;
      state.lens.reachable = ok;
      setLensStatus(ok ? readyMessage() : LumenVisual.unreachableMessage(provider));
      showPreview();
    });
  }

  function setFilePreview(blob, send) {
    const token = ++workToken;
    const previewUrl = URL.createObjectURL(blob);
    if (state.lens.previewUrl) URL.revokeObjectURL(state.lens.previewUrl);
    state.lens.mode = 'file';
    state.lens.blob = blob;
    state.lens.png = null;
    state.lens.imageUrl = '';
    state.lens.bingB64 = '';
    state.lens.previewUrl = previewUrl;
    state.lens.reachable = null;
    state.lens.worked = send && state.settings.answer ? { pending: true } : null;
    showPreview();
    if (send) showMatches();
    setLensStatus(send ? 'Looking at the picture…' : readyMessage());
    if (send && state.settings.answer) startWork(blob, token);
    if (!send) return;
    const reachP = checkReachable('bing');
    const prepP = recompress(blob).then((jpeg) => blobToBase64(jpeg).then((b64) => ({ jpeg, b64 })));
    Promise.all([reachP, prepP]).then(([ok, prep]) => {
      if (token !== workToken) return;
      state.lens.reachable = ok;
      state.lens.blob = prep.jpeg;
      state.lens.bingB64 = prep.b64;
      if (!ok) {
        setLensStatus(LumenVisual.unreachableMessage('bing'));
        return;
      }
      postPicture(prep.b64);
      if (!(state.lens.worked && state.lens.worked.answer)) setLensStatus(matchesMessage());
      finishVisual('bing', LumenVisual.BING_HOME, 'Picture search');
    }).catch(() => {
      if (token !== workToken) return;
      setLensStatus('Could not prepare that image.');
    });
  }

  async function setUrlPreview(url) {
    let parsed;
    try { parsed = new URL(url); } catch (e) { toast('That is not a web address.'); return; }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      toast('Image links need to start with http or https.');
      return;
    }
    workToken += 1;
    if (state.lens.previewUrl) URL.revokeObjectURL(state.lens.previewUrl);
    state.lens = blankLens();
    state.lens.mode = 'url';
    state.lens.imageUrl = parsed.href;
    showPreview();
    setLensStatus('Looking at the picture…');
    state.lens.reachable = await checkReachable('bing');
    if (!state.lens.reachable) setLensStatus(LumenVisual.unreachableMessage('bing'));
    else await submitVisual();
    showPreview();
  }

  async function finishVisual(provider, url, title) {
    rememberVisual(url, title);
    if (!state.private && state.lens.blob) {
      try {
        await LumenStore.saveCapture({
          id: uid(),
          provider,
          created: Date.now(),
          blob: state.lens.blob
        });
      } catch (err) {}
    }
  }

  async function goToLens(copied) {
    await finishVisual('lens', LumenVisual.LENS_HOME, 'Google Lens');
    if (copied) {
      location.assign(LumenVisual.LENS_HOME);
      return;
    }
    showLensHelp(false);
    setLensStatus('Download the picture, then open Google Lens in this tab.');
  }

  function saveKept() {
    if (state.private) return;
    const rows = state.kept.map((row) => ({
      id: row.id,
      answer: row.answer,
      steps: row.steps,
      read: row.read,
      at: row.at,
      thumb: row.thumb || ''
    }));
    try {
      sessionStorage.setItem('lumen.kept', JSON.stringify(rows));
    } catch (err) {
      try {
        sessionStorage.setItem('lumen.kept', JSON.stringify(rows.map((row) => Object.assign({}, row, { thumb: '' }))));
      } catch (e) {}
    }
  }

  function loadKept() {
    state.kept = [];
    if (state.private) return;
    try {
      const rows = JSON.parse(sessionStorage.getItem('lumen.kept') || '[]');
      if (Array.isArray(rows)) state.kept = rows.filter((row) => row && row.answer).slice(0, 40);
    } catch (err) {}
  }

  function renderKept() {
    const host = $('kept');
    const list = $('kept-list');
    if (!host || !list) return;
    host.hidden = state.kept.length === 0;
    list.replaceChildren();
    state.kept.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'kept-item';
      if (item.thumb) {
        const img = document.createElement('img');
        img.src = item.thumb;
        img.alt = '';
        button.appendChild(img);
      }
      const text = document.createElement('span');
      text.className = 'kept-answer';
      text.textContent = item.answer;
      button.appendChild(text);
      button.addEventListener('click', () => {
        state.lens.worked = { answer: item.answer, steps: item.steps || [], read: item.read || '' };
        updateAnswerUi();
      });
      list.appendChild(button);
    });
  }

  function thumbData(blob) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = 72 / Math.max(img.naturalWidth, img.naturalHeight);
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(''); };
      img.src = url;
    });
  }

  function rememberKept(solved, blob) {
    if (!solved || !solved.answer) return;
    if (state.kept[0] && state.kept[0].answer === solved.answer) return;
    const item = {
      id: uid(),
      answer: solved.answer,
      steps: solved.steps || [],
      read: solved.read || '',
      at: Date.now(),
      thumb: ''
    };
    state.kept.unshift(item);
    if (state.kept.length > 40) state.kept.length = 40;
    renderKept();
    saveKept();
    if (state.private || !blob) return;
    thumbData(blob).then((thumb) => {
      if (!thumb) return;
      const found = state.kept.find((row) => row.id === item.id);
      if (!found) return;
      found.thumb = thumb;
      renderKept();
      saveKept();
    });
  }

  function startWork(blob, token) {
    if (token == null) token = ++workToken;
    state.lens.worked = { pending: true };
    updateAnswerUi();
    LumenRead.readBlob(blob).then((text) => {
      if (token !== workToken) return;
      const solved = LumenMath.solveText(text);
      state.lens.worked = solved
        ? { answer: solved.answer, steps: solved.steps, read: solved.read }
        : { miss: true };
      if (solved) rememberKept(solved, blob);
      if (campStream) setLensStatus('Camping. New answers stack on this page as the screen changes.');
      else if (solved) setLensStatus('Answer added. The next picture can go now.');
      else setLensStatus('No problem to solve in that picture.');
      updateAnswerUi();
    }).catch(() => {
      if (token !== workToken) return;
      state.lens.worked = { miss: true, detail: 'The picture could not be read on this device.' };
      updateAnswerUi();
    });
  }

  function postPicture(b64) {
    const previous = document.getElementById('lumen-visual-form');
    if (previous) previous.remove();
    const form = document.createElement('form');
    form.id = 'lumen-visual-form';
    form.method = 'POST';
    form.action = LumenVisual.BING_UPLOAD;
    form.enctype = 'multipart/form-data';
    form.target = 'lumen-results';
    form.style.display = 'none';
    const cbir = document.createElement('input');
    cbir.type = 'hidden';
    cbir.name = 'cbir';
    cbir.value = 'sbi';
    const bin = document.createElement('input');
    bin.type = 'hidden';
    bin.name = 'imageBin';
    bin.value = b64;
    form.append(cbir, bin);
    document.body.appendChild(form);
    form.submit();
  }

  async function submitVisual() {
    if (state.lens.reachable === false) {
      setLensStatus(LumenVisual.unreachableMessage('bing'));
      return;
    }
    if (state.lens.mode === 'url' && state.lens.imageUrl) {
      const url = LumenVisual.bingUrlForImage(state.lens.imageUrl);
      rememberVisual(url, state.lens.imageUrl);
      state.lens.worked = state.settings.answer ? { miss: true, detail: 'A link has no picture to read. Similar pages load below.' } : null;
      showMatches();
      $('visual-frame').src = url;
      setLensStatus(matchesMessage());
      return;
    }
    if (!state.lens.bingB64) return;
    const blob = state.lens.blob;
    const b64 = state.lens.bingB64;
    showMatches();
    postPicture(b64);
    setLensStatus(matchesMessage());
    if (!(state.settings.answer && blob)) {
      workToken += 1;
      state.lens.worked = null;
      updateAnswerUi();
    } else if (!state.lens.worked) startWork(blob);
    finishVisual('bing', LumenVisual.BING_HOME, 'Picture search');
  }

  function rememberVisual(url, title) {
    if (state.private) return;
    try {
      LumenResolve.remember({
        kind: state.settings.provider === 'bing' ? 'bing' : 'lens',
        title: title || 'Visual search',
        url,
        query: title || ''
      });
      state.history = LumenResolve.readHistory();
      renderHomeLists();
    } catch (err) {}
  }

  async function loadThumbs() {
    const host = $('thumbs');
    host.replaceChildren();
    if (state.private) return;
    let items = [];
    try { items = await LumenStore.listCaptures(); } catch (err) { return; }
    items.forEach((item) => {
      if (!item.blob) return;
      if (thumbUrls.has(item.id)) URL.revokeObjectURL(thumbUrls.get(item.id));
      const url = URL.createObjectURL(item.blob);
      thumbUrls.set(item.id, url);
      const button = document.createElement('button');
      button.type = 'button';
      button.title = 'Use this capture again';
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      button.appendChild(img);
      button.addEventListener('click', () => setFilePreview(item.blob, true));
      host.appendChild(button);
    });
  }

  function openCropper(bitmapUrl, imageW, imageH) {
    const crop = $('crop');
    const stage = $('crop-stage');
    crop.hidden = false;
    stage.replaceChildren();
    const img = document.createElement('img');
    img.src = bitmapUrl;
    img.alt = '';
    img.draggable = false;
    const box = document.createElement('div');
    box.className = 'crop-box';
    box.hidden = true;
    ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach((name) => {
      const handle = document.createElement('div');
      handle.className = 'handle ' + name;
      handle.dataset.handle = name;
      box.appendChild(handle);
    });
    stage.append(img, box);
    const ac = new AbortController();
    let display = LumenCrop.containRect(stage.clientWidth, stage.clientHeight, imageW, imageH);
    let sel = null;
    let drag = null;
    const place = () => {
      box.hidden = !sel;
      if (!sel) return;
      box.style.left = sel.x + 'px';
      box.style.top = sel.y + 'px';
      box.style.width = sel.w + 'px';
      box.style.height = sel.h + 'px';
      $('crop-ok').disabled = !(sel.w > 12 && sel.h > 12);
    };
    const layout = () => {
      display = LumenCrop.containRect(stage.clientWidth, stage.clientHeight, imageW, imageH);
      img.style.left = display.x + 'px';
      img.style.top = display.y + 'px';
      img.style.width = display.w + 'px';
      img.style.height = display.h + 'px';
      place();
    };
    const point = (event) => {
      const rect = stage.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const resized = (orig, type, dx, dy) => {
      let x = orig.x, y = orig.y, w = orig.w, h = orig.h;
      if (type.includes('w')) { x = orig.x + dx; w = orig.w - dx; }
      if (type.includes('e')) w = orig.w + dx;
      if (type.includes('n')) { y = orig.y + dy; h = orig.h - dy; }
      if (type.includes('s')) h = orig.h + dy;
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      return { x, y, w, h };
    };
    stage.addEventListener('pointerdown', (event) => {
      if (event.target.closest('.crop-bar')) return;
      const handle = event.target.dataset ? event.target.dataset.handle : '';
      const p = point(event);
      if (handle && sel) drag = { type: handle, start: p, orig: Object.assign({}, sel) };
      else if (event.target !== stage && event.target !== img && box.contains(event.target) && sel) {
        drag = { type: 'move', start: p, orig: Object.assign({}, sel) };
      } else {
        drag = { type: 'new', start: p };
        sel = { x: p.x, y: p.y, w: 0, h: 0 };
      }
      stage.setPointerCapture(event.pointerId);
      place();
    }, { signal: ac.signal });
    stage.addEventListener('pointermove', (event) => {
      if (!drag) return;
      const p = point(event);
      const dx = p.x - drag.start.x;
      const dy = p.y - drag.start.y;
      if (drag.type === 'new') {
        sel = {
          x: Math.min(drag.start.x, p.x),
          y: Math.min(drag.start.y, p.y),
          w: Math.abs(p.x - drag.start.x),
          h: Math.abs(p.y - drag.start.y)
        };
      } else if (drag.type === 'move') {
        sel = { x: drag.orig.x + dx, y: drag.orig.y + dy, w: drag.orig.w, h: drag.orig.h };
      } else sel = resized(drag.orig, drag.type, dx, dy);
      place();
    }, { signal: ac.signal });
    stage.addEventListener('pointerup', () => { drag = null; }, { signal: ac.signal });
    window.addEventListener('resize', layout, { signal: ac.signal });
    layout();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    crop.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    return new Promise((resolve) => {
      const finish = (value) => {
        ac.abort();
        crop.hidden = true;
        stage.replaceChildren();
        $('crop-ok').disabled = true;
        resolve(value);
      };
      $('crop-cancel').onclick = () => finish(null);
      $('crop-all').onclick = () => finish({ x: 0, y: 0, w: imageW, h: imageH });
      $('crop-ok').onclick = () => finish(LumenCrop.selectionToPixels(sel, display, imageW, imageH));
    });
  }

  async function cropToBlob(bitmapUrl, pixels) {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = bitmapUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = pixels.w;
    canvas.height = pixels.h;
    canvas.getContext('2d').drawImage(image, pixels.x, pixels.y, pixels.w, pixels.h, 0, 0, pixels.w, pixels.h);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.86));
  }

  function primeReader() {
    try { LumenRead.warm(); } catch (err) {}
  }

  function sampleFrame(video) {
    if (!video.videoWidth) return null;
    if (!campCanvas) campCanvas = document.createElement('canvas');
    campCanvas.width = 32;
    campCanvas.height = 18;
    const ctx = campCanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, 32, 18);
    return ctx.getImageData(0, 0, 32, 18).data;
  }

  function frameChanged(video) {
    const sample = sampleFrame(video);
    if (!sample) return false;
    if (!campPrev) {
      campPrev = new Uint8ClampedArray(sample);
      return true;
    }
    let diff = 0;
    for (let i = 0; i < sample.length; i += 16) diff += Math.abs(sample[i] - campPrev[i]);
    if (diff < 140) return false;
    campPrev.set(sample);
    return true;
  }

  function captureStill(video) {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  }

  async function openShare(status) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      toast('Screen capture is not available in this browser.');
      return null;
    }
    primeReader();
    setLensStatus(status);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
        preferCurrentTab: false,
        selfBrowserSurface: 'exclude'
      });
    } catch (err) {
      toast('Screen capture was cancelled.');
      setLensStatus('');
      return null;
    }
    video.srcObject = stream;
    try {
      await video.play();
      if (!video.videoWidth) {
        await new Promise((resolve) => { video.onloadeddata = resolve; });
      }
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      toast('Could not read the capture.');
      return null;
    }
    return { stream, video };
  }

  function stopCamp(silent) {
    if (campTimer) clearInterval(campTimer);
    campTimer = 0;
    if (campStream) campStream.getTracks().forEach((track) => track.stop());
    campStream = null;
    campVideo = null;
    campPrev = null;
    const button = $('camp-btn');
    if (button) {
      button.textContent = 'Camp';
      button.setAttribute('aria-pressed', 'false');
      button.classList.add('outline');
      button.classList.remove('fill');
    }
    if (!silent) setLensStatus('Camp stopped. The answers stay on this page.');
  }

  function grabCampFrame() {
    if (!campVideo || !campStream) return;
    if (state.lens.worked && state.lens.worked.pending) return;
    if (!frameChanged(campVideo)) return;
    captureStill(campVideo).then((blob) => {
      if (blob && campStream) setFilePreview(blob, true);
    });
  }

  async function startCamp() {
    if (campStream) {
      stopCamp();
      return;
    }
    const shared = await openShare('Chrome will ask what to share. This page keeps reading that screen.');
    if (!shared) return;
    campStream = shared.stream;
    campVideo = shared.video;
    campPrev = null;
    const track = shared.stream.getVideoTracks()[0];
    if (track) track.addEventListener('ended', () => stopCamp());
    const button = $('camp-btn');
    button.textContent = 'Stop camp';
    button.setAttribute('aria-pressed', 'true');
    button.classList.add('fill');
    button.classList.remove('outline');
    setLensStatus('Camping. New answers stack on this page as the screen changes.');
    grabCampFrame();
    campTimer = setInterval(grabCampFrame, 1100);
  }

  async function startCapture() {
    if (campStream && campVideo) {
      const blob = await captureStill(campVideo);
      const sample = sampleFrame(campVideo);
      if (sample) campPrev = new Uint8ClampedArray(sample);
      if (blob && campStream) setFilePreview(blob, true);
      return;
    }
    const shared = await openShare('Chrome will ask what to share. You stay on this page.');
    if (!shared) return;
    const blob = await captureStill(shared.video);
    shared.stream.getTracks().forEach((track) => track.stop());
    if (blob) setFilePreview(blob, true);
  }

  async function cropCurrent() {
    if (state.lens.mode !== 'file' || !state.lens.previewUrl) return;
    const bitmapUrl = state.lens.previewUrl;
    let size;
    try {
      size = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = reject;
        img.src = bitmapUrl;
      });
    } catch (err) {
      toast('Could not open that picture.');
      return;
    }
    const pixels = await openCropper(bitmapUrl, size.w, size.h);
    if (!pixels) return;
    const cropped = await cropToBlob(bitmapUrl, pixels);
    if (cropped) await setFilePreview(cropped, true);
  }

  function wireBookmarklet(anchor) {
    fetch('bookmarklet/lens.js').then((res) => res.text()).then((code) => {
      const compact = code
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\s+/g, ' ')
        .trim();
      anchor.href = 'javascript:' + compact;
    }).catch(() => {});
  }

  function onPaste(event) {
    const data = event.clipboardData;
    if (!data) return;
    const image = [...data.items].find((item) => item.type.startsWith('image/'));
    if (image) {
      const file = image.getAsFile();
      if (file) {
        event.preventDefault();
        setFilePreview(file, true);
      }
      return;
    }
    if (event.target.closest && event.target.closest('input, textarea')) return;
    const text = (data.getData('text/plain') || '').trim();
    if (/^https?:\/\//i.test(text)) {
      event.preventDefault();
      setUrlPreview(text);
    }
  }

  function onDrop(event) {
    event.preventDefault();
    $('dropzone').classList.remove('is-drag');
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      setFilePreview(file, true);
      return;
    }
    const text = (event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain') || '').trim();
    if (/^https?:\/\//i.test(text)) setUrlPreview(text.split('\n')[0]);
  }

  function buildSettings() {
    const swatches = $('swatches');
    SWATCHES.forEach((color) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'swatch';
      button.style.background = color;
      button.setAttribute('aria-label', color);
      button.setAttribute('aria-pressed', state.settings.accent === color ? 'true' : 'false');
      button.addEventListener('click', () => {
        state.settings.accent = color;
        saveSettings();
        swatches.querySelectorAll('.swatch').forEach((node) => node.setAttribute('aria-pressed', 'false'));
        button.setAttribute('aria-pressed', 'true');
      });
      swatches.appendChild(button);
    });
    const custom = document.createElement('input');
    custom.type = 'color';
    custom.value = /^#[0-9a-fA-F]{6}$/.test(state.settings.accent) ? state.settings.accent : '#a6d49a';
    custom.addEventListener('input', () => {
      state.settings.accent = custom.value;
      saveSettings();
    });
    swatches.appendChild(custom);
    const engines = $('engine-segment');
    Object.keys(LumenResolve.ENGINES).forEach((id) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.role = 'radio';
      button.textContent = LumenResolve.ENGINES[id].name;
      button.setAttribute('aria-checked', state.settings.engine === id ? 'true' : 'false');
      button.addEventListener('click', () => {
        state.settings.engine = id;
        saveSettings();
      });
      engines.appendChild(button);
    });
    $('hide-ads').checked = !!state.settings.hideAdLinks;
    $('bg-color').value = /^#[0-9a-fA-F]{6}$/.test(state.settings.bgColor) ? state.settings.bgColor : (isDarkTheme() ? '#1b1f1b' : '#e7eee3');
  }

  function wire() {
    $('back').replaceChildren(icon('back'));
    $('forward').replaceChildren(icon('forward'));
    $('reload').replaceChildren(icon('reload'));
    $('settings-btn').replaceChildren(icon('gear'));
    $('lens-toolbar').replaceChildren(icon('lens'));
    $('star').replaceChildren(icon('star'));

    $('address-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const result = LumenResolve.resolveQuery($('address').value, state.settings.engine);
      if (!result) return;
      navigate({
        kind: 'web',
        url: result.url,
        title: result.title,
        query: result.query,
        resultKind: result.kind
      }, { userGesture: true });
      $('address').blur();
    });
    $('back').addEventListener('click', () => { if (seq > 1) history.back(); });
    $('forward').addEventListener('click', () => { if (seq < maxSeq) history.forward(); });
    $('reload').addEventListener('click', reloadTab);
    $('engine-btn').addEventListener('click', (event) => {
      const rect = $('engine-btn').getBoundingClientRect();
      openMenu(rect.left, rect.bottom + 6, Object.keys(LumenResolve.ENGINES).map((id) => ({
        label: LumenResolve.ENGINES[id].name,
        run: () => { state.settings.engine = id; saveSettings(); }
      })));
      event.stopPropagation();
    });
    $('star').addEventListener('click', () => {
      const entry = currentEntry();
      if (!entry || entry.kind !== 'web') return;
      const existing = state.bookmarks.find((item) => item.url === entry.url);
      if (existing) deleteBookmark(existing.id);
      else openBookmarkDialog({ title: entry.title, url: entry.url, folder: '' });
    });
    $('private-btn').addEventListener('click', () => {
      state.private = !state.private;
      LumenStore.setPrivate(state.private);
      if (state.private) clearPreview();
      loadThumbs();
      render();
    });
    $('settings-btn').addEventListener('click', () => { $('modal-settings').hidden = false; });
    $('setup-link').addEventListener('click', () => navigate({ kind: 'setup', title: 'Setup' }, { skipRemember: true }));
    $('open-setup').addEventListener('click', () => {
      closeScrims();
      navigate({ kind: 'setup', title: 'Setup' }, { skipRemember: true });
    });
    document.querySelectorAll('[data-open]').forEach((button) => {
      button.addEventListener('click', () => {
        const kind = button.dataset.open;
        const titles = { bookmarks: 'Bookmarks', history: 'History', setup: 'Setup' };
        navigate({ kind, title: titles[kind] || kind }, { skipRemember: true });
      });
    });
    $('home-add-bookmark').addEventListener('click', () => openBookmarkDialog(null));
    $('add-bookmark').addEventListener('click', () => openBookmarkDialog(null));
    $('bookmark-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const title = $('bm-title').value.trim();
      const url = $('bm-url').value.trim();
      const folder = $('bm-folder').value.trim();
      if (!/^https?:\/\//i.test(url)) {
        toast('Bookmark URLs need to start with http or https.');
        return;
      }
      if (editingId) {
        state.bookmarks = state.bookmarks.map((item) => item.id === editingId ? Object.assign({}, item, { title, url, folder }) : item);
      } else {
        state.bookmarks.unshift({ id: uid(), title: title || url, url, folder, created: Date.now() });
      }
      saveBookmarks();
      closeScrims();
      render();
    });
    $('import-bookmarks').addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.html,text/html';
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        if (!file) return;
        file.text().then((html) => {
          const parsed = LumenBookmarks.parseBookmarkHtml(html);
          const have = new Set(state.bookmarks.map((item) => item.url));
          let added = 0;
          parsed.forEach((item) => {
            if (have.has(item.url)) return;
            have.add(item.url);
            state.bookmarks.push({ id: uid(), title: item.title, url: item.url, folder: item.folder, created: Date.now() });
            added += 1;
          });
          saveBookmarks();
          render();
          toast('Imported ' + added + ' bookmark' + (added === 1 ? '' : 's') + '.');
        });
      });
      input.click();
    });
    $('export-bookmarks').addEventListener('click', () => {
      const blob = new Blob([LumenBookmarks.exportBookmarkHtml(state.bookmarks)], { type: 'text/html' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'lumen-bookmarks.html';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    $('bookmark-filter').addEventListener('input', renderBookmarkPage);
    $('history-filter').addEventListener('input', renderHistoryPage);
    $('clear-history').addEventListener('click', () => { $('modal-confirm').hidden = false; });
    $('confirm-yes').addEventListener('click', () => {
      state.history = [];
      localStorage.setItem(LumenResolve.HISTORY_KEY, '[]');
      closeScrims();
      render();
    });
    document.querySelectorAll('[data-close]').forEach((button) => {
      button.addEventListener('click', closeScrims);
    });
    document.querySelectorAll('.scrim').forEach((scrim) => {
      scrim.addEventListener('click', (event) => {
        if (event.target === scrim) closeScrims();
      });
    });
    document.querySelectorAll('[data-theme]').forEach((button) => {
      if (!button.dataset.theme) return;
      button.addEventListener('click', () => {
        state.settings.theme = button.dataset.theme;
        saveSettings();
      });
    });
    $('hide-ads').addEventListener('change', () => {
      state.settings.hideAdLinks = $('hide-ads').checked;
      revealAds = false;
      saveSettings();
    });
    $('bg-color').addEventListener('input', () => {
      state.settings.bgColor = $('bg-color').value;
      saveSettings();
    });
    $('bg-reset').addEventListener('click', () => {
      state.settings.bgColor = '';
      saveSettings();
    });
    $('bg-file').addEventListener('change', () => {
      const file = $('bg-file').files && $('bg-file').files[0];
      if (!file) return;
      LumenStore.saveBackground(file).then(() => applyBackground(file)).catch(() => toast('Could not save that image.'));
    });
    $('bg-clear').addEventListener('click', () => {
      LumenStore.clearBackground().then(() => {
        if (bgObjectUrl) URL.revokeObjectURL(bgObjectUrl);
        bgObjectUrl = '';
        document.documentElement.style.removeProperty('--page-image');
      }).catch(() => {});
    });
    $('visual-frame').addEventListener('load', () => {
      if ($('visual-frame').hidden) return;
      setLensStatus(matchesMessage());
      updateAnswerUi();
    });
    $('answer-toggle').addEventListener('click', () => {
      state.settings.answer = !state.settings.answer;
      saveSettings();
      if (state.settings.answer && state.lens.blob && !state.lens.worked) startWork(state.lens.blob);
    });
    $('code-btn').addEventListener('click', () => toggleCode());
    $('code-close').addEventListener('click', () => toggleCode(false));
    $('code-run').addEventListener('click', runCode);
    $('code-input').addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        runCode();
      }
    });
    $('capture-btn').addEventListener('pointerdown', primeReader);
    $('camp-btn').addEventListener('pointerdown', primeReader);
    $('choose-file').addEventListener('pointerdown', primeReader);
    $('lens-toolbar').addEventListener('pointerdown', primeReader);
    $('capture-btn').addEventListener('click', startCapture);
    $('camp-btn').addEventListener('click', startCamp);
    $('kept-clear').addEventListener('click', () => {
      state.kept = [];
      saveKept();
      renderKept();
    });
    window.addEventListener('pagehide', () => stopCamp(true));
    $('lens-toolbar').addEventListener('click', () => {
      const entry = currentEntry();
      if (!entry || entry.kind !== 'home') {
        const home = state.tabs.find((tab) => currentOf(tab).kind === 'home');
        if (home) switchTab(home.id);
        else newTab();
      }
      startCapture();
    });
    $('choose-file').addEventListener('click', () => $('file-input').click());
    $('file-input').addEventListener('change', () => {
      const file = $('file-input').files && $('file-input').files[0];
      if (file) setFilePreview(file, true);
      $('file-input').value = '';
    });
    $('crop-current').addEventListener('click', cropCurrent);
    $('lens-focus').addEventListener('click', () => { location.assign(LumenVisual.LENS_HOME); });
    $('preview-clear').addEventListener('click', clearPreview);
    $('dropzone').addEventListener('click', (event) => {
      if (event.target.closest('button, a')) return;
      if (!state.lens.mode) $('file-input').click();
    });
    $('dropzone').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !state.lens.mode) $('file-input').click();
    });
    window.addEventListener('dragover', (event) => {
      event.preventDefault();
      $('dropzone').classList.add('is-drag');
    });
    window.addEventListener('dragleave', () => $('dropzone').classList.remove('is-drag'));
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    $('copy-site-search').addEventListener('click', async () => {
      const text = siteSearchUrl();
      try {
        await navigator.clipboard.writeText(text);
        toast('Copied the site search URL.');
      } catch (err) {
        toast(text);
      }
    });
    document.addEventListener('click', () => { if (menuOpen) closeMenu(); });
    document.addEventListener('keydown', onKey);
    window.addEventListener('popstate', (event) => {
      if (!event.state || !event.state.tabs) return;
      restore(event.state);
      render();
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (state.settings.theme === 'system') applyTheme();
    });
    wireBookmarklet($('bookmarklet'));
    wireBookmarklet($('bookmarklet-setup'));
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  function currentOf(tab) {
    return tab.stack[tab.index];
  }

  function onKey(event) {
    const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (event.key === 'Escape') {
      if (document.pointerLockElement) return;
      if (window.LumenBlocks && LumenBlocks.isOpen()) {
        LumenBlocks.close();
        return;
      }
      if (!$('crop').hidden) {
        $('crop-cancel').click();
        return;
      }
      const codeOpen = !$('code-panel').hidden;
      closeMenu();
      closeScrims();
      if (codeOpen) toggleCode(false);
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 't') {
      event.preventDefault();
      newTab();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'w') {
      event.preventDefault();
      closeTab(active());
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'r') {
      const entry = currentEntry();
      if (entry && entry.kind === 'web') {
        event.preventDefault();
        reloadTab();
      }
      return;
    }
    if (!typing && (event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l'))) {
      event.preventDefault();
      $('address').focus();
      $('address').select();
      return;
    }
    if (event.altKey && event.key.toLowerCase() === 'l' && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      startCapture();
    }
  }

  function applyBackground(blob) {
    if (!blob) return;
    if (bgObjectUrl) URL.revokeObjectURL(bgObjectUrl);
    bgObjectUrl = URL.createObjectURL(blob);
    document.documentElement.style.setProperty('--page-image', 'url("' + bgObjectUrl + '")');
  }

  function toggleCode(force) {
    const panel = $('code-panel');
    const open = typeof force === 'boolean' ? force : panel.hidden;
    panel.hidden = !open;
    $('code-btn').setAttribute('aria-pressed', open ? 'true' : 'false');
    if (open) $('code-input').focus();
  }

  function runCode() {
    const code = $('code-input').value;
    const token = 'code-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.srcdoc = '<!doctype html><script>addEventListener("message",function(e){var out="";try{var value=(0,eval)(e.data.code);try{out=typeof value==="string"?value:JSON.stringify(value);}catch(err){out=String(value);}}catch(err){out=String(err&&err.message||err);}parent.postMessage({token:e.data.token,out:out},"*");});<\/script>';
    function onMsg(event) {
      if (!event.data || event.data.token !== token) return;
      window.removeEventListener('message', onMsg);
      $('code-out').textContent = event.data.out == null ? '' : String(event.data.out);
      frame.remove();
    }
    window.addEventListener('message', onMsg);
    frame.onload = () => {
      try { frame.contentWindow.postMessage({ token: token, code: code }, '*'); }
      catch (err) {
        window.removeEventListener('message', onMsg);
        $('code-out').textContent = 'Could not run that.';
        frame.remove();
      }
    };
    document.body.appendChild(frame);
  }

  function boot() {
    try {
      const raw = JSON.parse(localStorage.getItem('lumen.settings') || '{}');
      if (!raw || raw.visual !== 3 || raw.enginesStay !== 1) LumenStore.saveSettings(state.settings);
    } catch (err) {
      LumenStore.saveSettings(state.settings);
    }
    document.documentElement.removeAttribute('data-redirecting');
    state.private = LumenStore.isPrivate();
    loadKept();
    applyTheme();
    updateProviderUi();
    buildSettings();
    wire();
    const existing = history.state;
    if (existing && existing.tabs) {
      seq = existing.seq || 1;
      maxSeq = existing.maxSeq || seq;
      restore(existing);
    } else {
      const tab = makeTab(entryFromHash(location.hash));
      state.tabs = [tab];
      state.activeId = tab.id;
      const entry = currentEntry();
      if (entry.kind === 'web') prepareEmbed(tab, entry, false);
      history.replaceState(snapshot(), '', hashForCurrent());
    }
    render();
    renderKept();
    primeReader();
    LumenStore.getBackground().then((blob) => { if (blob) applyBackground(blob); }).catch(() => {});
    loadThumbs();
    renderSetup();
  }

  boot();
})();
