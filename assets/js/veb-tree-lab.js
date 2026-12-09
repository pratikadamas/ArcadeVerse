/**
 * Van Emde Boas (vEB) Tree O(log log U) Successor & Predecessor Lab (#2704)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VebTreeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createVebTree(u = 16) {
    const sqrtU = Math.round(Math.sqrt(u));
    const node = {
      u,
      min: null,
      max: null,
      summary: u > 2 ? createVebTree(sqrtU) : null,
      clusters: u > 2 ? Array.from({ length: sqrtU }, () => createVebTree(sqrtU)) : null,
    };

    const high = (x) => Math.floor(x / sqrtU);
    const low = (x) => x % sqrtU;
    const index = (h, l) => h * sqrtU + l;

    function insert(x) {
      if (node.min === null) { node.min = node.max = x; return; }
      if (x < node.min) { const t = x; x = node.min; node.min = t; }
      if (node.u > 2) {
        const h = high(x), l = low(x);
        if (node.clusters[h].min === null) {
          node.summary.insert(h);
          node.clusters[h].min = node.clusters[h].max = l;
        } else {
          node.clusters[h].insert(l);
        }
      }
      if (x > node.max) node.max = x;
    }

    function successor(x) {
      if (node.u === 2) {
        if (x === 0 && node.max === 1) return 1;
        return null;
      }
      if (node.min !== null && x < node.min) return node.min;
      const h = high(x), l = low(x);
      const maxLow = node.clusters[h].max;
      if (maxLow !== null && l < maxLow) {
        return index(h, node.clusters[h].successor(l));
      }
      const succCluster = node.summary.successor(h);
      if (succCluster === null) return null;
      return index(succCluster, node.clusters[succCluster].min);
    }

    function predecessor(x) {
      if (node.u === 2) {
        if (x === 1 && node.min === 0) return 0;
        return null;
      }
      if (node.max !== null && x > node.max) return node.max;
      const h = high(x), l = low(x);
      const minLow = node.clusters[h].min;
      if (minLow !== null && l > minLow) {
        return index(h, node.clusters[h].predecessor(l));
      }
      const predCluster = node.summary.predecessor(h);
      if (predCluster === null) {
        if (node.min !== null && x > node.min) return node.min;
        return null;
      }
      return index(predCluster, node.clusters[predCluster].max);
    }

    node.insert = insert;
    node.successor = successor;
    node.predecessor = predecessor;
    return node;
  }

  function mountVebLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const veb = createVebTree(16);
    [2, 5, 9, 14].forEach((x) => veb.insert(x));
    container.innerHTML = `<div class="vtl-lab"><h2>Van Emde Boas (vEB) Tree Lab</h2><p>U=16 | succ(5)=${veb.successor(5)}, pred(9)=${veb.predecessor(9)}</p></div>`;
    return veb;
  }

  return { createVebTree, mountVebLab };
}));
