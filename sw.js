/* Rewrites the OpenSearch template to this site's real origin.
   Chrome asks for opensearch.xml as soon as it parses the page, so the first
   visit may still see the static file. The setup page's copy button is the
   address to paste either way. */
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!url.pathname.endsWith('/opensearch.xml')) return;
  let path = url.pathname.replace(/opensearch\.xml$/, '');
  if (!path.endsWith('/')) path += '/';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>Lumen</ShortName>
  <Description>Search the web with Lumen</Description>
  <InputEncoding>UTF-8</InputEncoding>
  <Url type="text/html" method="GET" template="${url.origin}${path}?q={searchTerms}"/>
</OpenSearchDescription>`;
  event.respondWith(new Response(xml, {
    headers: { 'Content-Type': 'application/opensearchdescription+xml; charset=utf-8' }
  }));
});
