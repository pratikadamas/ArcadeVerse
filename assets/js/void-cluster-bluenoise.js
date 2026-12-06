/**
 * Blue-Noise Void-and-Cluster Dither Matrix Generator
 * Ulichney's void-and-cluster algorithm on a torus, compared against Bayer
 * ordered dithering and white-noise dithering, with a 2D FFT radial power
 * spectrum that shows the low-frequency suppression of blue noise.
 * ArcadeVerse - Pure Vanilla JavaScript, no external libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   mulberry32, gaussianKernel, energyField - seeded PRNG and toroidal energy
 *   generateVoidCluster                     - rank matrix 0..N^2-1 + threshold map
 *   bayerMatrix, whiteNoiseMatrix           - comparison matrices
 *   fft2d, radialSpectrum, blueNoiseStats   - spectral measures
 *   mount                                   - canvas drawing, controls, aria-live
 */

(function (global) {
  'use strict';

  // ---------------------------------------------------------------- engine

  const DEFAULT_SIGMA = 1.5;
  const KERNEL_CUTOFF = 1e-7;
  const MAX_SIZE = 64;

  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function checkSize(n) {
    if (!Number.isInteger(n) || n < 2 || n > MAX_SIZE) {
      throw new RangeError('size must be an integer from 2 to ' + MAX_SIZE);
    }
  }

  function isPow2(n) {
    return Number.isInteger(n) && n >= 1 && (n & (n - 1)) === 0;
  }

  // Toroidal Gaussian kernel: one entry per distinct wrapped offset. Distances
  // use the shortest wrapped difference on each axis, so the kernel is
  // identical around every pixel (translation invariant on the torus).
  function gaussianKernel(n, sigma) {
    checkSize(n);
    const s = sigma === undefined ? DEFAULT_SIGMA : sigma;
    if (!(s > 0)) throw new RangeError('sigma must be positive');
    const dxs = [];
    const dys = [];
    const vals = [];
    let total = 0;
    const inv = 1 / (2 * s * s);
    for (let dy = 0; dy < n; dy++) {
      const wy = Math.min(dy, n - dy);
      for (let dx = 0; dx < n; dx++) {
        const wx = Math.min(dx, n - dx);
        const v = Math.exp(-(wx * wx + wy * wy) * inv);
        total += v;
        if (v > KERNEL_CUTOFF) {
          dxs.push(dx);
          dys.push(dy);
          vals.push(v);
        }
      }
    }
    return {
      n: n,
      sigma: s,
      dx: Int32Array.from(dxs),
      dy: Int32Array.from(dys),
      value: Float64Array.from(vals),
      total: total
    };
  }

  // Brute-force energy of every pixel for a binary pattern: sum of the kernel
  // over all set pixels, using the toroidal distance. Used as a reference and
  // by the tests; the generator itself updates energy incrementally.
  function energyField(pattern, n, sigma) {
    checkSize(n);
    const s = sigma === undefined ? DEFAULT_SIGMA : sigma;
    const inv = 1 / (2 * s * s);
    const out = new Float64Array(n * n);
    for (let q = 0; q < n * n; q++) {
      if (!pattern[q]) continue;
      const qx = q % n;
      const qy = (q / n) | 0;
      for (let p = 0; p < n * n; p++) {
        const ddx = Math.abs((p % n) - qx);
        const ddy = Math.abs(((p / n) | 0) - qy);
        const wx = Math.min(ddx, n - ddx);
        const wy = Math.min(ddy, n - ddy);
        out[p] += Math.exp(-(wx * wx + wy * wy) * inv);
      }
    }
    return out;
  }

  function applyKernel(energy, kernel, p, sign) {
    const n = kernel.n;
    const px = p % n;
    const py = (p / n) | 0;
    const dx = kernel.dx;
    const dy = kernel.dy;
    const val = kernel.value;
    for (let k = 0; k < val.length; k++) {
      let x = px + dx[k];
      if (x >= n) x -= n;
      let y = py + dy[k];
      if (y >= n) y -= n;
      energy[y * n + x] += sign * val[k];
    }
  }

  // Pick the pixel with the extreme energy among pixels whose state equals
  // `want`. Near-ties (within eps) are broken with the seeded PRNG so the
  // result is deterministic per seed but not biased by scan order.
  function pickExtreme(energy, state, want, wantMax, rand) {
    const eps = 1e-9;
    let best = wantMax ? -Infinity : Infinity;
    let pick = -1;
    let count = 0;
    for (let i = 0; i < energy.length; i++) {
      if (state[i] !== want) continue;
      const v = energy[i];
      const better = wantMax ? v > best + eps : v < best - eps;
      if (better) {
        best = v;
        pick = i;
        count = 1;
      } else if (Math.abs(v - best) <= eps) {
        count++;
        if (rand() * count < 1) pick = i;
      }
    }
    return pick;
  }

  /**
   * Void-and-cluster. Returns { size, rank (Uint16Array), threshold
   * (Float32Array in (0,1)), sigma, seed, initialOnes, relaxSteps }.
   * rank is a permutation of 0..N^2-1; pixel is "on" at level t iff rank < t.
   */
  function generateVoidCluster(n, seed, options) {
    checkSize(n);
    const o = options || {};
    const total = n * n;
    const kernel = gaussianKernel(n, o.sigma);
    const rand = mulberry32(seed === undefined ? 1 : seed);
    const m = Math.max(1, Math.min(total - 1, o.initialOnes || Math.round(total / 10)));

    // Initial random binary pattern with m ones (seeded partial shuffle).
    const order = new Int32Array(total);
    for (let i = 0; i < total; i++) order[i] = i;
    for (let i = total - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = order[i];
      order[i] = order[j];
      order[j] = t;
    }
    const state = new Uint8Array(total);
    const energy = new Float64Array(total);
    for (let i = 0; i < m; i++) {
      state[order[i]] = 1;
      applyKernel(energy, kernel, order[i], 1);
    }

    // Relax: move the tightest cluster into the largest void until stable.
    let relaxSteps = 0;
    const cap = total * 20;
    while (relaxSteps < cap) {
      const c = pickExtreme(energy, state, 1, true, rand);
      state[c] = 0;
      applyKernel(energy, kernel, c, -1);
      const v = pickExtreme(energy, state, 0, false, rand);
      state[v] = 1;
      applyKernel(energy, kernel, v, 1);
      relaxSteps++;
      if (v === c) break;
    }

    const rank = new Uint16Array(total);
    const initial = Uint8Array.from(state);
    const initialEnergy = Float64Array.from(energy);

    // Phase 1: remove tightest clusters, ranks m-1 down to 0.
    for (let r = m - 1; r >= 0; r--) {
      const c = pickExtreme(energy, state, 1, true, rand);
      state[c] = 0;
      applyKernel(energy, kernel, c, -1);
      rank[c] = r;
    }

    // Phases 2 and 3: restore the relaxed pattern and insert into the largest
    // void for ranks m..N^2-1. With a symmetric kernel the "tightest cluster of
    // zeros" used past the half-way point is the same pixel as the largest void
    // of ones, so a single loop covers both phases.
    state.set(initial);
    energy.set(initialEnergy);
    for (let r = m; r < total; r++) {
      const v = pickExtreme(energy, state, 0, false, rand);
      state[v] = 1;
      applyKernel(energy, kernel, v, 1);
      rank[v] = r;
    }

    return {
      size: n,
      rank: rank,
      threshold: thresholdMap(rank),
      sigma: kernel.sigma,
      seed: seed === undefined ? 1 : seed,
      initialOnes: m,
      relaxSteps: relaxSteps
    };
  }

  // Normalised thresholds in (0,1): (rank + 0.5) / N^2.
  function thresholdMap(rank) {
    const out = new Float32Array(rank.length);
    for (let i = 0; i < rank.length; i++) out[i] = (rank[i] + 0.5) / rank.length;
    return out;
  }

  // Binary dither pattern for a level t in 0..N^2: pixel on iff rank < t.
  function thresholdPattern(rank, t) {
    const out = new Uint8Array(rank.length);
    for (let i = 0; i < rank.length; i++) out[i] = rank[i] < t ? 1 : 0;
    return out;
  }

  function levelFromGrey(grey, count) {
    const g = Math.max(0, Math.min(255, grey));
    return Math.round((g / 255) * count);
  }

  // Bayer ordered-dither matrix as ranks 0..N^2-1 (N must be a power of two).
  function bayerMatrix(n) {
    if (!isPow2(n) || n > MAX_SIZE) throw new RangeError('Bayer size must be a power of two up to ' + MAX_SIZE);
    let m = new Uint16Array([0]);
    let s = 1;
    while (s < n) {
      const s2 = s * 2;
      const next = new Uint16Array(s2 * s2);
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const v = m[y * s + x] * 4;
          next[y * s2 + x] = v;
          next[y * s2 + x + s] = v + 2;
          next[(y + s) * s2 + x] = v + 3;
          next[(y + s) * s2 + x + s] = v + 1;
        }
      }
      m = next;
      s = s2;
    }
    return m;
  }

  // White-noise comparison matrix: a seeded random permutation of 0..N^2-1,
  // so it has exactly the same density per level as the other matrices.
  function whiteNoiseMatrix(n, seed) {
    checkSize(n);
    const rand = mulberry32(seed === undefined ? 1 : seed);
    const total = n * n;
    const out = new Uint16Array(total);
    for (let i = 0; i < total; i++) out[i] = i;
    for (let i = total - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  }

  function isPermutation(rank) {
    const seen = new Uint8Array(rank.length);
    for (let i = 0; i < rank.length; i++) {
      const r = rank[i];
      if (r >= rank.length || seen[r]) return false;
      seen[r] = 1;
    }
    return true;
  }

  // Smallest toroidal distance between any two set pixels of a pattern.
  function minToroidalDistance(pattern, n) {
    const pts = [];
    for (let i = 0; i < pattern.length; i++) if (pattern[i]) pts.push(i);
    let best = Infinity;
    for (let a = 0; a < pts.length; a++) {
      const ax = pts[a] % n;
      const ay = (pts[a] / n) | 0;
      for (let b = a + 1; b < pts.length; b++) {
        const dx = Math.abs((pts[b] % n) - ax);
        const dy = Math.abs(((pts[b] / n) | 0) - ay);
        const wx = Math.min(dx, n - dx);
        const wy = Math.min(dy, n - dy);
        const d = wx * wx + wy * wy;
        if (d < best) best = d;
      }
    }
    return Math.sqrt(best);
  }

  // Mean over set pixels of the toroidal distance to the nearest other set pixel.
  function meanNearestDistance(pattern, n) {
    const pts = [];
    for (let i = 0; i < pattern.length; i++) if (pattern[i]) pts.push(i);
    if (pts.length < 2) return Infinity;
    let acc = 0;
    for (let a = 0; a < pts.length; a++) {
      const ax = pts[a] % n;
      const ay = (pts[a] / n) | 0;
      let best = Infinity;
      for (let b = 0; b < pts.length; b++) {
        if (a === b) continue;
        const dx = Math.abs((pts[b] % n) - ax);
        const dy = Math.abs(((pts[b] / n) | 0) - ay);
        const wx = Math.min(dx, n - dx);
        const wy = Math.min(dy, n - dy);
        const d = wx * wx + wy * wy;
        if (d < best) best = d;
      }
      acc += Math.sqrt(best);
    }
    return acc / pts.length;
  }

  // ------------------------------------------------------------- spectrum

  function fft1d(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wr = Math.cos(ang);
      const wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1;
        let ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = i + k;
          const b = a + len / 2;
          const xr = re[b] * cr - im[b] * ci;
          const xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
          const t = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = t;
        }
      }
    }
  }

  // In-place 2D FFT of an N x N image (N power of two); re and im are N*N.
  function fft2d(re, im, n) {
    if (!isPow2(n)) throw new RangeError('fft2d size must be a power of two');
    const rr = new Float64Array(n);
    const ri = new Float64Array(n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) { rr[x] = re[y * n + x]; ri[x] = im[y * n + x]; }
      fft1d(rr, ri);
      for (let x = 0; x < n; x++) { re[y * n + x] = rr[x]; im[y * n + x] = ri[x]; }
    }
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) { rr[y] = re[y * n + x]; ri[y] = im[y * n + x]; }
      fft1d(rr, ri);
      for (let y = 0; y < n; y++) { re[y * n + x] = rr[y]; im[y * n + x] = ri[y]; }
    }
  }

  /**
   * Radial power spectrum of a binary pattern. The mean is removed, the 2D FFT
   * taken, and power averaged in integer radial bins of spatial frequency
   * (cycles per tile). Power is divided by N^2 p (1 - p), the expected power
   * of white noise at that density, so white noise reads about 1.0 in every bin
   * and blue noise reads far below 1.0 at low frequencies.
   */
  function radialSpectrum(pattern, n) {
    if (!isPow2(n)) throw new RangeError('spectrum size must be a power of two');
    const total = n * n;
    let ones = 0;
    for (let i = 0; i < total; i++) ones += pattern[i] ? 1 : 0;
    const p = ones / total;
    const re = new Float64Array(total);
    const im = new Float64Array(total);
    for (let i = 0; i < total; i++) re[i] = (pattern[i] ? 1 : 0) - p;
    fft2d(re, im, n);
    const bins = n / 2;
    const sum = new Float64Array(bins + 1);
    const cnt = new Float64Array(bins + 1);
    const norm = total * p * (1 - p);
    for (let fy = 0; fy < n; fy++) {
      const wy = fy <= n / 2 ? fy : fy - n;
      for (let fx = 0; fx < n; fx++) {
        const wx = fx <= n / 2 ? fx : fx - n;
        const r = Math.round(Math.sqrt(wx * wx + wy * wy));
        if (r < 1 || r > bins) continue;
        const idx = fy * n + fx;
        sum[r] += (re[idx] * re[idx] + im[idx] * im[idx]) / (norm || 1);
        cnt[r] += 1;
      }
    }
    const power = new Float64Array(bins + 1);
    for (let r = 1; r <= bins; r++) power[r] = cnt[r] ? sum[r] / cnt[r] : 0;
    return { bins: bins, power: power, density: p };
  }

  // Measures at one level: low-frequency energy ratio (mean normalised power
  // for radius 1..N/8, white noise is about 1), the minimum toroidal distance
  // between set pixels and the mean nearest-neighbour distance.
  function blueNoiseStats(rank, n, level) {
    const pattern = thresholdPattern(rank, level);
    const spec = radialSpectrum(pattern, n);
    const hi = Math.max(1, Math.floor(n / 8));
    let acc = 0;
    for (let r = 1; r <= hi; r++) acc += spec.power[r];
    return {
      level: level,
      density: spec.density,
      lowFreqRatio: acc / hi,
      minDistance: minToroidalDistance(pattern, n),
      meanNearest: meanNearestDistance(pattern, n),
      spectrum: spec
    };
  }

  // ------------------------------------------------------------ lab (DOM)

  const SIZES = [16, 32, 64];
  const DEFAULT_SIZE = 32;
  const DEFAULT_SEED = 2394;
  const DEFAULT_GREY = 38;

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // Draw a binary pattern tiled 2x2 into a canvas (white on dark).
  function drawPattern(canvas, pattern, n) {
    const w = n * 2;
    canvas.width = w;
    canvas.height = w;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, w);
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const v = pattern[(y % n) * n + (x % n)] ? 238 : 14;
        const o = (y * w + x) * 4;
        img.data[o] = v;
        img.data[o + 1] = v;
        img.data[o + 2] = v;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // Draw the rank matrix as grayscale, rank 0 black to rank N^2-1 white.
  function drawMatrix(canvas, rank, n) {
    canvas.width = n;
    canvas.height = n;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(n, n);
    const top = Math.max(1, rank.length - 1);
    for (let i = 0; i < rank.length; i++) {
      const v = Math.round((rank[i] / top) * 255);
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  // Three horizontal strips dithering a black-to-white ramp, one per matrix.
  function drawRamp(canvas, matrices, n) {
    const w = 128;
    const strip = 16;
    canvas.width = w;
    canvas.height = strip * matrices.length;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(canvas.width, canvas.height);
    const total = n * n;
    for (let s = 0; s < matrices.length; s++) {
      for (let y = 0; y < strip; y++) {
        for (let x = 0; x < w; x++) {
          const level = (x / (w - 1)) * total;
          const on = matrices[s][(y % n) * n + (x % n)] < level;
          const v = on ? 238 : 14;
          const o = ((s * strip + y) * w + x) * 4;
          img.data[o] = v;
          img.data[o + 1] = v;
          img.data[o + 2] = v;
          img.data[o + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const CURVES = [
    { key: 'vc', label: 'Void-and-cluster', color: '#34d399', dash: [] },
    { key: 'bayer', label: 'Bayer', color: '#fbbf24', dash: [6, 3] },
    { key: 'white', label: 'White noise', color: '#94a3b8', dash: [2, 3] }
  ];

  function drawSpectrum(canvas, spectra) {
    const W = 360;
    const H = 200;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const padL = 36;
    const padR = 10;
    const padT = 10;
    const padB = 28;
    const yMax = 2;
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#a8b3c7';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let v = 0; v <= yMax; v += 0.5) {
      const y = padT + (1 - v / yMax) * (H - padT - padB);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.fillText(v.toFixed(1), padL - 4, y);
    }
    const bins = spectra[0].spectrum.bins;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('radial frequency (cycles per tile)', (padL + W - padR) / 2, H - 14);
    ctx.fillText('1', padL, H - padB + 3);
    ctx.fillText(String(bins), W - padR, H - padB + 3);
    for (const c of spectra) {
      ctx.beginPath();
      ctx.setLineDash(c.dash);
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2;
      for (let r = 1; r <= bins; r++) {
        const x = padL + ((r - 1) / Math.max(1, bins - 1)) * (W - padL - padR);
        const v = Math.min(yMax, c.spectrum.power[r]);
        const y = padT + (1 - v / yMax) * (H - padT - padB);
        if (r === 1) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function mount(container, options) {
    const opts = options || {};
    const reduce = typeof opts.reducedMotion === 'boolean'
      ? opts.reducedMotion
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const state = {
      size: SIZES.indexOf(opts.size) >= 0 ? opts.size : DEFAULT_SIZE,
      seed: Number.isInteger(opts.seed) ? opts.seed : DEFAULT_SEED,
      grey: DEFAULT_GREY,
      vc: null,
      bayer: null,
      white: null,
      stats: null,
      raf: 0
    };

    container.classList.add('vcb-lab');
    container.textContent = '';

    const title = el('h2', { class: 'vcb-title' }, 'Blue-noise void-and-cluster dither matrix');
    const intro = el('p', { class: 'vcb-intro' },
      'The generator spreads points so that no two clump together on a wrapping (toroidal) grid. ' +
      'Compared with a Bayer matrix and with white noise, its power spectrum has almost no low-frequency energy, ' +
      'which is why blue-noise dithering looks smooth and free of visible patterns.');

    const form = el('form', { class: 'vcb-controls', 'aria-label': 'Generator controls' });
    const mkField = (id, label, control) => {
      const wrap = el('label', { class: 'vcb-field', for: id });
      wrap.appendChild(el('span', null, label));
      wrap.appendChild(control);
      return wrap;
    };
    const sizeSel = el('select', { id: 'vcb-size' });
    SIZES.forEach((s) => {
      const o = el('option', { value: String(s) }, s + ' x ' + s);
      if (s === state.size) o.setAttribute('selected', 'selected');
      sizeSel.appendChild(o);
    });
    const seedIn = el('input', { id: 'vcb-seed', type: 'number', min: '1', max: '4294967295', step: '1', value: String(state.seed), inputmode: 'numeric' });
    const bGen = el('button', { type: 'submit', class: 'vcb-btn', id: 'vcb-generate' }, 'Generate');
    const bRandom = el('button', { type: 'button', class: 'vcb-btn', id: 'vcb-random' }, 'New seed');
    const greyIn = el('input', { id: 'vcb-grey', type: 'range', min: '0', max: '255', step: '1', value: String(state.grey) });
    const greyOut = el('output', { class: 'vcb-grey-out', for: 'vcb-grey' });
    const greyWrap = el('label', { class: 'vcb-field vcb-grey', for: 'vcb-grey' });
    greyWrap.appendChild(el('span', null, 'Grey level'));
    const greyRow = el('span', { class: 'vcb-grey-row' });
    greyRow.appendChild(greyIn);
    greyRow.appendChild(greyOut);
    greyWrap.appendChild(greyRow);
    const bSweep = el('button', { type: 'button', class: 'vcb-btn', id: 'vcb-sweep' }, reduce ? 'Step level' : 'Sweep level');

    [mkField('vcb-size', 'Matrix size', sizeSel), mkField('vcb-seed', 'Seed', seedIn), bGen, bRandom, greyWrap, bSweep]
      .forEach((c) => form.appendChild(c));

    const help = el('p', { class: 'vcb-help', id: 'vcb-help' },
      'Keys on the matrix canvas: Left/Right change the grey level by 1, Up/Down or PageUp/PageDown by 16, ' +
      'Home and End jump to black and white, G generates with the current seed, N picks a new seed.');

    const grid = el('div', { class: 'vcb-grid' });
    const mkFigure = (cls, caption, canvas) => {
      const f = el('figure', { class: 'vcb-fig ' + cls });
      f.appendChild(canvas);
      f.appendChild(el('figcaption', null, caption));
      return f;
    };
    const cMatrix = el('canvas', {
      class: 'vcb-canvas vcb-pixel', id: 'vcb-matrix', tabindex: '0', role: 'img',
      'aria-label': 'Generated rank matrix drawn as grey levels, press arrow keys to change the grey level',
      'aria-describedby': 'vcb-help', width: '32', height: '32'
    });
    const cVc = el('canvas', { class: 'vcb-canvas vcb-pixel', id: 'vcb-pat-vc', role: 'img', 'aria-label': 'Dither pattern from the void-and-cluster matrix', width: '64', height: '64' });
    const cBayer = el('canvas', { class: 'vcb-canvas vcb-pixel', id: 'vcb-pat-bayer', role: 'img', 'aria-label': 'Dither pattern from the Bayer matrix', width: '64', height: '64' });
    const cWhite = el('canvas', { class: 'vcb-canvas vcb-pixel', id: 'vcb-pat-white', role: 'img', 'aria-label': 'Dither pattern from white noise', width: '64', height: '64' });
    const cRamp = el('canvas', {
      class: 'vcb-canvas vcb-pixel vcb-ramp-canvas', id: 'vcb-ramp', role: 'img',
      'aria-label': 'Grey ramp dithered by void-and-cluster on top, Bayer in the middle, white noise at the bottom',
      width: '128', height: '48'
    });
    const cSpec = el('canvas', {
      class: 'vcb-canvas vcb-spec', id: 'vcb-spectrum', role: 'img',
      'aria-label': 'Radial power spectrum of the three dither patterns, see the numbers below', width: '360', height: '200'
    });
    grid.appendChild(mkFigure('vcb-fig-matrix', 'Rank matrix (black = rank 0, white = highest)', cMatrix));
    grid.appendChild(mkFigure('vcb-fig-vc', 'Void-and-cluster at this level', cVc));
    grid.appendChild(mkFigure('vcb-fig-bayer', 'Bayer at this level', cBayer));
    grid.appendChild(mkFigure('vcb-fig-white', 'White noise at this level', cWhite));
    grid.appendChild(mkFigure('vcb-fig-ramp', 'Grey ramp: void-and-cluster, Bayer, white noise', cRamp));
    grid.appendChild(mkFigure('vcb-fig-spec', 'Radial power spectrum (1.0 = white noise)', cSpec));

    const legend = el('ul', { class: 'vcb-legend', 'aria-label': 'Spectrum legend' });
    CURVES.forEach((c) => {
      const li = el('li');
      const sw = el('span', { class: 'vcb-swatch', 'aria-hidden': 'true' });
      sw.style.background = c.color;
      li.appendChild(sw);
      li.appendChild(document.createTextNode(c.label));
      legend.appendChild(li);
    });

    const result = el('div', { class: 'vcb-result', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    const table = el('table', { class: 'vcb-table' });
    table.appendChild(el('caption', null, 'Blue-noise measures at the current level'));

    [title, intro, form, help, grid, legend, result, table].forEach((c) => container.appendChild(c));

    function levelCount() {
      return levelFromGrey(state.grey, state.size * state.size);
    }

    function fmt(v) {
      return Number.isFinite(v) ? v.toFixed(2) : 'n/a';
    }

    function renderTable(rows) {
      table.textContent = '';
      table.appendChild(el('caption', null, 'Blue-noise measures at the current level'));
      const head = el('tr');
      ['Method', 'Low-frequency power', 'Min distance (px)', 'Mean nearest (px)'].forEach((h) => head.appendChild(el('th', { scope: 'col' }, h)));
      table.appendChild(head);
      rows.forEach((r) => {
        const tr = el('tr');
        tr.appendChild(el('th', { scope: 'row' }, r.label));
        tr.appendChild(el('td', null, fmt(r.stats.lowFreqRatio)));
        tr.appendChild(el('td', null, fmt(r.stats.minDistance)));
        tr.appendChild(el('td', null, fmt(r.stats.meanNearest)));
        table.appendChild(tr);
      });
    }

    function refreshPatterns(announce) {
      const n = state.size;
      const t = levelCount();
      const total = n * n;
      greyOut.textContent = state.grey + ' (' + t + ' of ' + total + ' pixels on)';
      greyIn.setAttribute('aria-valuetext', 'grey ' + state.grey + ', ' + t + ' of ' + total + ' pixels on');
      const mats = [
        { key: 'vc', label: 'Void-and-cluster', rank: state.vc.rank, canvas: cVc },
        { key: 'bayer', label: 'Bayer', rank: state.bayer, canvas: cBayer },
        { key: 'white', label: 'White noise', rank: state.white, canvas: cWhite }
      ];
      const rows = [];
      mats.forEach((m, i) => {
        drawPattern(m.canvas, thresholdPattern(m.rank, t), n);
        const stats = blueNoiseStats(m.rank, n, t);
        rows.push({ label: m.label, stats: stats, color: CURVES[i].color, dash: CURVES[i].dash });
      });
      drawRamp(cRamp, mats.map((m) => m.rank), n);
      drawSpectrum(cSpec, rows.map((r) => ({ color: r.color, dash: r.dash, spectrum: r.stats.spectrum })));
      renderTable(rows);
      state.stats = rows;
      if (announce !== false) {
        const vcLow = rows[0].stats.lowFreqRatio;
        const whiteLow = rows[2].stats.lowFreqRatio;
        result.textContent = 'Level ' + t + ' of ' + total + '. Low-frequency power: void-and-cluster ' + fmt(vcLow) +
          ', Bayer ' + fmt(rows[1].stats.lowFreqRatio) + ', white noise ' + fmt(whiteLow) + '. Lower is bluer.';
      }
    }

    function generate(announce) {
      const n = state.size;
      const t0 = (global.performance && global.performance.now) ? global.performance.now() : Date.now();
      state.vc = generateVoidCluster(n, state.seed);
      state.bayer = bayerMatrix(n);
      state.white = whiteNoiseMatrix(n, state.seed + 7919);
      const t1 = (global.performance && global.performance.now) ? global.performance.now() : Date.now();
      drawMatrix(cMatrix, state.vc.rank, n);
      refreshPatterns(false);
      if (announce !== false) {
        const vcLow = state.stats[0].stats.lowFreqRatio;
        result.textContent = 'Generated a ' + n + ' by ' + n + ' matrix with seed ' + state.seed + ' in ' +
          Math.round(t1 - t0) + ' ms. Ranks are a permutation of 0 to ' + (n * n - 1) +
          '. Low-frequency power at this level: ' + fmt(vcLow) + ' for void-and-cluster, ' +
          fmt(state.stats[2].stats.lowFreqRatio) + ' for white noise.';
      }
    }

    function readSeed() {
      const v = Number(seedIn.value);
      if (!Number.isInteger(v) || v < 1 || v > 4294967295) {
        result.textContent = 'Input error: seed must be a whole number from 1 to 4294967295.';
        return false;
      }
      state.seed = v;
      return true;
    }

    function setGrey(g) {
      state.grey = Math.max(0, Math.min(255, Math.round(g)));
      greyIn.value = String(state.grey);
      refreshPatterns(true);
    }

    function newSeed() {
      state.seed = 1 + Math.floor(Math.random() * 999999);
      seedIn.value = String(state.seed);
      generate(true);
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (readSeed()) generate(true);
    });
    sizeSel.addEventListener('change', () => {
      state.size = Number(sizeSel.value);
      generate(true);
    });
    bRandom.addEventListener('click', newSeed);
    greyIn.addEventListener('input', () => setGrey(Number(greyIn.value)));
    bSweep.addEventListener('click', () => {
      if (reduce) {
        setGrey((state.grey + 32) % 256);
        return;
      }
      if (state.raf) {
        cancelAnimationFrame(state.raf);
        state.raf = 0;
        bSweep.textContent = 'Sweep level';
        return;
      }
      bSweep.textContent = 'Stop sweep';
      let g = 0;
      const tick = () => {
        g += 2;
        if (g > 255) {
          state.raf = 0;
          bSweep.textContent = 'Sweep level';
          return;
        }
        state.grey = g;
        greyIn.value = String(g);
        refreshPatterns(false);
        state.raf = requestAnimationFrame(tick);
      };
      state.raf = requestAnimationFrame(tick);
    });

    cMatrix.addEventListener('keydown', (e) => {
      const k = e.key;
      if (k === 'ArrowRight') setGrey(state.grey + 1);
      else if (k === 'ArrowLeft') setGrey(state.grey - 1);
      else if (k === 'ArrowUp' || k === 'PageUp') setGrey(state.grey + 16);
      else if (k === 'ArrowDown' || k === 'PageDown') setGrey(state.grey - 16);
      else if (k === 'Home') setGrey(0);
      else if (k === 'End') setGrey(255);
      else if (k === 'g' || k === 'G') { if (readSeed()) generate(true); }
      else if (k === 'n' || k === 'N') newSeed();
      else return;
      e.preventDefault();
    });

    generate(false);
    result.textContent = 'Ready. Void-and-cluster matrix generated with seed ' + state.seed + '. Low-frequency power at this level: ' +
      fmt(state.stats[0].stats.lowFreqRatio) + ' for void-and-cluster, ' + fmt(state.stats[2].stats.lowFreqRatio) + ' for white noise.';

    return {
      state: state,
      generate: generate,
      setGrey: setGrey,
      destroy: function () {
        if (state.raf) cancelAnimationFrame(state.raf);
      }
    };
  }

  const API = {
    DEFAULT_SIGMA, MAX_SIZE, mulberry32, gaussianKernel, energyField, generateVoidCluster, thresholdMap,
    thresholdPattern, levelFromGrey, bayerMatrix, whiteNoiseMatrix, isPermutation, minToroidalDistance, meanNearestDistance,
    fft2d, radialSpectrum, blueNoiseStats, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.VoidClusterBlueNoise = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
