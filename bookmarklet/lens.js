/* Lumen "Lens anywhere" bookmarklet.
   Drag the Lens link from the portal onto the bookmarks bar, then click it
   on any ordinary web page. It only talks to lens.google.com and www.bing.com.
   Styles are set from script (element.style) so a page that blocks <style>
   tags can still show the overlay. A page with a strict script-src may refuse
   to run the bookmarklet at all; that limit is noted in Setup. */
(function () {
  if (window.__lumenLens) {
    window.__lumenLens.remove();
    return;
  }

  var LENS_HOME = 'https://lens.google.com/';
  var BING_UPLOAD = 'https://www.bing.com/images/search?view=detailv2&iss=sbiupload';
  var provider = 'bing';
  var imageMode = false;
  var removed = false;

  function el(tag, css, text) {
    var node = document.createElement(tag);
    if (css) Object.assign(node.style, css);
    if (text) node.textContent = text;
    return node;
  }

  var root = el('div', {
    position: 'fixed',
    zIndex: '2147483646',
    top: '12px',
    right: '12px',
    width: '280px',
    background: '#2d332c',
    color: '#e3e6dc',
    borderRadius: '16px',
    padding: '14px',
    boxShadow: '0 12px 40px rgba(0,0,0,.45)',
    fontFamily: 'Roboto, "Segoe UI", system-ui, sans-serif',
    fontSize: '14px',
    lineHeight: '1.4'
  });
  root.id = 'lumen-lens-root';

  var title = el('div', { fontWeight: '500', fontSize: '16px', marginBottom: '4px' }, 'Search a picture');
  var status = el('div', { color: '#a8b0a4', fontSize: '13px', marginBottom: '10px' }, 'Bing opens the results. Capture this tab, or click an image.');
  var row = el('div', { display: 'flex', gap: '8px', marginBottom: '10px' });

  function pill(label, filled) {
    return el('button', {
      font: 'inherit',
      fontWeight: '500',
      borderRadius: '999px',
      padding: '8px 12px',
      cursor: 'pointer',
      border: filled ? '1px solid transparent' : '1px solid #8d9588',
      background: filled ? '#a6d49a' : 'transparent',
      color: filled ? '#0f2a14' : '#a6d49a'
    }, label);
  }

  var capBtn = pill('Capture tab', true);
  var imgBtn = pill('Click an image', false);
  var lensBtn = pill('Lens', false);
  var bingBtn = pill('Bing', true);
  var closeBtn = pill('Close', false);
  row.appendChild(capBtn);
  row.appendChild(imgBtn);
  var prow = el('div', { display: 'flex', gap: '8px', flexWrap: 'wrap' });
  prow.appendChild(bingBtn);
  prow.appendChild(lensBtn);
  prow.appendChild(closeBtn);
  root.appendChild(title);
  root.appendChild(status);
  root.appendChild(row);
  root.appendChild(prow);

  var highlight = el('div', {
    position: 'fixed',
    zIndex: '2147483645',
    pointerEvents: 'none',
    border: '2px solid #a6d49a',
    borderRadius: '4px',
    display: 'none'
  });

  function setProvider(next) {
    provider = next;
    lensBtn.style.background = next === 'lens' ? '#a6d49a' : 'transparent';
    lensBtn.style.color = next === 'lens' ? '#0f2a14' : '#a6d49a';
    bingBtn.style.background = next === 'bing' ? '#a6d49a' : 'transparent';
    bingBtn.style.color = next === 'bing' ? '#0f2a14' : '#a6d49a';
  }

  function imageUrlOf(img) {
    var src = img.currentSrc || img.src || '';
    if (!src) return null;
    try {
      var url = new URL(src, location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
    } catch (e) {}
    return null;
  }

  function openOfficial(url) {
    window.open(url, '_blank', 'noopener');
  }

  function destinationFor(url) {
    if (provider === 'bing') {
      return 'https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:' + encodeURIComponent(url);
    }
    return 'https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(url);
  }

  function sendImageUrl(url) {
    openOfficial(destinationFor(url));
    status.textContent = provider === 'bing' ? 'Opened Bing visual search.' : 'Opened Google Lens.';
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result).split(',')[1]); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(blob);
    });
  }

  function postPrepared(blob, b64) {
    if (provider !== 'bing') {
      var tab = window.open('about:blank', '_blank');
      var go = function (copied) {
        if (tab && !tab.closed) tab.location = LENS_HOME;
        else openOfficial(LENS_HOME);
        status.textContent = copied
          ? 'Press Ctrl+V in the Google tab. The picture is copied.'
          : 'Google Lens is open. The copy was blocked — drag the picture onto that page.';
      };
      try {
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () {
          go(true);
        }, function () {
          go(false);
        });
      } catch (e) {
        go(false);
      }
      return;
    }
    var form = document.createElement('form');
    form.method = 'POST';
    form.target = '_blank';
    form.enctype = 'multipart/form-data';
    form.style.display = 'none';
    form.action = BING_UPLOAD;
    var cbir = document.createElement('input');
    cbir.name = 'cbir';
    cbir.value = 'sbi';
    var bin = document.createElement('input');
    bin.name = 'imageBin';
    bin.value = b64 || '';
    form.appendChild(cbir);
    form.appendChild(bin);
    document.body.appendChild(form);
    form.submit();
    form.remove();
    status.textContent = 'Opened Bing visual search.';
  }

  function contain(stageW, stageH, imageW, imageH) {
    var scale = Math.min(stageW / imageW, stageH / imageH) || 1;
    var w = imageW * scale;
    var h = imageH * scale;
    return { x: (stageW - w) / 2, y: (stageH - h) / 2, w: w, h: h };
  }

  function openCrop(bitmapUrl, imageW, imageH) {
    var stage = el('div', {
      position: 'fixed',
      zIndex: '2147483647',
      inset: '0',
      background: '#1b1f1b',
      cursor: 'crosshair'
    });
    var img = el('img', { position: 'absolute', userSelect: 'none' });
    img.src = bitmapUrl;
    img.draggable = false;
    var box = el('div', {
      position: 'absolute',
      display: 'none',
      border: '2px solid #a6d49a',
      boxShadow: '0 0 0 9999px rgba(0,0,0,.55)'
    });
    var bar = el('div', {
      position: 'absolute',
      left: '0',
      right: '0',
      bottom: '16px',
      display: 'flex',
      justifyContent: 'center',
      gap: '8px',
      zIndex: '2'
    });
    var cancel = pill('Cancel', false);
    var use = pill(provider === 'bing' ? 'Search with Bing' : 'Search with Lens', true);
    use.disabled = true;
    use.style.opacity = '0.5';
    var readyBlob = null;
    var readyB64 = null;
    bar.appendChild(cancel);
    bar.appendChild(use);
    stage.appendChild(img);
    stage.appendChild(box);
    stage.appendChild(bar);
    document.documentElement.appendChild(stage);

    var display = { x: 0, y: 0, w: imageW, h: imageH };
    var sel = null;
    var drag = null;

    function layout() {
      display = contain(stage.clientWidth, stage.clientHeight - 72, imageW, imageH);
      Object.assign(img.style, {
        left: display.x + 'px',
        top: display.y + 'px',
        width: display.w + 'px',
        height: display.h + 'px'
      });
      if (sel) place();
    }

    function place() {
      box.style.display = 'block';
      box.style.left = sel.x + 'px';
      box.style.top = sel.y + 'px';
      box.style.width = sel.w + 'px';
      box.style.height = sel.h + 'px';
      var ready = sel.w > 12 && sel.h > 12 && readyBlob && (provider !== 'bing' || readyB64);
      use.disabled = !ready;
      use.style.opacity = ready ? '1' : '0.5';
    }

    function point(ev) {
      var rect = stage.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    stage.addEventListener('pointerdown', function (ev) {
      if (ev.target === cancel || ev.target === use) return;
      var p = point(ev);
      drag = { x: p.x, y: p.y };
      sel = { x: p.x, y: p.y, w: 0, h: 0 };
      place();
      stage.setPointerCapture(ev.pointerId);
    });
    stage.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      var p = point(ev);
      sel = {
        x: Math.min(drag.x, p.x),
        y: Math.min(drag.y, p.y),
        w: Math.abs(p.x - drag.x),
        h: Math.abs(p.y - drag.y)
      };
      place();
    });
    var prep = 0;
    function prepareSelection() {
      var ticket = ++prep;
      readyBlob = null;
      readyB64 = null;
      if (!sel || sel.w < 12 || sel.h < 12) return;
      var sx = ((sel.x - display.x) / display.w) * imageW;
      var sy = ((sel.y - display.y) / display.h) * imageH;
      var sw = (sel.w / display.w) * imageW;
      var sh = (sel.h / display.h) * imageH;
      var left = Math.max(0, Math.round(sx));
      var top = Math.max(0, Math.round(sy));
      var width = Math.max(1, Math.round(sw));
      var height = Math.max(1, Math.round(sh));
      var canvas = document.createElement('canvas');
      var source = new Image();
      source.onload = function () {
        if (ticket !== prep) return;
        canvas.width = Math.min(width, source.naturalWidth - left);
        canvas.height = Math.min(height, source.naturalHeight - top);
        if (canvas.width < 2 || canvas.height < 2) return;
        canvas.getContext('2d').drawImage(source, left, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(function (blob) {
          if (ticket !== prep || !blob) return;
          readyBlob = blob;
          if (provider === 'bing') blobToBase64(blob).then(function (b64) {
            if (ticket !== prep) return;
            readyB64 = b64;
            place();
          });
          else place();
        }, provider === 'bing' ? 'image/jpeg' : 'image/png', 0.86);
      };
      source.src = bitmapUrl;
    }

    stage.addEventListener('pointerup', function () {
      drag = null;
      prepareSelection();
    });

    function closeCrop() {
      URL.revokeObjectURL(bitmapUrl);
      stage.remove();
      root.style.display = 'block';
    }
    cancel.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      closeCrop();
    });
    use.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (!readyBlob || (provider === 'bing' && !readyB64)) {
        status.textContent = 'Draw a box, then search.';
        return;
      }
      var blob = readyBlob;
      var b64 = readyB64;
      stage.remove();
      URL.revokeObjectURL(bitmapUrl);
      root.style.display = 'block';
      postPrepared(blob, b64);
    });
    layout();
    window.addEventListener('resize', layout);
  }

  function grabFrame(stream) {
    var video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    video.playsInline = true;
    return video.play().then(function () {
      return new Promise(function (resolve) {
        function draw() {
          if (!video.videoWidth) {
            requestAnimationFrame(draw);
            return;
          }
          var canvas = document.createElement('canvas');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          canvas.getContext('2d').drawImage(video, 0, 0);
          stream.getTracks().forEach(function (track) { track.stop(); });
          canvas.toBlob(function (blob) {
            resolve({ blob: blob, w: canvas.width, h: canvas.height });
          }, 'image/jpeg', 0.92);
        }
        draw();
      });
    });
  }

  capBtn.addEventListener('click', function () {
    imageMode = false;
    status.textContent = 'Choose this tab in the capture dialog.';
    root.style.display = 'none';
    var options = { video: true, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' };
    var ask = navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia;
    if (!ask) {
      root.style.display = 'block';
      status.textContent = 'This browser does not offer screen capture here.';
      return;
    }
    navigator.mediaDevices.getDisplayMedia(options).then(grabFrame).then(function (shot) {
      if (!shot || !shot.blob) throw new Error('empty');
      openCrop(URL.createObjectURL(shot.blob), shot.w, shot.h);
    }).catch(function () {
      root.style.display = 'block';
      status.textContent = 'Capture was cancelled. You can still click an image.';
    });
  });

  imgBtn.addEventListener('click', function () {
    imageMode = !imageMode;
    imgBtn.style.background = imageMode ? '#a6d49a' : 'transparent';
    imgBtn.style.color = imageMode ? '#0f2a14' : '#a6d49a';
    status.textContent = imageMode ? 'Click any image on the page. Esc cancels.' : 'Capture this tab, or click an image.';
  });
  lensBtn.addEventListener('click', function () { setProvider('lens'); });
  bingBtn.addEventListener('click', function () { setProvider('bing'); });

  function onMove(ev) {
    if (!imageMode) {
      highlight.style.display = 'none';
      return;
    }
    var img = ev.target && ev.target.closest ? ev.target.closest('img') : null;
    if (!img) {
      highlight.style.display = 'none';
      return;
    }
    var rect = img.getBoundingClientRect();
    highlight.style.display = 'block';
    highlight.style.left = rect.left + 'px';
    highlight.style.top = rect.top + 'px';
    highlight.style.width = rect.width + 'px';
    highlight.style.height = rect.height + 'px';
  }

  function onClick(ev) {
    if (!imageMode) return;
    var img = ev.target && ev.target.closest ? ev.target.closest('img') : null;
    if (!img || root.contains(img)) return;
    var url = imageUrlOf(img);
    if (!url) {
      status.textContent = 'That image has no public address. Use Capture tab instead.';
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    sendImageUrl(url);
  }

  function onKey(ev) {
    if (ev.key === 'Escape') remove();
  }

  function remove() {
    removed = true;
    imageMode = false;
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    highlight.remove();
    root.remove();
    window.__lumenLens = null;
  }

  closeBtn.addEventListener('click', remove);
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  document.documentElement.appendChild(highlight);
  document.documentElement.appendChild(root);
  window.__lumenLens = { remove: remove, setProvider: setProvider };
})();
