/**
 * Minimum-Cost Maximum-Flow Lab
 * Successive Shortest Path with SPFA on an editable (capacity, cost) network.
 * Negative-cost reverse residual edges ("refunds") are handled by SPFA.
 * ArcadeVerse - Pure Vanilla JavaScript, no external libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   MinCostMaxFlow  - pure solver, no DOM, one augmentation per step()
 *   buildAssignment - pure helper that turns a cost matrix into a bipartite network
 *   PRESETS         - sample networks with canvas positions
 *   NetworkRenderer / mount - 2D canvas drawing, editor controls, aria-live log
 */

(function (global) {
  'use strict';

  // ---------------------------------------------------------------- engine

  const INF = Infinity;

  class MinCostMaxFlow {
    constructor(n) {
      if (!Number.isInteger(n) || n < 2) throw new RangeError('n must be an integer >= 2');
      this.n = n;
      this.clear();
    }

    clear() {
      this.from = [];
      this.to = [];
      this.cap = [];
      this.cost = [];
      this.orig = [];
      this.adj = Array.from({ length: this.n }, () => []);
      this.resetFlow();
    }

    /** Add a directed edge u -> v. Returns the forward edge id (always even). */
    addEdge(u, v, capacity, cost) {
      this._node(u);
      this._node(v);
      if (u === v) throw new RangeError('self loops are not allowed');
      if (!Number.isInteger(capacity) || capacity < 0) throw new RangeError('capacity must be an integer >= 0');
      if (!Number.isInteger(cost)) throw new RangeError('cost must be an integer');
      const id = this.to.length;
      this.from.push(u, v);
      this.to.push(v, u);
      this.cap.push(capacity, 0);
      this.cost.push(cost, -cost);
      this.orig.push(capacity, 0);
      this.adj[u].push(id);
      this.adj[v].push(id + 1);
      this.resetFlow();
      return id;
    }

    /** Drop all pushed flow but keep the graph. */
    resetFlow() {
      for (let e = 0; e < this.cap.length; e += 2) {
        this.cap[e] = this.orig[e];
        this.cap[e + 1] = 0;
      }
      this.flow = 0;
      this.totalCost = 0;
      this.augmentations = 0;
      this.done = false;
    }

    edgeCount() {
      return this.to.length / 2;
    }

    _node(x) {
      if (!Number.isInteger(x) || x < 0 || x >= this.n) throw new RangeError('node out of range: ' + x);
    }

    /** Flow currently carried by forward edge id. */
    flowOn(id) {
      return this.cap[id ^ 1];
    }

    /** SPFA over the residual graph. Throws on a reachable negative cycle. */
    shortestPath(s, t) {
      this._node(s);
      this._node(t);
      const n = this.n;
      const dist = new Array(n).fill(INF);
      const prev = new Array(n).fill(-1);
      const inQueue = new Array(n).fill(false);
      const pushes = new Array(n).fill(0);
      const queue = [s];
      dist[s] = 0;
      inQueue[s] = true;
      pushes[s] = 1;
      let relaxations = 0;
      let head = 0;
      while (head < queue.length) {
        const u = queue[head++];
        inQueue[u] = false;
        for (const e of this.adj[u]) {
          if (this.cap[e] <= 0) continue;
          const v = this.to[e];
          const nd = dist[u] + this.cost[e];
          if (nd < dist[v]) {
            dist[v] = nd;
            prev[v] = e;
            relaxations++;
            if (!inQueue[v]) {
              if (++pushes[v] > n) throw new Error('negative-cost cycle with spare capacity');
              inQueue[v] = true;
              queue.push(v);
            }
          }
        }
        if (head > 4096 && head * 2 > queue.length) {
          queue.splice(0, head);
          head = 0;
        }
      }
      return { dist: dist, prev: prev, relaxations: relaxations };
    }

    /**
     * One successive-shortest-path augmentation. Returns null when no
     * augmenting path remains.
     */
    step(s, t) {
      const sp = this.shortestPath(s, t);
      if (sp.dist[t] === INF) {
        this.done = true;
        return null;
      }
      const edges = [];
      const nodes = [t];
      let bottleneck = INF;
      for (let v = t; v !== s;) {
        const e = sp.prev[v];
        edges.push(e);
        bottleneck = Math.min(bottleneck, this.cap[e]);
        v = this.from[e];
        nodes.push(v);
      }
      edges.reverse();
      nodes.reverse();
      for (const e of edges) {
        this.cap[e] -= bottleneck;
        this.cap[e ^ 1] += bottleneck;
      }
      const pathCost = sp.dist[t];
      this.flow += bottleneck;
      this.totalCost += bottleneck * pathCost;
      this.augmentations++;
      return {
        edges: edges,
        nodes: nodes,
        // odd ids are reverse residual edges: pushing along them cancels earlier flow
        refunds: edges.filter((e) => (e & 1) === 1),
        bottleneck: bottleneck,
        pathCost: pathCost,
        relaxations: sp.relaxations,
        flow: this.flow,
        totalCost: this.totalCost
      };
    }

    /** Run to completion. Returns { flow, cost, steps }. */
    solve(s, t) {
      const steps = [];
      for (let r = this.step(s, t); r; r = this.step(s, t)) steps.push(r);
      return { flow: this.flow, cost: this.totalCost, steps: steps };
    }
  }

  /**
   * Bipartite assignment network. Node 0 is the source, 1..R the rows,
   * R+1..R+C the columns and R+C+1 the sink. A null matrix cell means no edge.
   */
  function buildAssignment(matrix) {
    const R = matrix.length;
    const C = R ? matrix[0].length : 0;
    if (!R || !C) throw new RangeError('matrix must be non-empty');
    const g = new MinCostMaxFlow(R + C + 2);
    const source = 0;
    const sink = R + C + 1;
    const pairEdges = [];
    for (let i = 0; i < R; i++) g.addEdge(source, 1 + i, 1, 0);
    for (let i = 0; i < R; i++) {
      for (let j = 0; j < C; j++) {
        if (matrix[i][j] === null || matrix[i][j] === undefined) continue;
        pairEdges.push({ row: i, col: j, id: g.addEdge(1 + i, 1 + R + j, 1, matrix[i][j]) });
      }
    }
    for (let j = 0; j < C; j++) g.addEdge(1 + R + j, sink, 1, 0);
    return { graph: g, source: source, sink: sink, rows: R, cols: C, pairEdges: pairEdges };
  }

  /** Read the matching (row -> col) out of a solved assignment network. */
  function extractAssignment(built) {
    const match = new Array(built.rows).fill(-1);
    for (const p of built.pairEdges) {
      if (built.graph.flowOn(p.id) > 0) match[p.row] = p.col;
    }
    return match;
  }

  // -------------------------------------------------------------- presets

  /** Positions are normalised to 0..1 and scaled to the canvas. */
  function layeredPositions(layers) {
    const pos = [];
    layers.forEach((layer, li) => {
      layer.forEach((node, k) => {
        pos[node] = { x: (li + 0.5) / layers.length, y: (k + 1) / (layer.length + 1) };
      });
    });
    return pos;
  }

  function assignmentPreset(name, matrix, note) {
    const b = buildAssignment(matrix);
    const R = b.rows;
    const C = b.cols;
    const rows = [];
    const cols = [];
    for (let i = 0; i < R; i++) rows.push(1 + i);
    for (let j = 0; j < C; j++) cols.push(1 + R + j);
    const names = ['S'];
    for (let i = 0; i < R; i++) names.push('W' + (i + 1));
    for (let j = 0; j < C; j++) names.push('J' + (j + 1));
    names.push('T');
    return {
      name: name, note: note, n: b.graph.n, source: b.source, sink: b.sink, names: names,
      pos: layeredPositions([[b.source], rows, cols, [b.sink]]),
      edges: b.graph.from.filter((_, k) => k % 2 === 0).map((u, k) => ({
        u: u, v: b.graph.to[2 * k], cap: b.graph.orig[2 * k], cost: b.graph.cost[2 * k]
      }))
    };
  }

  const PRESETS = [
    assignmentPreset('Refund demo (2x2 assignment)', [[1, 2], [1, 9]],
      'The first path grabs W1-J1 at cost 1. The second path must cancel it through a negative reverse edge.'),
    assignmentPreset('Assignment 3x3', [[4, 1, 3], [2, 0, 5], [3, 2, 2]],
      'Three workers, three jobs. Unit capacities, so the flow is a perfect matching of minimum total cost.'),
    {
      name: 'Transport network (capacities)', n: 6, source: 0, sink: 5,
      note: 'Shared capacities force costlier routes once the cheap ones saturate.',
      names: ['S', 'A', 'B', 'C', 'D', 'T'],
      pos: [{ x: 0.08, y: 0.5 }, { x: 0.32, y: 0.2 }, { x: 0.32, y: 0.8 }, { x: 0.66, y: 0.2 }, { x: 0.66, y: 0.8 }, { x: 0.92, y: 0.5 }],
      edges: [
        { u: 0, v: 1, cap: 4, cost: 2 }, { u: 0, v: 2, cap: 3, cost: 1 },
        { u: 1, v: 2, cap: 2, cost: 1 }, { u: 1, v: 3, cap: 3, cost: 3 },
        { u: 2, v: 3, cap: 1, cost: 5 }, { u: 2, v: 4, cap: 4, cost: 2 },
        { u: 3, v: 5, cap: 4, cost: 1 }, { u: 4, v: 5, cap: 4, cost: 4 },
        { u: 3, v: 4, cap: 2, cost: -1 }
      ]
    }
  ];

  // ------------------------------------------------------------- rendering

  const FALLBACK = {
    bg: '#0b1220', panel: '#111a2e', edge: '#64748b', node: '#1e293b', text: '#e2e8f0',
    path: '#38bdf8', refund: '#fbbf24', saturated: '#34d399', source: '#34d399', muted: '#a8b3c7'
  };

  class NetworkRenderer {
    constructor(canvas, opts) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.cssW = canvas.width;
      this.cssH = canvas.height;
      this.model = null;
      this.hit = [];
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width || this.canvas.width));
      const h = Math.max(240, Math.floor(rect.height || this.canvas.height));
      this.dpr = Math.min(2, (global.devicePixelRatio || 1));
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.cssW = w;
      this.cssH = h;
      this.draw();
    }

    setModel(model) {
      this.model = model;
      this.draw();
    }

    palette() {
      const out = Object.assign({}, FALLBACK);
      try {
        const cs = getComputedStyle(this.canvas);
        for (const k of Object.keys(FALLBACK)) {
          const v = cs.getPropertyValue('--mcmf-' + k).trim();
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
      const m = this.model;
      if (!m) return;
      const g = m.graph;
      const padX = 30;
      const padY = 34;
      const r = Math.max(10, Math.min(17, W / 26));
      const at = (i) => ({ x: padX + m.pos[i].x * (W - padX * 2), y: padY + m.pos[i].y * (H - padY * 2) });
      const onPath = new Set((m.last ? m.last.edges : []).map((e) => e >> 1));
      const refunded = new Set((m.last ? m.last.refunds : []).map((e) => e >> 1));

      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let id = 0; id < g.edgeCount(); id++) {
        const e = id * 2;
        const a = at(g.from[e]);
        const b = at(g.to[e]);
        const f = g.flowOn(e);
        const sat = g.orig[e] > 0 && f === g.orig[e];
        const hot = refunded.has(id);
        const lit = onPath.has(id);
        ctx.strokeStyle = hot ? pal.refund : lit ? pal.path : sat ? pal.saturated : f > 0 ? pal.saturated : pal.edge;
        ctx.lineWidth = hot || lit ? 3.5 : f > 0 ? 2.5 : 1.3;
        ctx.setLineDash(f === 0 && !lit ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const tx = b.x - Math.cos(ang) * (r + 2);
        const ty = b.y - Math.sin(ang) * (r + 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - Math.cos(ang - 0.4) * 8, ty - Math.sin(ang - 0.4) * 8);
        ctx.lineTo(tx - Math.cos(ang + 0.4) * 8, ty - Math.sin(ang + 0.4) * 8);
        ctx.closePath();
        ctx.fill();
        if (m.showLabels) {
          const mx = a.x + (b.x - a.x) * 0.5;
          const my = a.y + (b.y - a.y) * 0.5;
          const label = f + '/' + g.orig[e] + ' @' + g.cost[e];
          const tw = ctx.measureText(label).width + 8;
          ctx.fillStyle = pal.bg;
          ctx.fillRect(mx - tw / 2, my - 8, tw, 16);
          ctx.fillStyle = hot ? pal.refund : pal.text;
          ctx.fillText(label, mx, my);
        }
      }

      const onNode = new Set(m.last ? m.last.nodes : []);
      for (let i = 0; i < g.n; i++) {
        const c = at(i);
        this.hit.push({ i: i, x: c.x, y: c.y, r: r });
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.fillStyle = pal.node;
        ctx.fill();
        ctx.lineWidth = i === m.source || i === m.sink ? 3 : 1.5;
        ctx.strokeStyle = i === m.source || i === m.sink ? pal.source : onNode.has(i) ? pal.path : pal.edge;
        ctx.stroke();
        ctx.fillStyle = pal.text;
        ctx.font = '700 ' + Math.round(Math.max(9, r * 0.8)) + 'px system-ui, sans-serif';
        ctx.fillText(m.names[i], c.x, c.y + 0.5);
        ctx.font = '600 11px system-ui, sans-serif';
      }
    }
  }

  // ------------------------------------------------------------ lab (DOM)

  const MAX_CAP = 99;
  const MAX_COST = 99;

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function mount(container, options) {
    const opts = options || {};
    const state = {
      presetIndex: Math.min(PRESETS.length - 1, Math.max(0, opts.preset || 0)),
      preset: null,
      graph: null,
      edgeIds: [],
      last: null,
      history: [],
      opCount: 0
    };

    container.classList.add('mcmf-lab');
    container.textContent = '';

    const title = el('h2', { class: 'mcmf-title' }, 'Min-cost max-flow: successive shortest paths with SPFA');
    const intro = el('p', { class: 'mcmf-intro' },
      'Each step finds the cheapest residual path from S to T and pushes the bottleneck along it. Blue edges are the chosen path; ' +
      'amber edges are reverse residual edges with negative cost, meaning earlier flow is refunded and rerouted. Edge labels read flow/capacity @cost.');

    const form = el('form', { class: 'mcmf-controls', 'aria-label': 'Min-cost max-flow controls' });
    const presetWrap = el('label', { class: 'mcmf-field', for: 'mcmf-preset' });
    presetWrap.appendChild(el('span', null, 'Network'));
    const presetSel = el('select', { id: 'mcmf-preset' });
    PRESETS.forEach((p, i) => presetSel.appendChild(el('option', { value: String(i) }, p.name)));
    presetSel.value = String(state.presetIndex);
    presetWrap.appendChild(presetSel);
    const mkBtn = (txt, id) => el('button', { type: 'button', class: 'mcmf-btn', id: id }, txt);
    const bStep = mkBtn('Step augmentation', 'mcmf-step');
    const bRun = mkBtn('Run to end', 'mcmf-run');
    const bClear = mkBtn('Clear flow', 'mcmf-clear');
    [presetWrap, bStep, bRun, bClear].forEach((c) => form.appendChild(c));

    const note = el('p', { class: 'mcmf-note' });
    const help = el('p', { class: 'mcmf-help', id: 'mcmf-help' },
      'Canvas keys: Space or Enter takes one augmentation step, A runs to the end, C clears the flow, N cycles the network. ' +
      'Capacity and cost fields below edit the network and clear the flow.');

    const canvas = el('canvas', {
      class: 'mcmf-canvas', tabindex: '0', role: 'application', width: '720', height: '420',
      'aria-label': 'Flow network with source S and sink T; edges show flow, capacity and cost',
      'aria-describedby': 'mcmf-help'
    });

    const readout = el('div', { class: 'mcmf-readout', 'aria-label': 'Totals' });
    const rFlow = el('div', { class: 'mcmf-stat' });
    const rCost = el('div', { class: 'mcmf-stat' });
    const rAug = el('div', { class: 'mcmf-stat' });
    [rFlow, rCost, rAug].forEach((c) => readout.appendChild(c));

    const editTitle = el('h3', { class: 'mcmf-sub' }, 'Edges (capacity, cost)');
    const tableWrap = el('div', { class: 'mcmf-table-wrap' });
    const table = el('table', { class: 'mcmf-table' });
    const thead = el('thead');
    const hr = el('tr');
    ['Edge', 'Capacity', 'Cost', 'Flow', 'Remove'].forEach((h) => hr.appendChild(el('th', { scope: 'col' }, h)));
    thead.appendChild(hr);
    const tbody = el('tbody');
    table.appendChild(thead);
    table.appendChild(tbody);
    tableWrap.appendChild(table);

    const addForm = el('form', { class: 'mcmf-controls mcmf-add', 'aria-label': 'Add an edge' });
    const mkSel = (id, label) => {
      const w = el('label', { class: 'mcmf-field', for: id });
      w.appendChild(el('span', null, label));
      const s = el('select', { id: id });
      w.appendChild(s);
      return { wrap: w, sel: s };
    };
    const mkNum = (id, label, min, max, val) => {
      const w = el('label', { class: 'mcmf-field', for: id });
      w.appendChild(el('span', null, label));
      const i = el('input', { id: id, type: 'number', min: String(min), max: String(max), step: '1', value: String(val), inputmode: 'numeric' });
      w.appendChild(i);
      return { wrap: w, input: i };
    };
    const addFrom = mkSel('mcmf-add-from', 'From');
    const addTo = mkSel('mcmf-add-to', 'To');
    const addCap = mkNum('mcmf-add-cap', 'Capacity', 0, MAX_CAP, 1);
    const addCost = mkNum('mcmf-add-cost', 'Cost', -MAX_COST, MAX_COST, 1);
    const bAdd = el('button', { type: 'submit', class: 'mcmf-btn', id: 'mcmf-add-btn' }, 'Add edge');
    [addFrom.wrap, addTo.wrap, addCap.wrap, addCost.wrap, bAdd].forEach((c) => addForm.appendChild(c));

    const logTitle = el('h3', { class: 'mcmf-sub' }, 'Augmentation log');
    const log = el('ol', { class: 'mcmf-log', 'aria-live': 'polite', 'aria-label': 'Augmentation log', role: 'log' });

    [title, intro, form, note, help, canvas, readout, editTitle, tableWrap, addForm, logTitle, log]
      .forEach((c) => container.appendChild(c));

    const renderer = new NetworkRenderer(canvas, {});

    function say(msg) {
      log.appendChild(el('li', null, '#' + (++state.opCount) + ' ' + msg));
      while (log.children.length > 80) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    }

    function nm(i) {
      return state.preset.names[i];
    }

    function edgeLabel(id) {
      const g = state.graph;
      return nm(g.from[id]) + ' to ' + nm(g.to[id]);
    }

    function refresh() {
      const g = state.graph;
      renderer.setModel({
        graph: g, pos: state.preset.pos, names: state.preset.names,
        source: state.preset.source, sink: state.preset.sink,
        last: state.last, showLabels: true
      });
      rFlow.textContent = '';
      rFlow.appendChild(el('strong', null, 'Total flow'));
      rFlow.appendChild(el('div', { class: 'mcmf-big' }, String(g.flow)));
      rCost.textContent = '';
      rCost.appendChild(el('strong', null, 'Total cost'));
      rCost.appendChild(el('div', { class: 'mcmf-big' }, String(g.totalCost)));
      rAug.textContent = '';
      rAug.appendChild(el('strong', null, 'Augmentations'));
      rAug.appendChild(el('div', { class: 'mcmf-big' }, String(g.augmentations) + (g.done ? ' (done)' : '')));
      for (let k = 0; k < state.edgeIds.length; k++) {
        const cell = tbody.querySelector('[data-flow="' + k + '"]');
        if (cell) cell.textContent = String(g.flowOn(state.edgeIds[k]));
      }
      bStep.disabled = g.done;
      bRun.disabled = g.done;
    }

    function describe(r) {
      const parts = r.nodes.map(nm).join(' > ');
      const refunds = r.refunds.length
        ? ' Refunds (reverse edges used): ' + r.refunds.map((e) => nm(state.graph.from[e]) + ' to ' + nm(state.graph.to[e])).join(', ') + '.'
        : '';
      return 'path ' + parts + ', cost per unit ' + r.pathCost + ', pushed ' + r.bottleneck +
        ', total flow ' + r.flow + ', total cost ' + r.totalCost + '.' + refunds;
    }

    function guard(fn) {
      try {
        return fn();
      } catch (err) {
        say('error: ' + err.message + '. Edit the costs to remove the cycle.');
        state.graph.done = true;
        refresh();
        return null;
      }
    }

    function doStep() {
      const g = state.graph;
      if (g.done) return null;
      const r = guard(() => g.step(state.preset.source, state.preset.sink));
      if (r) {
        state.last = r;
        say('augmentation ' + g.augmentations + ': ' + describe(r));
      } else if (g.done) {
        state.last = null;
        say('no augmenting path remains. Maximum flow ' + g.flow + ' at minimum cost ' + g.totalCost + '.');
      }
      refresh();
      return r;
    }

    function doRun() {
      let guardCount = 0;
      while (!state.graph.done && guardCount++ < 1000) {
        if (!doStep() && !state.graph.done) break;
      }
    }

    function clearFlow(announce) {
      state.graph.resetFlow();
      state.last = null;
      if (announce !== false) say('flow cleared.');
      refresh();
    }

    function buildTable() {
      tbody.textContent = '';
      state.edgeIds.forEach((id, k) => {
        const g = state.graph;
        const tr = el('tr');
        tr.appendChild(el('th', { scope: 'row' }, edgeLabel(id)));
        const mkCell = (kind, val, min, max) => {
          const td = el('td');
          const inp = el('input', {
            type: 'number', min: String(min), max: String(max), step: '1', value: String(val),
            inputmode: 'numeric', 'aria-label': kind + ' of edge ' + edgeLabel(id), 'data-kind': kind, 'data-edge': String(k)
          });
          td.appendChild(inp);
          return td;
        };
        tr.appendChild(mkCell('capacity', g.orig[id], 0, MAX_CAP));
        tr.appendChild(mkCell('cost', g.cost[id], -MAX_COST, MAX_COST));
        const fl = el('td', { 'data-flow': String(k) }, '0');
        tr.appendChild(fl);
        const rm = el('td');
        rm.appendChild(el('button', {
          type: 'button', class: 'mcmf-btn mcmf-small', 'data-remove': String(k), 'aria-label': 'Remove edge ' + edgeLabel(id)
        }, 'Remove'));
        tr.appendChild(rm);
        tbody.appendChild(tr);
      });
    }

    function fillNodeSelects() {
      [addFrom.sel, addTo.sel].forEach((s) => {
        s.textContent = '';
        state.preset.names.forEach((name, i) => s.appendChild(el('option', { value: String(i) }, name)));
      });
      addFrom.sel.value = String(state.preset.source);
      addTo.sel.value = String(state.preset.sink);
    }

    /** Rebuild the solver from a list of {u, v, cap, cost}. */
    function build(edges) {
      const g = new MinCostMaxFlow(state.preset.n);
      state.edgeIds = edges.map((e) => g.addEdge(e.u, e.v, e.cap, e.cost));
      state.graph = g;
      state.last = null;
      buildTable();
    }

    function currentEdges() {
      const g = state.graph;
      return state.edgeIds.map((id) => ({ u: g.from[id], v: g.to[id], cap: g.orig[id], cost: g.cost[id] }));
    }

    function loadPreset(i) {
      state.presetIndex = i;
      presetSel.value = String(i);
      state.preset = PRESETS[i];
      note.textContent = state.preset.note;
      fillNodeSelects();
      build(state.preset.edges);
      say('loaded "' + state.preset.name + '": ' + state.edgeIds.length + ' edges, source ' +
        nm(state.preset.source) + ', sink ' + nm(state.preset.sink) + '.');
      refresh();
    }

    function readInt(input, min, max, what) {
      const v = Number(input.value);
      if (input.value === '' || !Number.isInteger(v) || v < min || v > max) {
        say('input error: ' + what + ' must be an integer from ' + min + ' to ' + max + '.');
        return null;
      }
      return v;
    }

    tbody.addEventListener('change', (e) => {
      const t = e.target;
      if (!t || !t.getAttribute('data-kind')) return;
      const k = Number(t.getAttribute('data-edge'));
      const kind = t.getAttribute('data-kind');
      const edges = currentEdges();
      const v = kind === 'capacity' ? readInt(t, 0, MAX_CAP, 'capacity') : readInt(t, -MAX_COST, MAX_COST, 'cost');
      if (v === null) {
        t.value = String(kind === 'capacity' ? edges[k].cap : edges[k].cost);
        return;
      }
      if (kind === 'capacity') edges[k].cap = v;
      else edges[k].cost = v;
      build(edges);
      say('edge ' + edgeLabel(state.edgeIds[k]) + ' now has capacity ' + edges[k].cap + ' and cost ' + edges[k].cost + '; flow cleared.');
      refresh();
    });
    tbody.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || t.getAttribute('data-remove') === null) return;
      const k = Number(t.getAttribute('data-remove'));
      const edges = currentEdges();
      const label = edgeLabel(state.edgeIds[k]);
      edges.splice(k, 1);
      build(edges);
      say('removed edge ' + label + '; flow cleared.');
      refresh();
    });
    addForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const u = Number(addFrom.sel.value);
      const v = Number(addTo.sel.value);
      const cap = readInt(addCap.input, 0, MAX_CAP, 'capacity');
      const cost = readInt(addCost.input, -MAX_COST, MAX_COST, 'cost');
      if (cap === null || cost === null) return;
      if (u === v) {
        say('input error: an edge needs two different nodes.');
        return;
      }
      const edges = currentEdges();
      edges.push({ u: u, v: v, cap: cap, cost: cost });
      build(edges);
      say('added edge ' + nm(u) + ' to ' + nm(v) + ' with capacity ' + cap + ' and cost ' + cost + '; flow cleared.');
      refresh();
    });

    form.addEventListener('submit', (e) => e.preventDefault());
    bStep.addEventListener('click', doStep);
    bRun.addEventListener('click', doRun);
    bClear.addEventListener('click', () => clearFlow());
    presetSel.addEventListener('change', () => loadPreset(Number(presetSel.value)));

    function nextPreset() {
      loadPreset(state.presetIndex === PRESETS.length - 1 ? 0 : state.presetIndex + 1);
    }

    canvas.addEventListener('keydown', (e) => {
      const k = e.key;
      if (k === ' ' || k === 'Enter') doStep();
      else if (k === 'a' || k === 'A') doRun();
      else if (k === 'c' || k === 'C') clearFlow();
      else if (k === 'n' || k === 'N') nextPreset();
      else return;
      e.preventDefault();
    });
    canvas.addEventListener('click', () => canvas.focus());

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderer.resize(), 60);
    };
    global.addEventListener('resize', onResize);

    renderer.resize();
    loadPreset(state.presetIndex);
    say('ready. Press Step augmentation, or focus the canvas and press Space.');

    return {
      state: state,
      renderer: renderer,
      step: doStep,
      run: doRun,
      clear: clearFlow,
      loadPreset: loadPreset,
      destroy: function () {
        global.removeEventListener('resize', onResize);
        clearTimeout(resizeTimer);
      }
    };
  }

  const API = { MinCostMaxFlow, buildAssignment, extractAssignment, PRESETS, NetworkRenderer, mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.MinCostMaxFlowLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
