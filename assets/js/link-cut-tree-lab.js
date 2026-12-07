/**
 * Link-Cut Tree (Sleator-Tarjan Dynamic Trees) Access, Splay & Reroot Lab (#2361)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LinkCutTreeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createLinkCutTree(n) {
    const ch = Array.from({ length: n }, () => [null, null]);
    const p = new Int32Array(n).fill(-1);
    const rev = new Uint8Array(n);
    const val = new Float64Array(n).fill(1);
    const sum = new Float64Array(n).fill(1);

    function isRoot(x) {
      const par = p[x];
      return par === -1 || (ch[par][0] !== x && ch[par][1] !== x);
    }

    function push(x) {
      if (rev[x]) {
        const tmp = ch[x][0];
        ch[x][0] = ch[x][1];
        ch[x][1] = tmp;
        if (ch[x][0] !== null) rev[ch[x][0]] ^= 1;
        if (ch[x][1] !== null) rev[ch[x][1]] ^= 1;
        rev[x] = 0;
      }
    }

    function pull(x) {
      sum[x] = val[x] + (ch[x][0] !== null ? sum[ch[x][0]] : 0) + (ch[x][1] !== null ? sum[ch[x][1]] : 0);
    }

    function rotate(x) {
      const y = p[x];
      const z = p[y];
      const k = ch[y][1] === x ? 1 : 0;
      if (!isRoot(y)) ch[z][ch[z][1] === y ? 1 : 0] = x;
      p[x] = z;
      ch[y][k] = ch[x][k ^ 1];
      if (ch[x][k ^ 1] !== null) p[ch[x][k ^ 1]] = y;
      ch[x][k ^ 1] = y;
      p[y] = x;
      pull(y);
      pull(x);
    }

    function splay(x) {
      const stk = [];
      let cur = x;
      stk.push(cur);
      while (!isRoot(cur)) {
        cur = p[cur];
        stk.push(cur);
      }
      while (stk.length) push(stk.pop());
      while (!isRoot(x)) {
        const y = p[x];
        const z = p[y];
        if (!isRoot(y)) {
          rotate(((ch[y][1] === x) === (ch[z][1] === y)) ? y : x);
        }
        rotate(x);
      }
    }

    function access(x) {
      let last = null;
      for (let y = x; y !== -1; y = p[y]) {
        splay(y);
        ch[y][1] = last;
        pull(y);
        last = y;
      }
      splay(x);
    }

    function makeRoot(x) {
      access(x);
      rev[x] ^= 1;
      push(x);
    }

    function findRoot(x) {
      access(x);
      let cur = x;
      push(cur);
      while (ch[cur][0] !== null) {
        cur = ch[cur][0];
        push(cur);
      }
      splay(cur);
      return cur;
    }

    function link(u, v) {
      makeRoot(u);
      if (findRoot(v) !== u) p[u] = v;
    }

    function cut(u, v) {
      makeRoot(u);
      access(v);
      if (ch[v][0] === u && ch[u][1] === null) {
        ch[v][0] = null;
        p[u] = -1;
        pull(v);
      }
    }

    function pathSum(u, v) {
      makeRoot(u);
      access(v);
      return sum[v];
    }

    function setVal(u, newVal) {
      splay(u);
      val[u] = newVal;
      pull(u);
    }

    return { link, cut, makeRoot, findRoot, pathSum, setVal };
  }

  function mountLinkCutTreeLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const lct = createLinkCutTree(5);
    lct.link(0, 1);
    lct.link(1, 2);
    lct.link(2, 3);
    const s = lct.pathSum(0, 3);
    container.innerHTML = `<div class="lct-lab"><h2>Link-Cut Tree Dynamic Forest</h2><p>Path sum (0..3): ${s}</p></div>`;
    return { lct };
  }

  return { createLinkCutTree, mountLinkCutTreeLab };
}));
