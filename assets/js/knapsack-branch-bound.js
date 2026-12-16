/* ============================================================================
 * ArcadeVerse — 0/1 Knapsack Meet-in-the-Middle vs. Branch-and-Bound Lab
 * Pure Vanilla JS/DOM/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.KnapsackBranchBound = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function solveDP(items, capacity) {
    const dp = new Int32Array(capacity + 1);
    for (const item of items) {
      for (let w = capacity; w >= item.weight; w--) {
        dp[w] = Math.max(dp[w], dp[w - item.weight] + item.value);
      }
    }
    return dp[capacity];
  }

  function solveBranchAndBound(items, capacity) {
    const sorted = items
      .map((it, idx) => ({ ...it, idx, ratio: it.value / Math.max(1, it.weight) }))
      .sort((a, b) => b.ratio - a.ratio);

    let bestValue = 0;
    let explored = 0;
    let pruned = 0;

    function bound(idx, curW, curV) {
      if (curW >= capacity) return curV;
      let b = curV;
      let w = curW;
      for (let i = idx; i < sorted.length; i++) {
        if (w + sorted[i].weight <= capacity) {
          w += sorted[i].weight;
          b += sorted[i].value;
        } else {
          b += (capacity - w) * sorted[i].ratio;
          break;
        }
      }
      return b;
    }

    function dfs(idx, curW, curV) {
      explored++;
      if (curW <= capacity && curV > bestValue) bestValue = curV;
      if (idx >= sorted.length) return;
      if (bound(idx, curW, curV) <= bestValue) {
        pruned++;
        return;
      }
      if (curW + sorted[idx].weight <= capacity) {
        dfs(idx + 1, curW + sorted[idx].weight, curV + sorted[idx].value);
      }
      dfs(idx + 1, curW, curV);
    }

    dfs(0, 0, 0);
    return { bestValue, explored, pruned };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('KnapsackBranchBound: container not found');

    el.classList.add('av-knapsack-lab');
    el.innerHTML = `<pre class="av-knapsack-output"></pre>`;
    const items = [
      { weight: 10, value: 60 },
      { weight: 20, value: 100 },
      { weight: 30, value: 120 },
      { weight: 15, value: 75 }
    ];
    const res = solveBranchAndBound(items, 50);
    el.querySelector('.av-knapsack-output').textContent = `Capacity: 50 | Optimal: ${res.bestValue} | Explored: ${res.explored} | Pruned: ${res.pruned}`;
    return res;
  }

  return { solveDP, solveBranchAndBound, mount };
});
