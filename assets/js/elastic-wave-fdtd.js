/**
 * 2D Elastic Wave Equation (FDTD) Acoustic & Seismic Diffraction Sandbox (#2358)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ElasticWaveFDTD = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createWaveGrid(nx = 64, ny = 64, cSq = 0.22, damping = 0.995) {
    const pPrev = new Float32Array(nx * ny);
    const pCurr = new Float32Array(nx * ny);
    const pNext = new Float32Array(nx * ny);
    const barrier = new Uint8Array(nx * ny);

    function setSlitBarrier(colX, slitY0, slitY1) {
      for (let y = 0; y < ny; y++) {
        if (y < slitY0 || y > slitY1) barrier[y * nx + colX] = 1;
      }
    }

    function pulse(x, y, amp = 1.0) {
      if (x > 0 && x < nx - 1 && y > 0 && y < ny - 1 && !barrier[y * nx + x]) {
        pCurr[y * nx + x] += amp;
      }
    }

    function step() {
      for (let y = 1; y < ny - 1; y++) {
        for (let x = 1; x < nx - 1; x++) {
          const idx = y * nx + x;
          if (barrier[idx]) {
            pNext[idx] = 0;
            continue;
          }
          const lap =
            pCurr[(y - 1) * nx + x] +
            pCurr[(y + 1) * nx + x] +
            pCurr[y * nx + (x - 1)] +
            pCurr[y * nx + (x + 1)] -
            4 * pCurr[idx];
          pNext[idx] = (2 * pCurr[idx] - pPrev[idx] + cSq * lap) * damping;
        }
      }
      pPrev.set(pCurr);
      pCurr.set(pNext);
    }

    return { nx, ny, pCurr, barrier, setSlitBarrier, pulse, step };
  }

  function mountElasticWaveSandbox(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="ew-sandbox">
        <h2>2D Elastic Wave FDTD Diffraction Sandbox</h2>
        <canvas class="ew-canvas" width="320" height="320"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.ew-canvas');
    const ctx = canvas.getContext('2d');
    const grid = createWaveGrid(64, 64);
    grid.setSlitBarrier(32, 28, 36);
    grid.pulse(16, 32, 4.0);
    for (let i = 0; i < 30; i++) grid.step();

    const cw = canvas.width / grid.nx;
    const ch = canvas.height / grid.ny;
    for (let y = 0; y < grid.ny; y++) {
      for (let x = 0; x < grid.nx; x++) {
        const idx = y * grid.nx + x;
        if (grid.barrier[idx]) {
          ctx.fillStyle = '#475569';
        } else {
          const v = Math.max(-1, Math.min(1, grid.pCurr[idx]));
          const r = Math.round(128 + v * 127);
          ctx.fillStyle = `rgb(${r}, 128, ${255 - r})`;
        }
        ctx.fillRect(x * cw, y * ch, cw, ch);
      }
    }
    return { grid };
  }

  return { createWaveGrid, mountElasticWaveSandbox };
}));
