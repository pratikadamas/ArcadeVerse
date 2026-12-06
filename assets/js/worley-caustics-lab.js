/**
 * Real-Time Worley / Voronoi Cellular Caustics & Domain-Warped FBM Shader Lab (#2392)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WorleyCausticsLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function hash2D(ix, iy) {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    const m = Math.sin(ix * 269.5 + iy * 183.3) * 43758.5453123;
    return [n - Math.floor(n), m - Math.floor(m)];
  }

  function worleyF1F2(x, y, time = 0) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let f1 = 1e9;
    let f2 = 1e9;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx;
        const cy = iy + dy;
        const [rx, ry] = hash2D(cx, cy);
        const px = cx + 0.5 + 0.42 * Math.sin(time + rx * Math.PI * 2);
        const py = cy + 0.5 + 0.42 * Math.cos(time + ry * Math.PI * 2);
        const d = Math.hypot(px - x, py - y);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
    return { f1, f2, edge: f2 - f1 };
  }

  function renderCausticsBuffer(width, height, scale = 4, time = 0) {
    const buf = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = (x / width) * scale;
        const v = (y / height) * scale;
        const { f1, edge } = worleyF1F2(u, v, time);
        const caustic = Math.pow(Math.max(0, 1 - edge * 2.2), 2.5);
        const intensity = Math.min(255, Math.round((caustic * 0.85 + f1 * 0.15) * 255));
        const idx = (y * width + x) * 4;
        buf[idx] = Math.round(intensity * 0.35);
        buf[idx + 1] = Math.round(intensity * 0.82);
        buf[idx + 2] = intensity;
        buf[idx + 3] = 255;
      }
    }
    return buf;
  }

  function mountWorleyCausticsLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="wc-lab">
        <h2>Worley Cellular Caustics Lab</h2>
        <canvas class="wc-canvas" width="240" height="240"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.wc-canvas');
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(canvas.width, canvas.height);
    img.data.set(renderCausticsBuffer(canvas.width, canvas.height, 4.5, 0.4));
    ctx.putImageData(img, 0, 0);
    return { canvas };
  }

  return { worleyF1F2, renderCausticsBuffer, mountWorleyCausticsLab };
}));
