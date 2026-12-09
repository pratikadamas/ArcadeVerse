/**
 * Earley & CYK Context-Free Grammar (CFG) Parse-Chart Table Debugger (#2703)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CykEarleyParser = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function cykParse(tokens, grammar, startSymbol = 'S') {
    const n = tokens.length;
    if (n === 0) return { accepted: false, table: [], trees: 0 };
    const table = Array.from({ length: n }, () => Array.from({ length: n }, () => new Map()));

    for (let i = 0; i < n; i++) {
      const tok = tokens[i];
      for (const [lhs, prods] of Object.entries(grammar)) {
        for (const p of prods) {
          if (p.length === 1 && p[0] === tok) {
            table[i][i].set(lhs, (table[i][i].get(lhs) || 0) + 1);
          }
        }
      }
    }

    for (let len = 2; len <= n; len++) {
      for (let i = 0; i <= n - len; i++) {
        const j = i + len - 1;
        for (let k = i; k < j; k++) {
          for (const [lhs, prods] of Object.entries(grammar)) {
            for (const p of prods) {
              if (p.length === 2) {
                const c1 = table[i][k].get(p[0]) || 0;
                const c2 = table[k + 1][j].get(p[1]) || 0;
                if (c1 > 0 && c2 > 0) {
                  table[i][j].set(lhs, (table[i][j].get(lhs) || 0) + c1 * c2);
                }
              }
            }
          }
        }
      }
    }

    const trees = table[0][n - 1].get(startSymbol) || 0;
    return { accepted: trees > 0, table, trees };
  }

  function mountCykParser(container) {
    if (typeof document === 'undefined' || !container) return null;
    const grammar = { S: [['S', 'S'], ['L', 'R'], ['L', 'SR']], SR: [['S', 'R']], L: [['(']], R: [[')']] };
    const res = cykParse(['(', '(', ')', ')'], grammar, 'S');
    container.innerHTML = `<div class="cep-lab"><h2>CYK CFG Parse-Chart Debugger</h2><p>"(())" accepted: ${res.accepted} (${res.trees} trees)</p></div>`;
    return res;
  }

  return { cykParse, mountCykParser };
}));
