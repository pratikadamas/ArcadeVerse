/* ============================================================================
 * ArcadeVerse — Cayley Bijection Prufer Sequence to Labeled Tree O(N) Codec
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePruferTreeCodec = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function encodePrufer(n, edges) {
    if (n <= 2) return [];
    const deg = new Int32Array(n);
    const adj = Array.from({ length: n }, () => []);
    for (const [u, v] of edges) {
      adj[u].push(v);
      adj[v].push(u);
      deg[u]++;
      deg[v]++;
    }

    let ptr = 0;
    while (ptr < n && deg[ptr] !== 1) ptr++;
    let leaf = ptr;
    const code = [];

    for (let i = 0; i < n - 2; i++) {
      let next = -1;
      for (const nb of adj[leaf]) {
        if (deg[nb] > 0) {
          next = nb;
          break;
        }
      }
      code.push(next);
      deg[leaf] = 0;
      deg[next]--;
      if (deg[next] === 1 && next < ptr) {
        leaf = next;
      } else {
        ptr++;
        while (ptr < n && deg[ptr] !== 1) ptr++;
        leaf = ptr;
      }
    }
    return code;
  }

  function decodePrufer(code) {
    const n = code.length + 2;
    const deg = new Int32Array(n).fill(1);
    for (const x of code) deg[x]++;

    let ptr = 0;
    while (ptr < n && deg[ptr] !== 1) ptr++;
    let leaf = ptr;
    const edges = [];

    for (const v of code) {
      edges.push([Math.min(leaf, v), Math.max(leaf, v)]);
      deg[leaf] = 0;
      deg[v]--;
      if (deg[v] === 1 && v < ptr) {
        leaf = v;
      } else {
        ptr++;
        while (ptr < n && deg[ptr] !== 1) ptr++;
        leaf = ptr;
      }
    }

    let lastA = -1;
    let lastB = -1;
    for (let i = 0; i < n; i++) {
      if (deg[i] === 1) {
        if (lastA === -1) lastA = i;
        else lastB = i;
      }
    }
    edges.push([Math.min(lastA, lastB), Math.max(lastA, lastB)]);
    edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return edges;
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadePruferTreeCodec: container not found');
    el.classList.add('av-prufer-lab');
    el.innerHTML = `<pre class="av-prufer-output">Prufer Sequence O(N) Cayley Bijection Codec Ready</pre>`;
    return { encodePrufer, decodePrufer };
  }

  return { encodePrufer, decodePrufer, mount };
});
