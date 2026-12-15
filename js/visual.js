/* Official image-search URLs only.

   Image addresses go straight to Google or Bing:
   https://lens.google.com/uploadbyurl?url=<encoded>
   https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:<encoded>

   Bing crops use Bing's public upload
   https://www.bing.com/images/search?view=detailv2&iss=sbiupload
   with form fields cbir=sbi and imageBin=<base64>. A December 2026 check,
   including a request that sent an Origin header, returned HTTP 302 to an
   insightsToken results URL.

   Google Lens's upload form (https://lens.google.com/upload, field
   encoded_image) returns HTTP 302 with no Origin header and HTTP 403 when a
   browser sends Origin, which every cross-origin form POST does. Crops are
   therefore copied to the clipboard and https://lens.google.com/ is opened
   for a normal paste. Nothing here relays, mirrors, or rewrites those hosts. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenVisual = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LENS_UPLOAD = 'https://lens.google.com/upload';
  const LENS_BY_URL = 'https://lens.google.com/uploadbyurl';
  const LENS_HOME = 'https://lens.google.com/';
  const LENS_REACH = 'https://lens.google.com/';
  const BING_UPLOAD = 'https://www.bing.com/images/search?view=detailv2&iss=sbiupload';
  const BING_HOME = 'https://www.bing.com/visualsearch';
  const BING_REACH = 'https://www.bing.com/';

  function lensUrlForImage(imageUrl) {
    return LENS_BY_URL + '?url=' + encodeURIComponent(imageUrl);
  }

  function bingUrlForImage(imageUrl) {
    return 'https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:' +
      encodeURIComponent(imageUrl);
  }

  function destinationForImage(provider, imageUrl) {
    if (provider === 'bing') return bingUrlForImage(imageUrl);
    return lensUrlForImage(imageUrl);
  }

  function unreachableMessage(provider) {
    if (provider === 'bing') return "Bing couldn't be reached on this network";
    return "Google Lens couldn't be reached on this network";
  }

  function reachUrl(provider) {
    return provider === 'bing' ? BING_REACH : LENS_REACH;
  }

  function homeUrl(provider) {
    return provider === 'bing' ? BING_HOME : LENS_HOME;
  }

  return {
    LENS_UPLOAD,
    LENS_BY_URL,
    LENS_HOME,
    BING_UPLOAD,
    BING_HOME,
    lensUrlForImage,
    bingUrlForImage,
    destinationForImage,
    unreachableMessage,
    reachUrl,
    homeUrl
  };
});
