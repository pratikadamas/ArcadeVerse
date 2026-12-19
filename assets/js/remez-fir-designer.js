(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeRemezFirDesigner = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function besselI0(x) {
    let sum = 1.0;
    let term = 1.0;
    const halfX = x / 2;
    for (let k = 1; k <= 20; k++) {
      term *= (halfX / k) * (halfX / k);
      sum += term;
      if (term < 1e-12 * sum) break;
    }
    return sum;
  }

  function kaiserWindow(N, beta) {
    const w = new Float64Array(N);
    const denom = besselI0(beta);
    const mid = (N - 1) / 2;
    for (let n = 0; n < N; n++) {
      const r = (n - mid) / mid;
      const arg = Math.max(0, 1 - r * r);
      w[n] = besselI0(beta * Math.sqrt(arg)) / denom;
    }
    return w;
  }

  function blackmanHarrisWindow(N) {
    const w = new Float64Array(N);
    const a0 = 0.35875, a1 = 0.48829, a2 = 0.14128, a3 = 0.01168;
    for (let n = 0; n < N; n++) {
      const p = (2 * Math.PI * n) / (N - 1);
      w[n] = a0 - a1 * Math.cos(p) + a2 * Math.cos(2 * p) - a3 * Math.cos(3 * p);
    }
    return w;
  }

  function designLinearPhaseFIR(options) {
    const opts = options || {};
    let taps = Math.max(5, Math.floor(opts.taps || 31));
    if (taps % 2 === 0) taps += 1;
    const fc = Math.min(0.49, Math.max(0.01, Number(opts.cutoffNorm || 0.25)));
    const beta = Math.max(0, Number(opts.beta != null ? opts.beta : 6.0));
    const windowType = opts.windowType === 'blackman-harris' ? 'blackman-harris' : 'kaiser';

    const win = windowType === 'blackman-harris' ? blackmanHarrisWindow(taps) : kaiserWindow(taps, beta);
    const h = new Float64Array(taps);
    const mid = (taps - 1) / 2;
    let sum = 0;

    for (let n = 0; n < taps; n++) {
      const m = n - mid;
      const sinc = m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m);
      h[n] = sinc * win[n];
      sum += h[n];
    }

    if (Math.abs(sum) > 1e-12) {
      for (let n = 0; n < taps; n++) h[n] /= sum;
    }
    return h;
  }

  function computeMagnitudeResponseDb(h, numBins) {
    const bins = Math.max(32, numBins || 256);
    const magDb = new Float64Array(bins);
    const N = h.length;
    for (let k = 0; k < bins; k++) {
      const w = (Math.PI * k) / (bins - 1);
      let re = 0, im = 0;
      for (let n = 0; n < N; n++) {
        re += h[n] * Math.cos(w * n);
        im -= h[n] * Math.sin(w * n);
      }
      const mag = Math.sqrt(re * re + im * im);
      magDb[k] = 20 * Math.log10(Math.max(1e-6, mag));
    }
    return magDb;
  }

  function foldSymmetricTaps(h) {
    const half = Math.ceil(h.length / 2);
    const folded = new Float64Array(half);
    for (let i = 0; i < half; i++) folded[i] = h[i];
    return folded;
  }

  function mount(container) {
    if (!container) return null;
    container.innerHTML = `
      <div class="rfir-shell">
        <div class="rfir-head">
          <h3>Linear-Phase FIR Filter Designer</h3>
          <span class="rfir-badge">Windowed-Sinc</span>
        </div>
        <canvas class="rfir-canvas" width="720" height="280"></canvas>
        <div class="rfir-controls">
          <label>Cutoff (fc): <input type="range" class="rfir-fc" min="0.05" max="0.45" step="0.01" value="0.22"></label>
          <label>Kaiser Beta: <input type="range" class="rfir-beta" min="1" max="10" step="0.5" value="6"></label>
          <label>Taps: <input type="range" class="rfir-taps" min="15" max="63" step="2" value="31"></label>
        </div>
      </div>
    `;
    const canvas = container.querySelector('.rfir-canvas');
    const ctx = canvas.getContext('2d');
    const fcIn = container.querySelector('.rfir-fc');
    const betaIn = container.querySelector('.rfir-beta');
    const tapsIn = container.querySelector('.rfir-taps');

    function render() {
      const h = designLinearPhaseFIR({
        cutoffNorm: parseFloat(fcIn.value),
        beta: parseFloat(betaIn.value),
        taps: parseInt(tapsIn.value, 10)
      });
      const db = computeMagnitudeResponseDb(h, 256);
      const W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < db.length; i++) {
        const x = (i / (db.length - 1)) * W;
        const y = H - ((Math.max(-100, Math.min(6, db[i])) + 100) / 106) * (H - 20) - 10;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    [fcIn, betaIn, tapsIn].forEach((el) => el.addEventListener('input', render));
    render();
    return { render };
  }

  return {
    besselI0,
    kaiserWindow,
    blackmanHarrisWindow,
    designLinearPhaseFIR,
    computeMagnitudeResponseDb,
    foldSymmetricTaps,
    mount
  };
}));
