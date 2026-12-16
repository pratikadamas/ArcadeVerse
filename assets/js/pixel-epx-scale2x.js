/* ============================================================================
 * ArcadeVerse — EPX / Scale2x Pixel-Art Edge Upscaling Kernel Bench
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PixelEpxScale2x = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  /**
   * Apply Eric Johnston EPX / AdvMAME Scale2x on a W x H Uint32Array pixel buffer.
   * Returns a new Uint32Array of size (2*W) * (2*H).
   */
  function scale2x(src, w, h) {
    const outW = w * 2;
    const outH = h * 2;
    const dst = new Uint32Array(outW * outH);
    const at = (x, y) => src[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const P = at(x, y);
        const A = at(x, y - 1);
        const B = at(x + 1, y);
        const C = at(x - 1, y);
        const D = at(x, y + 1);

        let p1 = P;
        let p2 = P;
        let p3 = P;
        let p4 = P;

        if (C === A && C !== D && A !== B) p1 = A;
        if (A === B && A !== C && B !== D) p2 = B;
        if (D === C && D !== B && C !== A) p3 = C;
        if (B === D && B !== A && D !== C) p4 = D;

        const ox = x * 2;
        const oy = y * 2;
        dst[oy * outW + ox] = p1;
        dst[oy * outW + ox + 1] = p2;
        dst[(oy + 1) * outW + ox] = p3;
        dst[(oy + 1) * outW + ox + 1] = p4;
      }
    }
    return dst;
  }

  function nearest2x(src, w, h) {
    const outW = w * 2;
    const dst = new Uint32Array(outW * h * 2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const P = src[y * w + x];
        const ox = x * 2;
        const oy = y * 2;
        dst[oy * outW + ox] = P;
        dst[oy * outW + ox + 1] = P;
        dst[(oy + 1) * outW + ox] = P;
        dst[(oy + 1) * outW + ox + 1] = P;
      }
    }
    return dst;
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('PixelEpxScale2x: container not found');

    const W = options.size || 16;
    const H = W;
    const grid = new Uint32Array(W * H);
    // Seed a 45-degree diagonal stair-step pattern
    for (let i = 2; i < W - 2; i++) {
      grid[i * W + i] = 0xff38bdf8;
      grid[i * W + (i - 1)] = 0xff0284c7;
    }

    el.classList.add('av-epx-lab');
    el.innerHTML = `
      <div class="av-epx-toolbar">
        <button type="button" data-action="clear" class="av-epx-btn">Clear Sprite</button>
        <span class="av-epx-status">Draw on left 16x16 grid to compare Nearest vs. EPX Scale2x.</span>
      </div>
      <div class="av-epx-panes">
        <canvas class="av-epx-src" width="256" height="256"></canvas>
        <canvas class="av-epx-dst" width="256" height="256"></canvas>
      </div>
    `;

    const srcCanvas = el.querySelector('.av-epx-src');
    const dstCanvas = el.querySelector('.av-epx-dst');
    const sctx = srcCanvas.getContext('2d');
    const dctx = dstCanvas.getContext('2d');
    let drawing = false;

    function render() {
      const cell = srcCanvas.width / W;
      sctx.clearRect(0, 0, srcCanvas.width, srcCanvas.height);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const col = grid[y * W + x];
          if (col) {
            sctx.fillStyle = '#38bdf8';
            sctx.fillRect(x * cell, y * cell, cell, cell);
          }
        }
      }

      const scaled = scale2x(grid, W, H);
      const dCell = dstCanvas.width / (W * 2);
      dctx.clearRect(0, 0, dstCanvas.width, dstCanvas.height);
      for (let y = 0; y < H * 2; y++) {
        for (let x = 0; x < W * 2; x++) {
          if (scaled[y * (W * 2) + x]) {
            dctx.fillStyle = '#38bdf8';
            dctx.fillRect(x * dCell, y * dCell, dCell, dCell);
          }
        }
      }
    }

    const paint = (e) => {
      const r = srcCanvas.getBoundingClientRect();
      const x = Math.floor(((e.clientX - r.left) / r.width) * W);
      const y = Math.floor(((e.clientY - r.top) / r.height) * H);
      if (x >= 0 && x < W && y >= 0 && y < H) {
        grid[y * W + x] = 0xff38bdf8;
        render();
      }
    };

    srcCanvas.addEventListener('pointerdown', (e) => { drawing = true; paint(e); });
    srcCanvas.addEventListener('pointermove', (e) => { if (drawing) paint(e); });
    window.addEventListener('pointerup', () => { drawing = false; });
    el.querySelector('[data-action="clear"]').addEventListener('click', () => {
      grid.fill(0);
      render();
    });

    render();
    return { grid, render };
  }

  return { scale2x, nearest2x, mount };
});
