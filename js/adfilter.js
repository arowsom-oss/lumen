/* A page cannot block ads in other tabs. This list only hides bookmarks and
   history entries that point at well-known ad networks, and it is the same
   idea as a short hosts file. It is not EasyList and it does not touch
   iframes or other Chrome tabs. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenAds = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const AD_HOSTS = [
    'doubleclick.net',
    'googlesyndication.com',
    'googleadservices.com',
    'adservice.google.com',
    'adnxs.com',
    'amazon-adsystem.com',
    'taboola.com',
    'outbrain.com',
    'criteo.com',
    'criteo.net',
    'scorecardresearch.com',
    'moatads.com',
    'pubmatic.com',
    'rubiconproject.com',
    'openx.net',
    'casalemedia.com',
    'advertising.com',
    'adsrvr.org',
    'demdex.net',
    'bluekai.com',
    'quantserve.com',
    'serving-sys.com',
    'media.net',
    'revcontent.com',
    'mgid.com',
    'zedo.com',
    'adform.net',
    'smartadserver.com',
    'contextweb.com',
    'lijit.com',
    'bidswitch.net',
    'tapad.com',
    'mathtag.com',
    'adroll.com',
    'sharethrough.com',
    'teads.tv',
    'triplelift.com',
    'yieldmo.com',
    '2mdn.net',
    'hotjar.com',
    'mixpanel.com',
    'segment.io',
    'segment.com'
  ];

  function hostOf(url) {
    try {
      return new URL(url).hostname.toLowerCase().replace(/\.$/, '');
    } catch (e) {
      return '';
    }
  }

  function isAdHost(hostname) {
    let host = String(hostname || '').toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
    if (!host) return false;
    while (host) {
      if (AD_HOSTS.indexOf(host) !== -1) return true;
      const dot = host.indexOf('.');
      if (dot === -1) break;
      host = host.slice(dot + 1);
    }
    return false;
  }

  function isAdUrl(url) {
    return isAdHost(hostOf(url));
  }

  return { AD_HOSTS, hostOf, isAdHost, isAdUrl };
});
