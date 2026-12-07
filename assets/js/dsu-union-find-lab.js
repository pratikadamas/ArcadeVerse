/**
 * Disjoint-Set Union (Union-Find) Lab
 * Naive union vs. union-by-rank + path compression, drawn as a live forest.
 * ArcadeVerse - Pure Vanilla JavaScript, no external libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   DSU          - pure data structure with hop counting, no DOM
 *   layoutForest - pure tidy layout of a parent array
 *   ForestRenderer / mount - 2D canvas drawing, controls, aria-live log
 */

(function (global) {
  'use strict';

  // ---------------------------------------------------------------- engine

  const STRATEGIES = {
    naive: { rank: false, compress: false, label: 'Naive union, no compression' },
    full: { rank: true, compress: true, label: 'Union-by-rank + path compression' },
    rank: { rank: true, compress: false, label: 'Union-by-rank only' },
    compress: { rank: false, compress: true, label: 'Path compression only' }
  };

  class DSU {
    constructor(n, opts) {
      if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
      const o = opts || {};
      this.n = n;
      this.useRank = o.rank !== false;
      this.useCompress = o.compress !== false;
      this.reset();
    }

    reset() {
      this.parent = Array.from({ length: this.n }, (_, i) => i);
      this.rank = new Array(this.n).fill(0);
      this.components = this.n;
      this.totalHops = 0;
      this.lastHops = 0;
    }

    _check(x) {
      if (!Number.isInteger(x) || x < 0 || x >= this.n) throw new RangeError('node out of range: ' + x);
    }

    /** Root lookup with no side effects and no hop accounting. */
    peekRoot(x) {
      this._check(x);
      let r = x;
      while (this.parent[r] !== r) r = this.parent[r];
      return r;
    }

    /**
     * find(x): walks parent pointers to the root. When compression is on,
     * every node on the walked path is re-pointed straight at the root.
     * Returns { root, hops, path, rewired } where hops counts pointer follows.
     */
    find(x, compress) {
      this._check(x);
      const doCompress = compress === undefined ? this.useCompress : compress;
      const path = [x];
      let r = x;
      while (this.parent[r] !== r) {
        r = this.parent[r];
        path.push(r);
      }
      const rewired = [];
      if (doCompress) {
        for (let i = 0; i < path.length - 1; i++) {
          const node = path[i];
          if (this.parent[node] !== r) {
            rewired.push({ node: node, from: this.parent[node], to: r });
            this.parent[node] = r;
          }
        }
      }
      const hops = path.length - 1;
      this.lastHops = hops;
      this.totalHops += hops;
      return { root: r, hops: hops, path: path, rewired: rewired };
    }

    /** union(a, b): joins the two sets; no-op when already connected. */
    union(a, b) {
      const fa = this.find(a);
      const fb = this.find(b);
      const hops = fa.hops + fb.hops;
      this.lastHops = hops;
      const rewired = fa.rewired.concat(fb.rewired);
      const ra = fa.root;
      const rb = fb.root;
      if (ra === rb) {
        return { merged: false, rootA: ra, rootB: rb, child: null, parent: null, hops: hops, rewired: rewired, pathA: fa.path, pathB: fb.path };
      }
      let child = ra;
      let top = rb;
      if (this.useRank) {
        if (this.rank[ra] > this.rank[rb]) {
          child = rb;
          top = ra;
        } else if (this.rank[ra] === this.rank[rb]) {
          child = rb;
          top = ra;
          this.rank[ra]++;
        }
      }
      this.parent[child] = top;
      this.components--;
      return { merged: true, rootA: ra, rootB: rb, child: child, parent: top, hops: hops, rewired: rewired, pathA: fa.path, pathB: fb.path };
    }

    connected(a, b) {
      return this.peekRoot(a) === this.peekRoot(b);
    }

    depthOf(x) {
      this._check(x);
      let d = 0;
      let r = x;
      while (this.parent[r] !== r) {
        r = this.parent[r];
        d++;
      }
      return d;
    }

    maxDepth() {
      let m = 0;
      for (let i = 0; i < this.n; i++) m = Math.max(m, this.depthOf(i));
      return m;
    }

    sumDepth() {
      let s = 0;
      for (let i = 0; i < this.n; i++) s += this.depthOf(i);
      return s;
    }

    snapshot() {
      return this.parent.slice();
    }
  }

  /**
   * layoutForest(parent): tidy layout. Leaves take consecutive x slots, parents
   * sit above the mean of their children. x is normalised to 0..1.
   */
  function layoutForest(parent) {
    const n = parent.length;
    const kids = Array.from({ length: n }, () => []);
    const roots = [];
    for (let i = 0; i < n; i++) {
      if (parent[i] === i) roots.push(i);
      else kids[parent[i]].push(i);
    }
    const xs = new Array(n).fill(0);
    const depth = new Array(n).fill(0);
    let slot = 0;
    // iterative post-order so a long chain cannot overflow the stack
    for (const root of roots) {
      const stack = [{ node: root, d: 0, state: 0 }];
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top.state === 0) {
          depth[top.node] = top.d;
          top.state = 1;
          const ch = kids[top.node];
          for (let k = ch.length - 1; k >= 0; k--) stack.push({ node: ch[k], d: top.d + 1, state: 0 });
        } else {
          const ch = kids[top.node];
          if (ch.length === 0) xs[top.node] = slot++;
          else xs[top.node] = ch.reduce((s, c) => s + xs[c], 0) / ch.length;
          stack.pop();
        }
      }
    }
    const slots = Math.max(1, slot);
    return {
      x: xs.map((v) => (v + 0.5) / slots),
      depth: depth,
      roots: roots,
      maxDepth: depth.reduce((m, d) => Math.max(m, d), 0),
      slots: slots
    };
  }

  /** Small deterministic PRNG so the random-union button is reproducible. */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // -------------------------------------------------------------- renderer

  const FALLBACK = {
    bg: '#0b1220', panel: '#111a2e', edge: '#475569', node: '#1e293b', text: '#e2e8f0',
    root: '#34d399', path: '#38bdf8', rewired: '#fbbf24', select: '#f8fafc', muted: '#94a3b8'
  };

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  class ForestRenderer {
    constructor(canvas, opts) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.reducedMotion = !!(opts && opts.reducedMotion);
      this.duration = 520;
      this.panels = [];
      this.hit = [];
      this.raf = 0;
      this.dpr = 1;
      this.cssW = canvas.width;
      this.cssH = canvas.height;
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width || this.canvas.width));
      const h = Math.max(240, Math.round(rect.height || this.canvas.height));
      this.dpr = Math.max(1, Math.min(2, (global.devicePixelRatio || 1)));
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.cssW = w;
      this.cssH = h;
      this.draw();
    }

    /** Provide new target forests; tweens node positions unless reduced motion. */
    setState(panelStates) {
      const prev = this.panels;
      this.panels = panelStates.map((ps, idx) => {
        const to = layoutForest(ps.parent);
        const old = prev[idx];
        const from = old && old.cur ? old.cur : to;
        return {
          label: ps.label, parent: ps.parent.slice(), to: to, from: from,
          cur: { x: from.x.slice(), depth: from.depth.slice() },
          path: ps.path || [], rewired: ps.rewired || [], marked: ps.marked, selected: ps.selected
        };
      });
      this.start = (global.performance || Date).now();
      if (this.reducedMotion) {
        this._apply(1);
        this.draw();
        return;
      }
      this._loop();
    }

    _apply(t) {
      const e = t * t * (3 - 2 * t);
      for (const p of this.panels) {
        for (let i = 0; i < p.parent.length; i++) {
          p.cur.x[i] = lerp(p.from.x[i], p.to.x[i], e);
          p.cur.depth[i] = lerp(p.from.depth[i], p.to.depth[i], e);
        }
      }
    }

    _loop() {
      cancelAnimationFrame(this.raf);
      const step = () => {
        const t = Math.min(1, ((global.performance || Date).now() - this.start) / this.duration);
        this._apply(t);
        this.draw();
        if (t < 1) this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    }

    palette() {
      const out = Object.assign({}, FALLBACK);
      try {
        const cs = getComputedStyle(this.canvas);
        for (const k of Object.keys(FALLBACK)) {
          const v = cs.getPropertyValue('--dsu-' + k).trim();
          if (v) out[k] = v;
        }
      } catch (e) { /* computed style unavailable */ }
      return out;
    }

    nodeAt(px, py) {
      for (let k = this.hit.length - 1; k >= 0; k--) {
        const h = this.hit[k];
        const dx = px - h.x;
        const dy = py - h.y;
        if (dx * dx + dy * dy <= (h.r + 4) * (h.r + 4)) return h.i;
      }
      return -1;
    }

    draw() {
      const ctx = this.ctx;
      const W = this.cssW;
      const H = this.cssH;
      const pal = this.palette();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);
      this.hit = [];
      const count = Math.max(1, this.panels.length);
      const panelH = H / count;
      this.panels.forEach((p, idx) => this._drawPanel(ctx, p, idx * panelH, W, panelH, pal));
    }

    _drawPanel(ctx, p, top, W, H, pal) {
      const n = p.parent.length;
      ctx.fillStyle = pal.panel;
      ctx.fillRect(6, top + 6, W - 12, H - 12);
      ctx.fillStyle = pal.muted;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(p.label, 16, top + 14);

      let maxD = 0;
      for (let i = 0; i < n; i++) maxD = Math.max(maxD, p.cur.depth[i]);
      const padX = 22;
      const areaTop = top + 52;
      const areaH = H - 52 - 22;
      const levelH = Math.min(52, areaH / Math.max(3, maxD));
      const slotW = (W - padX * 2) / Math.max(1, p.to.slots);
      const r = Math.max(6, Math.min(15, slotW * 0.42, levelH * 0.42));
      const pos = (i) => ({ x: padX + p.cur.x[i] * (W - padX * 2), y: areaTop + p.cur.depth[i] * levelH });

      const onPath = new Set(p.path);
      const rewiredSet = new Set(p.rewired.map((e) => e.node));

      for (let i = 0; i < n; i++) {
        if (p.parent[i] === i) continue;
        const a = pos(i);
        const b = pos(p.parent[i]);
        const hot = rewiredSet.has(i);
        ctx.strokeStyle = hot ? pal.rewired : (onPath.has(i) && onPath.has(p.parent[i]) ? pal.path : pal.edge);
        ctx.lineWidth = hot ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const tipX = b.x - Math.cos(ang) * (r + 1);
        const tipY = b.y - Math.sin(ang) * (r + 1);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - Math.cos(ang - 0.45) * 7, tipY - Math.sin(ang - 0.45) * 7);
        ctx.lineTo(tipX - Math.cos(ang + 0.45) * 7, tipY - Math.sin(ang + 0.45) * 7);
        ctx.closePath();
        ctx.fill();
      }

      for (let i = 0; i < n; i++) {
        const c = pos(i);
        this.hit.push({ i: i, x: c.x, y: c.y, r: r });
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.fillStyle = pal.node;
        ctx.fill();
        ctx.lineWidth = p.parent[i] === i ? 3 : 1.5;
        ctx.strokeStyle = p.parent[i] === i ? pal.root : (onPath.has(i) ? pal.path : pal.edge);
        ctx.stroke();
        if (i === p.selected) {
          ctx.beginPath();
          ctx.arc(c.x, c.y, r + 4, 0, Math.PI * 2);
          ctx.lineWidth = 2;
          ctx.strokeStyle = pal.select;
          ctx.stroke();
        }
        if (i === p.marked) {
          ctx.beginPath();
          ctx.setLineDash([3, 3]);
          ctx.arc(c.x, c.y, r + 8, 0, Math.PI * 2);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = pal.rewired;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = pal.text;
        ctx.font = '600 ' + Math.round(Math.max(8, r * 0.95)) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i), c.x, c.y + 0.5);
      }
    }
  }

  // ------------------------------------------------------------ lab (DOM)

  const DEFAULT_N = 12;

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function mount(container, options) {
    const opts = options || {};
    const n = opts.n || DEFAULT_N;
    const reduce = typeof opts.reducedMotion === 'boolean'
      ? opts.reducedMotion
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const rand = mulberry32(opts.seed || 2405);

    const state = {
      n: n,
      strategy: 'full',
      left: new DSU(n, STRATEGIES.naive),
      right: new DSU(n, STRATEGIES.full),
      selected: 0,
      marked: -1,
      lastLeft: { path: [], rewired: [] },
      lastRight: { path: [], rewired: [] },
      opCount: 0
    };

    container.classList.add('dsu-lab');
    container.textContent = '';

    const title = el('h2', { class: 'dsu-title' }, 'Union-Find: naive vs. rank + path compression');
    const intro = el('p', { class: 'dsu-intro' },
      'Arrows point from a node to its parent; green rings are roots. Every operation runs on both forests. ' +
      'find(x) on the lower forest rewires each node on its path straight to the root (amber edges).');

    const form = el('form', { class: 'dsu-controls', 'aria-label': 'Union-Find operations' });
    const mkNum = (id, label) => {
      const wrap = el('label', { class: 'dsu-field', for: id });
      wrap.appendChild(el('span', null, label));
      const input = el('input', { id: id, type: 'number', min: '0', max: String(n - 1), step: '1', value: '0', inputmode: 'numeric' });
      wrap.appendChild(input);
      return { wrap: wrap, input: input };
    };
    const uf = mkNum('dsu-u', 'u');
    const vf = mkNum('dsu-v', 'v');
    vf.input.value = '1';
    const xf = mkNum('dsu-x', 'x');
    const mkBtn = (txt, id) => el('button', { type: 'button', class: 'dsu-btn', id: id }, txt);
    const bUnion = mkBtn('union(u, v)', 'dsu-union');
    const bFind = mkBtn('find(x)', 'dsu-find');
    const bRandom = mkBtn('Random union', 'dsu-random');
    const bChain = mkBtn('Chain preset', 'dsu-chain');
    const bReset = mkBtn('Reset', 'dsu-reset');

    const stratWrap = el('label', { class: 'dsu-field dsu-strategy', for: 'dsu-strategy' });
    stratWrap.appendChild(el('span', null, 'Lower forest'));
    const stratSel = el('select', { id: 'dsu-strategy' });
    ['full', 'rank', 'compress'].forEach((k) => {
      const o = el('option', { value: k }, STRATEGIES[k].label);
      stratSel.appendChild(o);
    });
    stratWrap.appendChild(stratSel);

    [uf.wrap, vf.wrap, bUnion, xf.wrap, bFind, bRandom, bChain, stratWrap, bReset].forEach((c) => form.appendChild(c));

    const help = el('p', { class: 'dsu-help', id: 'dsu-help' },
      'Canvas keys: Left/Right pick a node, Enter runs find on it, U marks a node then unions it with the next marked node, ' +
      'Escape clears the mark, R resets. Clicking a node selects it.');

    const canvas = el('canvas', {
      class: 'dsu-canvas', tabindex: '0', role: 'application', width: '720', height: '520',
      'aria-label': 'Two disjoint-set forests, naive on top, optimised below',
      'aria-describedby': 'dsu-help'
    });

    const stats = el('div', { class: 'dsu-stats' });
    const statLeft = el('div', { class: 'dsu-stat' });
    const statRight = el('div', { class: 'dsu-stat' });
    stats.appendChild(statLeft);
    stats.appendChild(statRight);

    const logTitle = el('h3', { class: 'dsu-log-title' }, 'Operation log');
    const log = el('ol', { class: 'dsu-log', 'aria-live': 'polite', 'aria-label': 'Operation log', role: 'log' });

    [title, intro, form, help, canvas, stats, logTitle, log].forEach((c) => container.appendChild(c));

    const renderer = new ForestRenderer(canvas, { reducedMotion: reduce });

    function say(msg) {
      const li = el('li', null, '#' + (++state.opCount) + ' ' + msg);
      log.appendChild(li);
      while (log.children.length > 60) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    }

    function statLines(dsu, title2) {
      return [
        title2,
        'components: ' + dsu.components,
        'last op hops: ' + dsu.lastHops + ', total hops: ' + dsu.totalHops,
        'max depth: ' + dsu.maxDepth() + ', sum of depths: ' + dsu.sumDepth(),
        'parent[]: ' + dsu.parent.join(' ')
      ];
    }

    function fillStat(box, lines) {
      box.textContent = '';
      box.appendChild(el('strong', null, lines[0]));
      for (let i = 1; i < lines.length; i++) box.appendChild(el('div', null, lines[i]));
    }

    function refresh() {
      renderer.setState([
        { label: STRATEGIES.naive.label, parent: state.left.parent, path: state.lastLeft.path, rewired: state.lastLeft.rewired, marked: state.marked, selected: state.selected },
        { label: STRATEGIES[state.strategy].label, parent: state.right.parent, path: state.lastRight.path, rewired: state.lastRight.rewired, marked: state.marked, selected: state.selected }
      ]);
      fillStat(statLeft, statLines(state.left, 'Naive'));
      fillStat(statRight, statLines(state.right, STRATEGIES[state.strategy].label));
    }

    function describeRewire(r) {
      return r.length ? r.map((e) => e.node + ' -> ' + e.to).join(', ') : 'none';
    }

    function doUnion(a, b) {
      const l = state.left.union(a, b);
      const r = state.right.union(a, b);
      state.lastLeft = { path: l.pathA.concat(l.pathB), rewired: l.rewired };
      state.lastRight = { path: r.pathA.concat(r.pathB), rewired: r.rewired };
      state.marked = -1;
      say('union(' + a + ', ' + b + '): ' + (l.merged ? 'merged' : 'already connected') +
        '. naive hops ' + l.hops + ', optimised hops ' + r.hops + ', rewired ' + describeRewire(r.rewired) +
        '. components ' + state.right.components + '.');
      refresh();
    }

    function doFind(x) {
      const l = state.left.find(x);
      const r = state.right.find(x);
      state.lastLeft = { path: l.path, rewired: l.rewired };
      state.lastRight = { path: r.path, rewired: r.rewired };
      say('find(' + x + '): root ' + r.root + '. naive hops ' + l.hops + ', optimised hops ' + r.hops +
        ', pointers rewired to root: ' + describeRewire(r.rewired) + '.');
      refresh();
    }

    function reset(announce) {
      state.left = new DSU(n, STRATEGIES.naive);
      state.right = new DSU(n, STRATEGIES[state.strategy]);
      state.lastLeft = { path: [], rewired: [] };
      state.lastRight = { path: [], rewired: [] };
      state.marked = -1;
      if (announce !== false) say('reset: ' + n + ' singleton sets.');
      refresh();
    }

    function chain() {
      reset(false);
      say('chain preset: union(i, i + 1) for i = 0.. ' + (n - 2) + '.');
      for (let i = 0; i < n - 1; i++) {
        const l = state.left.union(i, i + 1);
        const r = state.right.union(i, i + 1);
        state.lastLeft = { path: l.pathA.concat(l.pathB), rewired: l.rewired };
        state.lastRight = { path: r.pathA.concat(r.pathB), rewired: r.rewired };
      }
      say('chain built. naive max depth ' + state.left.maxDepth() + ', optimised max depth ' + state.right.maxDepth() +
        '. Try find(0).');
      refresh();
    }

    function readNode(input) {
      const v = Number(input.value);
      if (!Number.isInteger(v) || v < 0 || v >= n) {
        say('input error: node must be an integer from 0 to ' + (n - 1) + '.');
        return -1;
      }
      return v;
    }

    function select(i) {
      state.selected = ((i % n) + n) % n;
      xf.input.value = String(state.selected);
      refresh();
    }

    bUnion.addEventListener('click', () => {
      const a = readNode(uf.input);
      const b = readNode(vf.input);
      if (a >= 0 && b >= 0) doUnion(a, b);
    });
    bFind.addEventListener('click', () => {
      const x = readNode(xf.input);
      if (x >= 0) doFind(x);
    });
    bRandom.addEventListener('click', () => {
      const a = Math.floor(rand() * n);
      let b = Math.floor(rand() * n);
      if (b === a) b = (b + 1) % n;
      uf.input.value = String(a);
      vf.input.value = String(b);
      doUnion(a, b);
    });
    bChain.addEventListener('click', chain);
    bReset.addEventListener('click', () => reset());
    stratSel.addEventListener('change', () => {
      state.strategy = stratSel.value;
      reset();
    });
    form.addEventListener('submit', (e) => e.preventDefault());

    canvas.addEventListener('keydown', (e) => {
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown') select(state.selected + 1);
      else if (k === 'ArrowLeft' || k === 'ArrowUp') select(state.selected - 1);
      else if (k === 'Home') select(0);
      else if (k === 'End') select(n - 1);
      else if (k === 'Enter' || k === 'f' || k === 'F') doFind(state.selected);
      else if (k === 'u' || k === 'U') {
        if (state.marked < 0) {
          state.marked = state.selected;
          say('marked node ' + state.marked + '. Select another node and press U to union.');
          refresh();
        } else {
          doUnion(state.marked, state.selected);
        }
      } else if (k === 'Escape') {
        state.marked = -1;
        say('mark cleared.');
        refresh();
      } else if (k === 'r' || k === 'R') reset();
      else return;
      e.preventDefault();
    });
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const i = renderer.nodeAt(e.clientX - rect.left, e.clientY - rect.top);
      if (i >= 0) {
        canvas.focus();
        select(i);
      }
    });

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderer.resize(), 60);
    };
    global.addEventListener('resize', onResize);

    renderer.resize();
    reset(false);
    say('ready: ' + n + ' singleton sets. Use the controls or focus the canvas and press keys.');

    return {
      state: state,
      renderer: renderer,
      union: doUnion,
      find: doFind,
      reset: reset,
      chain: chain,
      select: select,
      destroy: function () {
        global.removeEventListener('resize', onResize);
        cancelAnimationFrame(renderer.raf);
      }
    };
  }

  const API = { STRATEGIES, DSU, layoutForest, mulberry32, ForestRenderer, mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.DSUUnionFindLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
