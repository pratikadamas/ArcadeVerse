/**
 * procedural-noise-lab.js
 * Seeded 3D Perlin Gradient Noise, Worley (F1, F2, F2-F1) Cellular Noise,
 * and fBm octave synthesis with domain warping.
 * Pure Vanilla JS / ImageData / CSS3 — zero external libs, zero emojis.
 */

'use strict';

class SeededNoise {
  constructor(seed = 1337) {
    this.perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let s = seed >>> 0;
    for (let i = 255; i > 0; i--) {
      s = (1664525 * s + 1013904223) >>> 0;
      const j = s % (i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  static _fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  static _lerp(t, a, b) { return a + t * (b - a); }
  static _grad(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  perlin3D(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = SeededNoise._fade(x), v = SeededNoise._fade(y), w = SeededNoise._fade(z);
    const p = this.perm;
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
    const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;

    return SeededNoise._lerp(w,
      SeededNoise._lerp(v,
        SeededNoise._lerp(u, SeededNoise._grad(p[AA], x, y, z), SeededNoise._grad(p[BA], x - 1, y, z)),
        SeededNoise._lerp(u, SeededNoise._grad(p[AB], x, y - 1, z), SeededNoise._grad(p[BB], x - 1, y - 1, z))),
      SeededNoise._lerp(v,
        SeededNoise._lerp(u, SeededNoise._grad(p[AA + 1], x, y, z - 1), SeededNoise._grad(p[BA + 1], x - 1, y, z - 1)),
        SeededNoise._lerp(u, SeededNoise._grad(p[AB + 1], x, y - 1, z - 1), SeededNoise._grad(p[BB + 1], x - 1, y - 1, z - 1))));
  }

  worley2D(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let f1 = Infinity, f2 = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = xi + dx, cy = yi + dy;
        const h = this.perm[(this.perm[cx & 255] + (cy & 255)) & 255];
        const px = cx + (h & 15) / 16;
        const py = cy + ((h >> 4) & 15) / 16;
        const d = Math.hypot(x - px, y - py);
        if (d < f1) { f2 = f1; f1 = d; }
        else if (d < f2) { f2 = d; }
      }
    }
    return { f1, f2, diff: f2 - f1 };
  }

  fbm3D(x, y, z, octaves = 4, lacunarity = 2.0, persistence = 0.5) {
    let sum = 0, amp = 1, freq = 1, maxAmp = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.perlin3D(x * freq, y * freq, z * freq) * amp;
      maxAmp += amp;
      amp *= persistence;
      freq *= lacunarity;
    }
    return sum / maxAmp;
  }
}

class ProceduralNoiseLab {
  constructor(containerId = 'procedural-noise-lab') {
    this.noise = new SeededNoise(42);
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SeededNoise, ProceduralNoiseLab };
}
if (typeof window !== 'undefined') {
  window.SeededNoise = SeededNoise;
  window.ProceduralNoiseLab = ProceduralNoiseLab;
}
