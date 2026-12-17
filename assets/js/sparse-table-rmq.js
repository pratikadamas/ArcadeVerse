/* ============================================================================
 * ArcadeVerse — Idempotent O(1) Sparse Table & Euler-Tour LCA Lab
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSparseTableRmq = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function gcd(a, b) {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
      const t = x % y;
      x = y;
      y = t;
    }
    return x;
  }

  class SparseTable {
    constructor(arr, combine = (a, b) => Math.min(a, b)) {
      this.n = arr.length;
      this.combine = combine;
      const K = Math.floor(Math.log2(Math.max(1, this.n))) + 1;
      this.st = Array.from({ length: K }, () => new Array(this.n));
      for (let i = 0; i < this.n; i++) this.st[0][i] = arr[i];
      for (let k = 1; k < K; k++) {
        const half = 1 << (k - 1);
        for (let i = 0; i + (1 << k) <= this.n; i++) {
          this.st[k][i] = combine(this.st[k - 1][i], this.st[k - 1][i + half]);
        }
      }
    }

    query(l, r) {
      if (l > r || l < 0 || r >= this.n) throw new Error('Invalid query range');
      const k = Math.floor(Math.log2(r - l + 1));
      return this.combine(this.st[k][l], this.st[k][r - (1 << k) + 1]);
    }
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeSparseTableRmq: container not found');
    el.classList.add('av-rmq-lab');
    el.innerHTML = `<pre class="av-rmq-output">O(1) Sparse Table RMQ / GCD Ready</pre>`;
    return { SparseTable, gcd };
  }

  return { gcd, SparseTable, mount };
});
