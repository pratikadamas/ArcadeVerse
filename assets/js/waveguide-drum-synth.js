/**
 * Interactive Waveguide-Mesh 2D Rectangular Drumhead Membrane Synth (#2387)
 * Pure Vanilla JS + 2D FDTD / Digital Waveguide Mesh, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WaveguideDrumSynth = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createDrumMesh(rows = 17, cols = 17, damping = 0.996, tension = 0.24) {
    const uPrev = new Float32Array(rows * cols);
    const uCurr = new Float32Array(rows * cols);
    const uNext = new Float32Array(rows * cols);

    function strike(r, c, amp = 1.0) {
      if (r <= 0 || r >= rows - 1 || c <= 0 || c >= cols - 1) return;
      uCurr[r * cols + c] += amp;
    }

    function step() {
      for (let r = 1; r < rows - 1; r++) {
        for (let c = 1; c < cols - 1; c++) {
          const idx = r * cols + c;
          const lap =
            uCurr[(r - 1) * cols + c] +
            uCurr[(r + 1) * cols + c] +
            uCurr[r * cols + (c - 1)] +
            uCurr[r * cols + (c + 1)] -
            4 * uCurr[idx];
          uNext[idx] = (2 * uCurr[idx] - uPrev[idx] + tension * lap) * damping;
        }
      }
      uPrev.set(uCurr);
      uCurr.set(uNext);
      return uCurr[Math.floor(rows / 2) * cols + Math.floor(cols / 2)];
    }

    function synthesize(numSamples = 1024, strikeR = Math.floor(rows / 2), strikeC = Math.floor(cols / 2)) {
      strike(strikeR, strikeC, 1.0);
      const out = new Float32Array(numSamples);
      for (let i = 0; i < numSamples; i++) {
        out[i] = step();
      }
      return out;
    }

    return { rows, cols, uCurr, strike, step, synthesize };
  }

  function mountWaveguideDrumSynth(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="wg-drum">
        <div class="wg-head">
          <h2>2D Waveguide Drumhead Synth</h2>
          <button type="button" class="wg-btn" data-action="strike">Strike Center</button>
        </div>
        <canvas class="wg-canvas" width="360" height="360"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.wg-canvas');
    const ctx = canvas.getContext('2d');
    const mesh = createDrumMesh(21, 21, 0.992, 0.24);

    function draw() {
      const cw = canvas.width / mesh.cols;
      const ch = canvas.height / mesh.rows;
      for (let r = 0; r < mesh.rows; r++) {
        for (let c = 0; c < mesh.cols; c++) {
          const v = Math.max(-1, Math.min(1, mesh.uCurr[r * mesh.cols + c]));
          const b = Math.round(128 + v * 127);
          ctx.fillStyle = `rgb(${b}, ${Math.round(128 - v * 60)}, ${255 - b})`;
          ctx.fillRect(c * cw, r * ch, cw, ch);
        }
      }
    }

    container.querySelector('[data-action="strike"]').addEventListener('click', () => {
      mesh.strike(10, 10, 1.0);
      for (let i = 0; i < 4; i++) mesh.step();
      draw();
    });
    draw();
    return { mesh, draw };
  }

  return { createDrumMesh, mountWaveguideDrumSynth };
}));
