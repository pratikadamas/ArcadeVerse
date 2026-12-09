/**
 * Real-Time Morphological Image Processing (Erosion, Dilation, Opening, Closing, Top-Hat) (#2689)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MorphologyVisionLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function erode(img, w, h, r = 1) {
    const out = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let minV = 255;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = Math.max(0, Math.min(w - 1, x + dx));
            const ny = Math.max(0, Math.min(h - 1, y + dy));
            minV = Math.min(minV, img[ny * w + nx]);
          }
        }
        out[y * w + x] = minV;
      }
    }
    return out;
  }

  function dilate(img, w, h, r = 1) {
    const out = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let maxV = 0;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = Math.max(0, Math.min(w - 1, x + dx));
            const ny = Math.max(0, Math.min(h - 1, y + dy));
            maxV = Math.max(maxV, img[ny * w + nx]);
          }
        }
        out[y * w + x] = maxV;
      }
    }
    return out;
  }

  function openOp(img, w, h, r = 1) { return dilate(erode(img, w, h, r), w, h, r); }
  function closeOp(img, w, h, r = 1) { return erode(dilate(img, w, h, r), w, h, r); }

  function topHat(img, w, h, r = 1) {
    const o = openOp(img, w, h, r);
    const out = new Uint8ClampedArray(w * h);
    for (let i = 0; i < out.length; i++) out[i] = Math.max(0, img[i] - o[i]);
    return out;
  }

  function mountMorphologyLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `<div class="mvl-lab"><h2>Mathematical Morphology Studio</h2><p>Erosion, Dilation, Opening, Closing, Top-Hat ready.</p></div>`;
    return { erode, dilate, openOp, closeOp, topHat };
  }

  return { erode, dilate, openOp, closeOp, topHat, mountMorphologyLab };
}));
