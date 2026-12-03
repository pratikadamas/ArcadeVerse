/**
 * probabilistic-ds-lab.js
 * Bloom Filter, Count-Min Sketch, and HyperLogLog streaming data structures
 * using FNV-1a / Murmur-style double hashing in pure Vanilla JS.
 * Pure Vanilla JS / Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function murmurMix32(str, seed = 0x9747b28c) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

class BloomFilter {
  constructor(size = 256, k = 4) {
    this.size = size;
    this.k = k;
    this.bits = new Uint8Array(size);
  }

  _hashes(item) {
    const s = String(item);
    const h1 = fnv1a32(s);
    const h2 = murmurMix32(s) | 1;
    const out = [];
    for (let i = 0; i < this.k; i++) {
      out.push(((h1 + i * h2) >>> 0) % this.size);
    }
    return out;
  }

  add(item) {
    for (const idx of this._hashes(item)) this.bits[idx] = 1;
  }

  has(item) {
    for (const idx of this._hashes(item)) if (this.bits[idx] === 0) return false;
    return true;
  }
}

class CountMinSketch {
  constructor(depth = 4, width = 128) {
    this.depth = depth;
    this.width = width;
    this.table = Array.from({ length: depth }, () => new Uint32Array(width));
  }

  _col(row, item) {
    const h = murmurMix32(String(item), 0x9e3779b9 + row * 0x85ebca6b);
    return h % this.width;
  }

  add(item, count = 1) {
    for (let r = 0; r < this.depth; r++) {
      this.table[r][this._col(r, item)] += count;
    }
  }

  estimate(item) {
    let min = Infinity;
    for (let r = 0; r < this.depth; r++) {
      min = Math.min(min, this.table[r][this._col(r, item)]);
    }
    return min;
  }
}

class HyperLogLog {
  constructor(b = 6) {
    this.b = b;
    this.m = 1 << b;
    this.registers = new Uint8Array(this.m);
  }

  add(item) {
    const h = murmurMix32(String(item));
    const idx = h >>> (32 - this.b);
    const w = (h << this.b) >>> 0;
    const lz = w === 0 ? (32 - this.b + 1) : (Math.clz32(w) + 1);
    if (lz > this.registers[idx]) this.registers[idx] = lz;
  }

  count() {
    const alpha = this.m === 16 ? 0.673 : this.m === 32 ? 0.697 : this.m === 64 ? 0.709 : 0.7213 / (1 + 1.079 / this.m);
    let sum = 0;
    let zeros = 0;
    for (let i = 0; i < this.m; i++) {
      sum += Math.pow(2, -this.registers[i]);
      if (this.registers[i] === 0) zeros++;
    }
    let est = alpha * this.m * this.m / sum;
    if (est <= 2.5 * this.m && zeros > 0) est = this.m * Math.log(this.m / zeros);
    return Math.round(est);
  }
}

class ProbabilisticDSLab {
  constructor(containerId = 'probabilistic-ds-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._bloom = new BloomFilter(256, 4);
    this._cms = new CountMinSketch(4, 128);
    this._hll = new HyperLogLog(6);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { fnv1a32, murmurMix32, BloomFilter, CountMinSketch, HyperLogLog, ProbabilisticDSLab };
}
if (typeof window !== 'undefined') {
  window.BloomFilter = BloomFilter;
  window.CountMinSketch = CountMinSketch;
  window.HyperLogLog = HyperLogLog;
  window.ProbabilisticDSLab = ProbabilisticDSLab;
}
