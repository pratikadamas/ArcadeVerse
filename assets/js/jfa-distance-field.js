/**
 * Real-Time 2D Signed Distance Field (SDF) Jump-Flooding (JFA) Generator
 * Pure Vanilla JS + ImageData O(log N) Jump Flooding Algorithm (N/2..1 + 1+JFA).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.JFADistanceField = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createJFABuffer(size, seeds) {
    const sx = new Int32Array(size * size).fill(-1);
    const sy = new Int32Array(size * size).fill(-1);
    for (let i = 0; i < seeds.length; i++) {
      const x = Math.max(0, Math.min(size - 1, seeds[i].x));
      const y = Math.max(0, Math.min(size - 1, seeds[i].y));
      sx[y * size + x] = x;
      sy[y * size + x] = y;
    }
    return { size: size, sx: sx, sy: sy };
  }

  function jfaPass(buf, step) {
    const N = buf.size;
    const nextX = new Int32Array(buf.sx);
    const nextY = new Int32Array(buf.sy);

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const idx = y * N + x;
        let bestX = buf.sx[idx];
        let bestY = buf.sy[idx];
        let bestDistSq = bestX >= 0 ? (x - bestX) * (x - bestX) + (y - bestY) * (y - bestY) : Infinity;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy * step;
          if (ny < 0 || ny >= N) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx * step;
            if (nx < 0 || nx >= N) continue;
            const nIdx = ny * N + nx;
            const candX = buf.sx[nIdx];
            const candY = buf.sy[nIdx];
            if (candX < 0) continue;
            const d2 = (x - candX) * (x - candX) + (y - candY) * (y - candY);
            if (d2 < bestDistSq) {
              bestDistSq = d2;
              bestX = candX;
              bestY = candY;
            }
          }
        }
        nextX[idx] = bestX;
        nextY[idx] = bestY;
      }
    }
    buf.sx = nextX;
    buf.sy = nextY;
  }

  function computeJFA(size, seeds) {
    const buf = createJFABuffer(size, seeds);
    let step = Math.max(1, size >> 1);
    while (step >= 1) {
      jfaPass(buf, step);
      if (step === 1) break;
      step = Math.max(1, step >> 1);
    }
    // 1+JFA pass
    jfaPass(buf, 1);

    const dist = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        dist[idx] = buf.sx[idx] >= 0 ? Math.hypot(x - buf.sx[idx], y - buf.sy[idx]) : Infinity;
      }
    }
    return { dist: dist, sx: buf.sx, sy: buf.sy };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'jfa-lab-shell';

    const header = document.createElement('div');
    header.className = 'jfa-lab-header';
    header.innerHTML = '<h2>2D Jump-Flooding (JFA) SDF Generator</h2><p>O(log N) Euclidean Distance &amp; Voronoi Field</p>';

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    canvas.className = 'jfa-lab-canvas';

    root.appendChild(header);
    root.appendChild(canvas);
    container.appendChild(root);

    const res = computeJFA(128, [{ x: 32, y: 40 }, { x: 96, y: 80 }, { x: 60, y: 100 }]);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(128, 128);
    for (let i = 0; i < res.dist.length; i++) {
      const c = Math.max(0, Math.min(255, Math.round(res.dist[i] * 3)));
      img.data[i * 4] = c;
      img.data[i * 4 + 1] = 255 - c;
      img.data[i * 4 + 2] = 180;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return { render: function () {} };
  }

  return {
    computeJFA: computeJFA,
    initUI: initUI
  };
}));
