/**
 * Real-Time 2D Radiosity Spectral Color-Bleeding & Progressive Shooting Lab (#2687)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ProgressiveRadiosityLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createCornellPatches() {
    return [
      { id: 0, cx: 150, cy: 20, nx: 0, ny: 1, len: 100, refl: [0.8, 0.8, 0.8], emit: [4, 4, 4] },
      { id: 1, cx: 20, cy: 150, nx: 1, ny: 0, len: 200, refl: [0.85, 0.15, 0.15], emit: [0, 0, 0] },
      { id: 2, cx: 280, cy: 150, nx: -1, ny: 0, len: 200, refl: [0.15, 0.85, 0.15], emit: [0, 0, 0] },
      { id: 3, cx: 150, cy: 280, nx: 0, ny: -1, len: 240, refl: [0.75, 0.75, 0.75], emit: [0, 0, 0] },
    ];
  }

  function computeFormFactors(patches) {
    const n = patches.length;
    const ff = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      let rowSum = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = patches[j].cx - patches[i].cx;
        const dy = patches[j].cy - patches[i].cy;
        const distSq = dx * dx + dy * dy + 1e-4;
        const dist = Math.sqrt(distSq);
        const cosI = Math.max(0, (dx * patches[i].nx + dy * patches[i].ny) / dist);
        const cosJ = Math.max(0, (-dx * patches[j].nx - dy * patches[j].ny) / dist);
        const val = (cosI * cosJ * patches[j].len) / (2 * dist + 1);
        ff[i][j] = val;
        rowSum += val;
      }
      if (rowSum > 1.0) {
        for (let j = 0; j < n; j++) ff[i][j] /= rowSum;
      }
    }
    return ff;
  }

  function runShootingRadiosity(patches, iterations = 12) {
    const n = patches.length;
    const ff = computeFormFactors(patches);
    const rad = patches.map((p) => p.emit.slice());
    const unshot = patches.map((p) => p.emit.slice());
    const residuals = [];

    for (let iter = 0; iter < iterations; iter++) {
      let best = 0;
      let bestE = -1;
      for (let i = 0; i < n; i++) {
        const e = unshot[i][0] + unshot[i][1] + unshot[i][2];
        if (e > bestE) { bestE = e; best = i; }
      }
      residuals.push(bestE);
      if (bestE < 1e-6) break;

      const shoot = unshot[best].slice();
      unshot[best] = [0, 0, 0];
      for (let j = 0; j < n; j++) {
        if (j === best) continue;
        const f = ff[best][j];
        for (let c = 0; c < 3; c++) {
          const delta = shoot[c] * f * patches[j].refl[c];
          rad[j][c] += delta;
          unshot[j][c] += delta;
        }
      }
    }
    return { rad, ff, residuals };
  }

  function mountRadiosityLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const patches = createCornellPatches();
    const res = runShootingRadiosity(patches, 16);
    container.innerHTML = `<div class="prl-lab"><h2>Progressive Shooting Radiosity</h2><p>Converged in ${res.residuals.length} shooting steps.</p></div>`;
    return res;
  }

  return { createCornellPatches, computeFormFactors, runShootingRadiosity, mountRadiosityLab };
}));
