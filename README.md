# Lumen

Lumen is a start page that runs inside a browser tab. It is meant for a school Chromebook, where you can open a website but cannot install a desktop app. There is no installer. Open the site, and Chrome is the browser.

An Electron app (a separate Mac, Windows, and Linux program) was the first idea. A managed Chromebook cannot install that, so this site is the project. Nothing here is a proxy, a mirror, or a way around a school filter. If a site is blocked, Lumen says so and stops.

## Open it

On the Chromebook, open the published link in Chrome. You do not install Node, and you do not download a file.

The live site is https://arowsom-oss.github.io/lumen/.

To run the same files on your own computer:

1. Install [Node.js](https://nodejs.org/) only if you want the tests. Opening the site needs Python 3, which macOS and many Linux systems already have. ChromeOS can use the Linux terminal if your admin has turned it on (Settings, Advanced, Developers, Linux development environment). School admins often leave that off.
2. In this folder, run:

```bash
python3 -m http.server 4173
```

3. Open `http://127.0.0.1:4173/`.

Do not open `index.html` as a file (`file://`). Screen capture and the clipboard need a normal web address.

`npm start` runs that same Python server.

## Use Lumen from Chrome's address bar

This is a site search, the same kind of shortcut as the ones in Chrome's settings.

1. Open `chrome://settings/searchEngines`.
2. Beside **Site search**, click **Add**.
3. Name: `Lumen`
4. Shortcut: `lumen`
5. URL with %s in place of query: open Lumen, go to **Setup**, and click **Copy**.

The copied value looks like this, with your real address in front:

```text
https://your-lumen-address/?q=%s
```

On your own computer, while the Python server is running, that line is:

```text
http://127.0.0.1:4173/?q=%s
```

6. Click **Add**. In the address bar, type `lumen`, press Tab, then your search or a link.

What the query does:

- `example.com` or `https://example.com/page` opens that site.
- `!yt cats` opens YouTube's search. `!b` is Bing, `!ddg` is DuckDuckGo, `!g` is Google.
- `!lens` opens Google Lens. `!lens` plus an image address opens that image in Lens.
- Anything else searches with the engine you picked. Bing is the default, and from Lumen's own address bar those results stay on the page. Google, DuckDuckGo, Ecosia, and Brave open a Chrome tab.

The redirect happens before the page draws. Private mode does not save that search.

Chrome can also notice an OpenSearch description. On the first visit that file has no address in it, so the suggestion may be missing. After you have opened Lumen once, a service worker fills in the real address. The **Copy** button is the line to trust.

## Picture search

The home page keeps the picture and shows the matches underneath it. Nothing about the search opens another tab.

- **Answer** is on by default. Lumen reads the picture on this Chromebook and, when it is a math problem, shows the answer and the steps above Bing's similar pages. Those pages can be a different problem. Each answer is kept in a row on this page, so you can take the next picture without losing the last one. **Camp** asks once which screen to share, then keeps reading that screen and stacks a new answer when it changes. **Capture screen** is one picture. Turn **Answer** off if you only want the similar pages. **Code** runs a snippet in a box that cannot see bookmarks or history.
- **Capture screen** (or Alt+L) asks Chrome which screen to share. That picker is Chrome's, and it is the only step that leaves this page. When it closes, the picture, the answer, and the matches are all here.
- Choose a picture, drop one, or paste one with Ctrl+V. Same thing: the picture stays, and the matches load on this page. **Crop** narrows the picture on this page and searches that box. Pasting an image link uses the link instead of a copy of the file.
- An image link opens the official page directly:
  - Google Lens: `https://lens.google.com/uploadbyurl?url=` plus the address
  - Bing: `https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:` plus the address
- A crop sent to Bing is posted to Bing's own upload (`iss=sbiupload`, fields `cbir` and `imageBin`). That is Bing's normal form, not a relay.
- The matches are Bing's visual search, shown in the page. Bing blocks Google Lens from accepting a picture posted by another site, so the start page no longer sends you there.
- If Bing can't be reached, Lumen shows "Bing couldn't be reached on this network" and does not send the picture somewhere else.

Recent crops are kept on this device only (up to 8). Private mode does not keep them.

Chrome already has its own command: right-click an image and look for **Search image with Google Lens**. That does not need Lumen.

### Lens on other sites

Drag the **Search** button to Chrome's bookmarks bar. On another page, click it. The overlay can capture that tab, or you can click an image that has a normal `http` or `https` address. Bing is selected, so the picture search finishes on Bing.

A page with a strict Content-Security-Policy (`script-src`) will not run the bookmarklet. Use Chrome's own Lens menu there.

## Pages inside Lumen

The tab strip, Back, Forward, and Reload move through Lumen's own views and through pages it was able to show. Lumen tries every page in this tab first. Typing a search uses Bing, and the results stay under the address bar. Google, DuckDuckGo, Ecosia, Brave, YouTube's site, and Bing's homepage tell Chrome not to allow that, so those open in a Chrome tab. Wikipedia, Desmos, GeoGebra, OpenStax, and Project Gutenberg stay here. A YouTube video link opens YouTube's player on this page. Lumen does not rewrite a site to force it in, and it cannot run a second browser such as Chromium inside the tab.

A site that does allow embedding can still send this tab somewhere else. Use the browser Back button to return.

## Bookmarks, history, and themes

Bookmarks can have a folder name. **Import** reads a Chrome bookmarks HTML file (the export from `chrome://bookmarks`). **Export** downloads one. `javascript:` links are ignored.

History records searches and opened links on this device. You can search it and clear it. It is not Chrome's history.

Settings has light, dark, and system theme, an accent color, a background color, and a background image. The dark theme follows the green Material look of ChromeOS settings. The light theme is the same idea on a pale green page.

**Private** is a session cookie. Lumen stops saving history and crops until the browser closes. It does not delete what is already saved, and it is not Chrome Incognito. Open an Incognito window when you need that.

The ad control only hides bookmarks and history whose host is a known ad network, and it strips common tracking parameters (`utm_*`, `fbclid`, `gclid`, and similar) from links Lumen opens. It cannot block ads on other sites or inside a framed page. A web page is not allowed to do that.

## Keyboard

- Ctrl or Cmd+T: new Lumen tab
- Ctrl or Cmd+W: close the Lumen tab (Chrome may take this shortcut itself)
- Ctrl or Cmd+L, or `/` when you are not typing: address bar
- Ctrl or Cmd+R on a framed page: reload that frame
- Alt+L: capture
- Escape: close a crop, menu, dialog, or Blocks after the mouse is released

## Blocks

**Blocks** opens a little first-person world on this page. Click the picture to look around. WASD walks, Space jumps, Shift is slow, and F flies. Left click breaks the block you are looking at. Right click places the block you picked. The number keys choose a block. The world is saved on this device. **New world** starts another one. Private mode does not save it.

## What this cannot do

These were part of the desktop idea and do not exist here:

- A separate app window, real browser tabs, or Mac and Windows installers
- An ad blocker that sees every request (`webRequest` and a filter list)
- A private window with its own empty storage
- A Chrome extension (managed Chromebooks usually forbid those)
- A proxy that fetches other websites for you

## Files

- `index.html`, `css/app.css`, `js/app.js` — the page
- `js/resolve.js`, `js/redirect.js` — address bar and the `?q=` redirect
- `js/visual.js` — the official Lens and Bing addresses
- `js/embed.js` — which hosts usually allow or refuse an embedded view
- `bookmarklet/lens.js` — the drag-to-bookmarks-bar script
- `js/bookmarks.js`, `js/store.js`, `js/adfilter.js`, `js/crop.js` — data and small helpers
- `sw.js`, `opensearch.xml` — OpenSearch address after the first visit

## Tests

```bash
npm install
npm test
```

`npm test` checks the address-bar rules, bookmark import, and the Lens and Bing URLs. It does not need a browser.

`node tests/browser.mjs` opens Chrome and checks embedding, the redirect, the bookmarklet, a Lens crop (clipboard and `lens.google.com`), and a Bing crop upload. It needs Google Chrome and the `playwright-core` package from `npm install`.
