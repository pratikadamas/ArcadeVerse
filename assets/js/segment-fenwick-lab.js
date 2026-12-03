/**
 * segment-fenwick-lab.js
 * Fenwick (Binary Indexed) Tree (add, prefixSum, rangeSum) and
 * Lazy-Propagation Segment Tree (rangeAdd, rangeSum, rangeMin).
 * Pure Vanilla JS / Canvas / CSS3 — zero external libs, zero emojis.
 */

'use strict';

class FenwickTree {
  constructor(n) {
    this.n = n;
    this.tree = new Float64Array(n + 1);
  }

  add(idx, delta) {
    for (let i = idx + 1; i <= this.n; i += i & -i) {
      this.tree[i] += delta;
    }
  }

  prefixSum(idx) {
    let sum = 0;
    for (let i = idx + 1; i > 0; i -= i & -i) {
      sum += this.tree[i];
    }
    return sum;
  }

  rangeSum(l, r) {
    if (l > r) return 0;
    return this.prefixSum(r) - (l > 0 ? this.prefixSum(l - 1) : 0);
  }
}

class LazySegmentTree {
  constructor(arr) {
    this.n = arr.length;
    this.sum = new Float64Array(4 * this.n);
    this.min = new Float64Array(4 * this.n);
    this.lazy = new Float64Array(4 * this.n);
    if (this.n > 0) this._build(arr, 1, 0, this.n - 1);
  }

  _build(arr, node, l, r) {
    if (l === r) {
      this.sum[node] = arr[l];
      this.min[node] = arr[l];
      return;
    }
    const mid = (l + r) >> 1;
    this._build(arr, node * 2, l, mid);
    this._build(arr, node * 2 + 1, mid + 1, r);
    this.sum[node] = this.sum[node * 2] + this.sum[node * 2 + 1];
    this.min[node] = Math.min(this.min[node * 2], this.min[node * 2 + 1]);
  }

  _push(node, l, r) {
    const val = this.lazy[node];
    if (val !== 0 && l !== r) {
      const mid = (l + r) >> 1;
      this.sum[node * 2] += val * (mid - l + 1);
      this.min[node * 2] += val;
      this.lazy[node * 2] += val;

      this.sum[node * 2 + 1] += val * (r - mid);
      this.min[node * 2 + 1] += val;
      this.lazy[node * 2 + 1] += val;

      this.lazy[node] = 0;
    }
  }

  rangeAdd(ql, qr, val, node = 1, l = 0, r = this.n - 1) {
    if (qr < l || r < ql) return;
    if (ql <= l && r <= qr) {
      this.sum[node] += val * (r - l + 1);
      this.min[node] += val;
      this.lazy[node] += val;
      return;
    }
    this._push(node, l, r);
    const mid = (l + r) >> 1;
    this.rangeAdd(ql, qr, val, node * 2, l, mid);
    this.rangeAdd(ql, qr, val, node * 2 + 1, mid + 1, r);
    this.sum[node] = this.sum[node * 2] + this.sum[node * 2 + 1];
    this.min[node] = Math.min(this.min[node * 2], this.min[node * 2 + 1]);
  }

  rangeSum(ql, qr, node = 1, l = 0, r = this.n - 1) {
    if (qr < l || r < ql) return 0;
    if (ql <= l && r <= qr) return this.sum[node];
    this._push(node, l, r);
    const mid = (l + r) >> 1;
    return this.rangeSum(ql, qr, node * 2, l, mid) + this.rangeSum(ql, qr, node * 2 + 1, mid + 1, r);
  }

  rangeMin(ql, qr, node = 1, l = 0, r = this.n - 1) {
    if (qr < l || r < ql) return Infinity;
    if (ql <= l && r <= qr) return this.min[node];
    this._push(node, l, r);
    const mid = (l + r) >> 1;
    return Math.min(this.rangeMin(ql, qr, node * 2, l, mid), this.rangeMin(ql, qr, node * 2 + 1, mid + 1, r));
  }
}

class SegmentFenwickLab {
  constructor(containerId = 'segment-fenwick-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FenwickTree, LazySegmentTree, SegmentFenwickLab };
}
if (typeof window !== 'undefined') {
  window.FenwickTree = FenwickTree;
  window.LazySegmentTree = LazySegmentTree;
  window.SegmentFenwickLab = SegmentFenwickLab;
}
