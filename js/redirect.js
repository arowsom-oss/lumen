/* Runs from the head, before the page is drawn, when Chrome site search
   opens /?q=... . location.replace leaves no Lumen page in the back stack. */
(function () {
  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  if (!params.has('q')) {
    document.documentElement.removeAttribute('data-redirecting');
    return;
  }
  var raw = params.get('q');
  if (raw == null || !String(raw).trim()) {
    document.documentElement.removeAttribute('data-redirecting');
    return;
  }
  var settings = {};
  try { settings = JSON.parse(localStorage.getItem('lumen.settings') || '{}'); } catch (e) {}
  var result = window.LumenResolve.resolveQuery(raw, settings.engine || 'google');
  if (!result || !result.url) {
    document.documentElement.removeAttribute('data-redirecting');
    return;
  }
  var priv = /(?:^|;\s*)lumen_private=1(?:;|$)/.test(document.cookie);
  if (!priv) {
    try { window.LumenResolve.remember(result); } catch (e) {}
  }
  location.replace(result.url);
})();
