/* ============================================================================
 * ArcadeVerse — Thermal Paper-Burn Erosion Mask & Glowing Ember Ash Transition
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxEmberBurnWipe = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function hash2D(x, y, seed = 1337) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function valueNoise(x, y, seed = 1337) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash2D(xi, yi, seed);
    const b = hash2D(xi + 1, yi, seed);
    const c = hash2D(xi, yi + 1, seed);
    const d = hash2D(xi + 1, yi + 1, seed);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  /**
   * Classify a pixel's burn state given noise in [0, 1] and progress in [0, 1].
   * Returns { state: 'unburned'|'ember'|'char'|'burned', rgba: [r,g,b,a] }.
   */
  function classifyBurnBand(noiseVal, progress) {
    const p = Math.max(0, Math.min(1, progress));
    const threshold = p * 1.15 - 0.075;
    const diff = noiseVal - threshold;

    if (diff > 0.08) {
      return { state: 'unburned', rgba: [15, 23, 42, 235] };
    }
    if (diff > 0.03) {
      return { state: 'char', rgba: [28, 25, 23, 245] };
    }
    if (diff > 0.0) {
      return { state: 'ember', rgba: [249, 115, 22, 255] };
    }
    return { state: 'burned', rgba: [0, 0, 0, 0] };
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxEmberBurnWipe: container not found');

    const gw = options.gridWidth || 96;
    const gh = options.gridHeight || 64;
    const canvas = document.createElement('canvas');
    canvas.className = 'av-ember-burn-overlay';
    canvas.width = gw;
    canvas.height = gh;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(gw, gh);
    const noiseMap = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        noiseMap[y * gw + x] = valueNoise(x * 0.14, y * 0.14, options.seed || 77);
      }
    }

    const maxParticles = options.maxParticles || 48;
    const particles = [];
    let rafId = 0;

    function trigger(durationMs = 950) {
      cancelAnimationFrame(rafId);
      const reduced = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        ctx.clearRect(0, 0, gw, gh);
        return;
      }

      particles.length = 0;
      const start = performance.now();

      function frame(now) {
        const p = Math.min(1, (now - start) / Math.max(1, durationMs));
        for (let i = 0; i < noiseMap.length; i++) {
          const band = classifyBurnBand(noiseMap[i], p);
          const idx = i * 4;
          img.data[idx] = band.rgba[0];
          img.data[idx + 1] = band.rgba[1];
          img.data[idx + 2] = band.rgba[2];
          img.data[idx + 3] = band.rgba[3];

          if (band.state === 'ember' && particles.length < maxParticles && Math.random() < 0.04) {
            particles.push({
              x: i % gw,
              y: Math.floor(i / gw),
              vy: -0.4 - Math.random() * 0.6,
              life: 1.0
            });
          }
        }
        ctx.putImageData(img, 0, 0);

        for (let k = particles.length - 1; k >= 0; k--) {
          const pt = particles[k];
          pt.y += pt.vy;
          pt.life -= 0.05;
          if (pt.life <= 0) {
            particles.splice(k, 1);
            continue;
          }
          ctx.fillStyle = `rgba(251, 191, 36, ${pt.life.toFixed(2)})`;
          ctx.fillRect(pt.x, pt.y, 1.5, 1.5);
        }

        if (p < 1) rafId = requestAnimationFrame(frame);
      }
      rafId = requestAnimationFrame(frame);
    }

    return {
      trigger,
      getParticleCap: () => maxParticles,
      destroy() {
        cancelAnimationFrame(rafId);
        canvas.remove();
      }
    };
  }

  return { valueNoise, classifyBurnBand, attach };
});
