/* Map a selection box drawn on a letterboxed preview back to source pixels. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenCrop = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function containRect(stageW, stageH, imageW, imageH) {
    const scale = Math.min(stageW / imageW, stageH / imageH) || 1;
    const w = imageW * scale;
    const h = imageH * scale;
    return {
      x: (stageW - w) / 2,
      y: (stageH - h) / 2,
      w,
      h,
      scale
    };
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function selectionToPixels(selection, display, imageW, imageH) {
    if (!selection || !display || display.w <= 0 || display.h <= 0) return null;
    const x = ((selection.x - display.x) / display.w) * imageW;
    const y = ((selection.y - display.y) / display.h) * imageH;
    const w = (selection.w / display.w) * imageW;
    const h = (selection.h / display.h) * imageH;
    const left = clamp(Math.round(x), 0, Math.max(0, imageW - 1));
    const top = clamp(Math.round(y), 0, Math.max(0, imageH - 1));
    const width = clamp(Math.round(w), 1, imageW - left);
    const height = clamp(Math.round(h), 1, imageH - top);
    if (width < 2 || height < 2) return null;
    return { x: left, y: top, w: width, h: height };
  }

  return { containRect, selectionToPixels };
});
