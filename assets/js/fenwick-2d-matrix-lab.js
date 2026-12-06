/**
 * Fenwick 2D (Binary Indexed Tree) and Difference-Array Range-Update Lab
 * Rectangle sums in O(log R * log C), rectangle updates through a 2D
 * difference array stored in four Fenwick trees, with every tree cell touched
 * by a query shown on a live canvas.
 * ArcadeVerse - Pure Vanilla JavaScript, no external libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   Fenwick2D        - plain 2D BIT: point add, prefix and rectangle sum, with cell traces
 *   RangeFenwick2D   - four Fenwick2D trees over the difference array: rectangle add + rectangle sum
 *   DifferenceGrid   - plain 2D difference array (reference / teaching model)
 *   bruteForce*      - O(R*C) reference helpers used by the tests and the on-page checker
 *   MatrixRenderer / mount - 2D canvas drawing, controls, aria-live log
 *
 * Coordinates: the public API is 0-indexed and inclusive (row 0..rows-1).
 * Tree cells are reported 1-indexed as { i, j } because the Fenwick index
 * arithmetic (i -= i & -i, i += i & -i) only works from 1.
 */

(function (global) {
  'use strict';

  // ---------------------------------------------------------------- engine

  function isInt(x) {
    return Number.isInteger(x);
  }

  function lowbit(i) {
    return i & -i;
  }

  /** Zero-based inclusive span of positions that tree index i is responsible for. */
  function coverage(i) {
    return { lo: i - lowbit(i), hi: i - 1 };
  }

  function makeMatrix(rows, cols, fill) {
    const m = [];
    for (let r = 0; r < rows; r++) m.push(new Array(cols).fill(fill || 0));
    return m;
  }

  class Fenwick2D {
    constructor(rows, cols) {
      if (!isInt(rows) || rows < 1) throw new RangeError('rows must be a positive integer');
      if (!isInt(cols) || cols < 1) throw new RangeError('cols must be a positive integer');
      this.rows = rows;
      this.cols = cols;
      this.stride = cols + 1;
      this.tree = new Array((rows + 1) * (cols + 1)).fill(0);
    }

    /** Value stored in tree cell (i, j), both 1-indexed. */
    at(i, j) {
      return this.tree[i * this.stride + j];
    }

    /**
     * add delta at 1-indexed (i, j): climbs with i += i & -i, j += j & -j.
     * Returns the list of tree cells written.
     */
    update1(i, j, delta) {
      const cells = [];
      for (let a = i; a <= this.rows; a += lowbit(a)) {
        for (let b = j; b <= this.cols; b += lowbit(b)) {
          this.tree[a * this.stride + b] += delta;
          cells.push({ i: a, j: b });
        }
      }
      return cells;
    }

    /**
     * Sum of the 1-indexed prefix (1..i, 1..j): descends with i -= i & -i.
     * Returns { sum, cells } where cells are the tree cells that were read.
     */
    query1(i, j) {
      const cells = [];
      let sum = 0;
      if (i <= 0 || j <= 0) return { sum: 0, cells: cells };
      for (let a = i; a > 0; a -= lowbit(a)) {
        for (let b = j; b > 0; b -= lowbit(b)) {
          sum += this.tree[a * this.stride + b];
          cells.push({ i: a, j: b });
        }
      }
      return { sum: sum, cells: cells };
    }

    _checkCell(r, c) {
      if (!isInt(r) || r < 0 || r >= this.rows) throw new RangeError('row out of range: ' + r);
      if (!isInt(c) || c < 0 || c >= this.cols) throw new RangeError('col out of range: ' + c);
    }

    /** Point update at 0-indexed (r, c). */
    add(r, c, delta) {
      this._checkCell(r, c);
      return { cells: this.update1(r + 1, c + 1, delta) };
    }

    /** Prefix sum over rows 0..r and cols 0..c; r or c of -1 means empty (0). */
    prefix(r, c) {
      if (!isInt(r) || r < -1 || r >= this.rows) throw new RangeError('row out of range: ' + r);
      if (!isInt(c) || c < -1 || c >= this.cols) throw new RangeError('col out of range: ' + c);
      return this.query1(r + 1, c + 1);
    }

    /** Rectangle sum by inclusion-exclusion over four prefix queries. */
    rangeSum(r1, c1, r2, c2) {
      return rectSum(this, r1, c1, r2, c2);
    }
  }

  /** The four inclusion-exclusion corners of a rectangle, with their sign. */
  function rectTerms(r1, c1, r2, c2) {
    return [
      { name: 'A', sign: 1, row: r2, col: c2 },
      { name: 'B', sign: -1, row: r1 - 1, col: c2 },
      { name: 'C', sign: -1, row: r2, col: c1 - 1 },
      { name: 'D', sign: 1, row: r1 - 1, col: c1 - 1 }
    ];
  }

  function checkRect(rows, cols, r1, c1, r2, c2) {
    [r1, c1, r2, c2].forEach((v) => {
      if (!isInt(v)) throw new RangeError('rectangle bounds must be integers');
    });
    if (r1 < 0 || r2 >= rows || r1 > r2) throw new RangeError('bad row range: ' + r1 + '..' + r2);
    if (c1 < 0 || c2 >= cols || c1 > c2) throw new RangeError('bad col range: ' + c1 + '..' + c2);
  }

  function uniqueCells(lists) {
    const seen = new Set();
    const out = [];
    lists.forEach((list) => {
      list.forEach((cell) => {
        const k = cell.i + ',' + cell.j;
        if (!seen.has(k)) {
          seen.add(k);
          out.push(cell);
        }
      });
    });
    return out;
  }

  /**
   * Works for anything exposing rows, cols and prefix(r, c) -> { sum, cells }.
   * Returns { sum, terms, cells } where terms hold each corner's own trace.
   */
  function rectSum(tree, r1, c1, r2, c2) {
    checkRect(tree.rows, tree.cols, r1, c1, r2, c2);
    let sum = 0;
    const terms = rectTerms(r1, c1, r2, c2).map((t) => {
      const q = tree.prefix(t.row, t.col);
      sum += t.sign * q.sum;
      return { name: t.name, sign: t.sign, row: t.row, col: t.col, sum: q.sum, cells: q.cells };
    });
    return { sum: sum, terms: terms, cells: uniqueCells(terms.map((t) => t.cells)) };
  }

  /**
   * Rectangle add / rectangle sum. Let D be the 2D difference array of the
   * matrix a. Then prefix(x, y) = sum over D[i][j] * (x+1-i) * (y+1-j), which
   * expands into four sums kept in four Fenwick trees:
   *   S1 = sum D, S2 = sum D*i, S3 = sum D*j, S4 = sum D*i*j.
   * A rectangle add touches only four cells of D.
   */
  class RangeFenwick2D {
    constructor(rows, cols) {
      this.rows = rows;
      this.cols = cols;
      this.t1 = new Fenwick2D(rows, cols);
      this.t2 = new Fenwick2D(rows, cols);
      this.t3 = new Fenwick2D(rows, cols);
      this.t4 = new Fenwick2D(rows, cols);
    }

    /** The tree for display: 1 = sum D, 2 = sum D*i, 3 = sum D*j, 4 = sum D*i*j. */
    treeFor(k) {
      return [null, this.t1, this.t2, this.t3, this.t4][k] || this.t1;
    }

    _diffPoint(i, j, v) {
      // i, j are 1-indexed positions of the difference array
      if (i > this.rows || j > this.cols || v === 0) return [];
      this.t2.update1(i, j, v * i);
      this.t3.update1(i, j, v * j);
      this.t4.update1(i, j, v * i * j);
      return this.t1.update1(i, j, v);
    }

    /** Add v to every cell of the rectangle; returns the tree cells written. */
    rangeAdd(r1, c1, r2, c2, v) {
      checkRect(this.rows, this.cols, r1, c1, r2, c2);
      if (!isInt(v) && !Number.isFinite(v)) throw new RangeError('value must be a finite number');
      const lists = [
        this._diffPoint(r1 + 1, c1 + 1, v),
        this._diffPoint(r1 + 1, c2 + 2, -v),
        this._diffPoint(r2 + 2, c1 + 1, -v),
        this._diffPoint(r2 + 2, c2 + 2, v)
      ];
      return { cells: uniqueCells(lists), writes: lists.reduce((s, l) => s + l.length, 0) };
    }

    /** Point add is a 1x1 rectangle add. */
    add(r, c, v) {
      return this.rangeAdd(r, c, r, c, v);
    }

    prefix(r, c) {
      if (!isInt(r) || r < -1 || r >= this.rows) throw new RangeError('row out of range: ' + r);
      if (!isInt(c) || c < -1 || c >= this.cols) throw new RangeError('col out of range: ' + c);
      const x = r + 1;
      const y = c + 1;
      const q1 = this.t1.query1(x, y);
      if (x === 0 || y === 0) return q1;
      const s2 = this.t2.query1(x, y).sum;
      const s3 = this.t3.query1(x, y).sum;
      const s4 = this.t4.query1(x, y).sum;
      return { sum: (x + 1) * (y + 1) * q1.sum - (y + 1) * s2 - (x + 1) * s3 + s4, cells: q1.cells };
    }

    rangeSum(r1, c1, r2, c2) {
      return rectSum(this, r1, c1, r2, c2);
    }

    get(r, c) {
      return this.rangeSum(r, c, r, c).sum;
    }
  }

  /** Plain 2D difference array: the model behind the four-tree trick. */
  class DifferenceGrid {
    constructor(rows, cols) {
      this.rows = rows;
      this.cols = cols;
      this.diff = makeMatrix(rows + 1, cols + 1, 0);
    }

    rangeAdd(r1, c1, r2, c2, v) {
      checkRect(this.rows, this.cols, r1, c1, r2, c2);
      this.diff[r1][c1] += v;
      this.diff[r1][c2 + 1] -= v;
      this.diff[r2 + 1][c1] -= v;
      this.diff[r2 + 1][c2 + 1] += v;
    }

    /** Rebuild the real matrix with a 2D running sum of the difference array. */
    materialize() {
      const out = makeMatrix(this.rows, this.cols, 0);
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          out[r][c] = this.diff[r][c] +
            (r > 0 ? out[r - 1][c] : 0) +
            (c > 0 ? out[r][c - 1] : 0) -
            (r > 0 && c > 0 ? out[r - 1][c - 1] : 0);
        }
      }
      return out;
    }
  }

  /** Reference: (rows+1) x (cols+1) prefix-sum table of a plain matrix. */
  function prefixTable(matrix) {
    const rows = matrix.length;
    const cols = rows ? matrix[0].length : 0;
    const p = makeMatrix(rows + 1, cols + 1, 0);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        p[r + 1][c + 1] = matrix[r][c] + p[r][c + 1] + p[r + 1][c] - p[r][c];
      }
    }
    return p;
  }

  /** Reference: rectangle sum straight from a prefix table. */
  function prefixRangeSum(table, r1, c1, r2, c2) {
    return table[r2 + 1][c2 + 1] - table[r1][c2 + 1] - table[r2 + 1][c1] + table[r1][c1];
  }

  /** Reference: O(area) double loop. */
  function bruteForceSum(matrix, r1, c1, r2, c2) {
    let s = 0;
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) s += matrix[r][c];
    return s;
  }

  function bruteForceAdd(matrix, r1, c1, r2, c2, v) {
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) matrix[r][c] += v;
  }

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

  const TERM_COLORS = { A: '#34d399', B: '#fb7185', C: '#fbbf24', D: '#38bdf8' };
  const TERM_ORDER = ['A', 'B', 'C', 'D'];
  const COLORS = {
    bg: '#0b1220',
    cell: '#1e293b',
    cellAlt: '#172033',
    grid: '#334155',
    text: '#e2e8f0',
    muted: '#a8b3c7',
    rect: 'rgba(56, 189, 248, 0.30)',
    rectEdge: '#38bdf8',
    touched: 'rgba(251, 191, 36, 0.28)',
    cursor: '#f8fafc',
    inspect: '#c084fc'
  };

  class MatrixRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.state = null;
      this.geom = null;
      this.dpr = 1;
    }

    resize() {
      const w = Math.max(240, Math.floor(this.canvas.clientWidth || 640));
      this.dpr = Math.max(1, Math.min(2, global.devicePixelRatio || 1));
      this.geom = this._layout(w);
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(this.geom.height * this.dpr);
      this.canvas.style.height = this.geom.height + 'px';
      this.draw();
    }

    _layout(w) {
      const rows = this.state ? this.state.rows : 8;
      const cols = this.state ? this.state.cols : 8;
      const pad = 10;
      const gutter = 18;
      const titleH = 22;
      const wide = w >= 640;
      const panelW = wide ? Math.floor((w - 3 * pad) / 2) : w - 2 * pad;
      const cell = Math.max(14, Math.min(48, Math.floor((panelW - gutter) / cols)));
      const panelH = titleH + gutter + rows * cell;
      const mk = (x, y) => ({ x: x, y: y, gx: x + gutter, gy: y + titleH + gutter, w: panelW, h: panelH });
      const matrix = mk(pad, pad);
      const tree = wide ? mk(2 * pad + panelW, pad) : mk(pad, 2 * pad + panelH);
      const height = wide ? panelH + 2 * pad : 2 * panelH + 3 * pad;
      return { w: w, height: height, cell: cell, gutter: gutter, titleH: titleH, matrix: matrix, tree: tree };
    }

    setState(s) {
      const sizeChanged = !this.state || this.state.rows !== s.rows || this.state.cols !== s.cols;
      this.state = s;
      if (sizeChanged) this.resize();
      else this.draw();
    }

    /** Map a canvas point to { panel, r, c } (0-indexed; tree cells use i-1, j-1). */
    cellAt(x, y, clamp) {
      const g = this.geom;
      const s = this.state;
      if (!g || !s) return null;
      const panels = [['matrix', g.matrix], ['tree', g.tree]];
      for (let k = 0; k < panels.length; k++) {
        const p = panels[k][1];
        const c = Math.floor((x - p.gx) / g.cell);
        const r = Math.floor((y - p.gy) / g.cell);
        const inside = r >= 0 && r < s.rows && c >= 0 && c < s.cols;
        if (inside) return { panel: panels[k][0], r: r, c: c };
      }
      if (clamp) {
        const p = g.matrix;
        const c = Math.max(0, Math.min(s.cols - 1, Math.floor((x - p.gx) / g.cell)));
        const r = Math.max(0, Math.min(s.rows - 1, Math.floor((y - p.gy) / g.cell)));
        return { panel: 'matrix', r: r, c: c };
      }
      return null;
    }

    draw() {
      const s = this.state;
      const g = this.geom;
      if (!s || !g) return;
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, g.w, g.height);
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, g.w, g.height);
      this._drawMatrix(ctx, g, s);
      this._drawTree(ctx, g, s);
    }

    _panelHead(ctx, p, g, title, cols, rows, oneBased) {
      ctx.fillStyle = COLORS.text;
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, p.x, p.y + g.titleH / 2, p.w);
      ctx.fillStyle = COLORS.muted;
      ctx.font = Math.max(9, Math.min(11, g.cell * 0.4)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const off = oneBased ? 1 : 0;
      for (let c = 0; c < cols; c++) ctx.fillText(String(c + off), p.gx + c * g.cell + g.cell / 2, p.gy - g.gutter / 2);
      for (let r = 0; r < rows; r++) ctx.fillText(String(r + off), p.x + g.gutter / 2, p.gy + r * g.cell + g.cell / 2);
    }

    _drawCells(ctx, p, g, s, grid) {
      const fs = Math.max(9, Math.min(14, g.cell * 0.36));
      ctx.font = fs + 'px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let r = 0; r < s.rows; r++) {
        for (let c = 0; c < s.cols; c++) {
          const x = p.gx + c * g.cell;
          const y = p.gy + r * g.cell;
          ctx.fillStyle = (r + c) % 2 ? COLORS.cellAlt : COLORS.cell;
          ctx.fillRect(x, y, g.cell, g.cell);
        }
      }
      return grid;
    }

    _drawValues(ctx, p, g, s, grid) {
      ctx.fillStyle = COLORS.text;
      for (let r = 0; r < s.rows; r++) {
        for (let c = 0; c < s.cols; c++) {
          ctx.fillText(String(grid[r][c]), p.gx + c * g.cell + g.cell / 2, p.gy + r * g.cell + g.cell / 2 + 1, g.cell - 3);
        }
      }
    }

    _gridLines(ctx, p, g, s) {
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let r = 0; r <= s.rows; r++) {
        ctx.moveTo(p.gx, p.gy + r * g.cell + 0.5);
        ctx.lineTo(p.gx + s.cols * g.cell, p.gy + r * g.cell + 0.5);
      }
      for (let c = 0; c <= s.cols; c++) {
        ctx.moveTo(p.gx + c * g.cell + 0.5, p.gy);
        ctx.lineTo(p.gx + c * g.cell + 0.5, p.gy + s.rows * g.cell);
      }
      ctx.stroke();
    }

    _drawMatrix(ctx, g, s) {
      const p = g.matrix;
      this._panelHead(ctx, p, g, 'Matrix a (0-based rows and columns)', s.cols, s.rows, false);
      this._drawCells(ctx, p, g, s, s.values);
      const q = s.rect;
      ctx.fillStyle = COLORS.rect;
      ctx.fillRect(p.gx + q.c1 * g.cell, p.gy + q.r1 * g.cell, (q.c2 - q.c1 + 1) * g.cell, (q.r2 - q.r1 + 1) * g.cell);
      this._drawValues(ctx, p, g, s, s.values);
      this._gridLines(ctx, p, g, s);
      ctx.strokeStyle = COLORS.rectEdge;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(p.gx + q.c1 * g.cell + 1, p.gy + q.r1 * g.cell + 1, (q.c2 - q.c1 + 1) * g.cell - 2, (q.r2 - q.r1 + 1) * g.cell - 2);
      if (s.inspect) {
        const a = coverage(s.inspect.i);
        const b = coverage(s.inspect.j);
        ctx.strokeStyle = COLORS.inspect;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        ctx.strokeRect(p.gx + b.lo * g.cell + 3, p.gy + a.lo * g.cell + 3, (b.hi - b.lo + 1) * g.cell - 6, (a.hi - a.lo + 1) * g.cell - 6);
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = COLORS.cursor;
      ctx.lineWidth = 2;
      ctx.strokeRect(p.gx + s.cursor.c * g.cell + 3, p.gy + s.cursor.r * g.cell + 3, g.cell - 6, g.cell - 6);
    }

    _drawTree(ctx, g, s) {
      const p = g.tree;
      this._panelHead(ctx, p, g, s.treeLabel, s.cols, s.rows, true);
      this._drawCells(ctx, p, g, s, s.tree);
      const dotPos = { A: [0, 0], B: [1, 0], C: [0, 1], D: [1, 1] };
      const r = Math.max(2, Math.min(4, g.cell * 0.11));
      for (const key of Object.keys(s.touched)) {
        const parts = key.split(',');
        const i = Number(parts[0]);
        const j = Number(parts[1]);
        const x = p.gx + (j - 1) * g.cell;
        const y = p.gy + (i - 1) * g.cell;
        ctx.fillStyle = COLORS.touched;
        ctx.fillRect(x, y, g.cell, g.cell);
      }
      this._drawValues(ctx, p, g, s, s.tree);
      this._gridLines(ctx, p, g, s);
      for (const key of Object.keys(s.touched)) {
        const parts = key.split(',');
        const x = p.gx + (Number(parts[1]) - 1) * g.cell;
        const y = p.gy + (Number(parts[0]) - 1) * g.cell;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1.5, y + 1.5, g.cell - 3, g.cell - 3);
        s.touched[key].forEach((name) => {
          const pos = dotPos[name];
          ctx.fillStyle = TERM_COLORS[name];
          ctx.beginPath();
          ctx.arc(x + r + 3 + pos[0] * (g.cell - 2 * r - 6), y + r + 3 + pos[1] * (g.cell - 2 * r - 6), r, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }
  }

  // ----------------------------------------------------------------- mount

  const DEFAULT_ROWS = 8;
  const DEFAULT_COLS = 8;
  const MAX_DIM = 12;
  const TREE_LABELS = {
    1: 'BIT tree 1 of 4: sum of D (1-based indices)',
    2: 'BIT tree 2 of 4: sum of D*i (1-based indices)',
    3: 'BIT tree 3 of 4: sum of D*j (1-based indices)',
    4: 'BIT tree 4 of 4: sum of D*i*j (1-based indices)'
  };

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function clampInt(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function mount(container, options) {
    const opts = options || {};
    const rand = mulberry32(opts.seed || 2403);

    const state = {
      rows: clampInt(opts.rows || DEFAULT_ROWS, 1, MAX_DIM),
      cols: clampInt(opts.cols || DEFAULT_COLS, 1, MAX_DIM),
      engine: null,
      plain: null,
      rect: { r1: 1, c1: 1, r2: 3, c2: 3 },
      anchor: { r: 1, c: 1 },
      cursor: { r: 3, c: 3 },
      inspect: null,
      treeNo: 1,
      query: null,
      opCount: 0,
      dragging: false
    };

    container.classList.add('f2d-lab');
    container.textContent = '';

    const title = el('h2', { class: 'f2d-title' }, 'Fenwick 2D tree: rectangle sums and range updates');
    const intro = el('p', { class: 'f2d-intro' },
      'Drag a rectangle on the matrix. The tree panel highlights the exact cells read by the four corner prefix ' +
      'queries (i -= i & -i in both axes). Rectangle adds go through a 2D difference array, so they write only four ' +
      'positions per tree, climbing with i += i & -i.');

    const form = el('form', { class: 'f2d-controls', 'aria-label': 'Fenwick 2D operations' });
    const mkNum = (id, label, val, min, max) => {
      const wrap = el('label', { class: 'f2d-field', for: id });
      wrap.appendChild(el('span', null, label));
      const input = el('input', { id: id, type: 'number', min: String(min), max: String(max), step: '1', value: String(val), inputmode: 'numeric' });
      wrap.appendChild(input);
      return { wrap: wrap, input: input };
    };
    const fR1 = mkNum('f2d-r1', 'Top row', 1, 0, MAX_DIM - 1);
    const fC1 = mkNum('f2d-c1', 'Left col', 1, 0, MAX_DIM - 1);
    const fR2 = mkNum('f2d-r2', 'Bottom row', 3, 0, MAX_DIM - 1);
    const fC2 = mkNum('f2d-c2', 'Right col', 3, 0, MAX_DIM - 1);
    const fVal = mkNum('f2d-val', 'Add value', 5, -999, 999);
    const fRows = mkNum('f2d-rows', 'Rows', state.rows, 1, MAX_DIM);
    const fCols = mkNum('f2d-cols', 'Cols', state.cols, 1, MAX_DIM);
    const mkBtn = (txt, id) => el('button', { type: 'button', class: 'f2d-btn', id: id }, txt);
    const bQuery = mkBtn('Query sum', 'f2d-query');
    const bPoint = mkBtn('Point add', 'f2d-point');
    const bRange = mkBtn('Rectangle add', 'f2d-range');
    const bRandom = mkBtn('Random fill', 'f2d-random');
    const bResize = mkBtn('Apply size', 'f2d-resize');
    const bReset = mkBtn('Reset', 'f2d-reset');

    const treeWrap = el('label', { class: 'f2d-field f2d-treesel', for: 'f2d-tree' });
    treeWrap.appendChild(el('span', null, 'Tree shown'));
    const treeSel = el('select', { id: 'f2d-tree' });
    [1, 2, 3, 4].forEach((k) => treeSel.appendChild(el('option', { value: String(k) }, 'Tree ' + k + ' (' + ['D', 'D*i', 'D*j', 'D*i*j'][k - 1] + ')')));
    treeWrap.appendChild(treeSel);

    [fR1.wrap, fC1.wrap, fR2.wrap, fC2.wrap, bQuery, fVal.wrap, bPoint, bRange, bRandom, fRows.wrap, fCols.wrap, bResize, treeWrap, bReset]
      .forEach((c) => form.appendChild(c));

    const help = el('p', { class: 'f2d-help', id: 'f2d-help' },
      'Pointer: drag on the matrix to choose a rectangle, click a tree cell to see which block it covers. ' +
      'Canvas keys: arrows move the cursor, Shift plus arrows grow the rectangle, Q logs the query, P adds the value at the cursor, ' +
      'A adds it to the whole rectangle, 1 to 4 pick the tree, R resets, Escape collapses the rectangle.');

    const canvas = el('canvas', {
      class: 'f2d-canvas', tabindex: '0', role: 'application', width: '720', height: '400',
      'aria-label': 'Matrix on one side and the Fenwick tree cells touched by the current rectangle query on the other',
      'aria-describedby': 'f2d-help'
    });

    const legend = el('ul', { class: 'f2d-legend', 'aria-label': 'Corner terms' });
    const stats = el('div', { class: 'f2d-stats' });
    const statA = el('div', { class: 'f2d-stat' });
    const statB = el('div', { class: 'f2d-stat' });
    stats.appendChild(statA);
    stats.appendChild(statB);

    const logTitle = el('h3', { class: 'f2d-log-title' }, 'Operation log');
    const log = el('ol', { class: 'f2d-log', 'aria-live': 'polite', 'aria-label': 'Operation log', role: 'log' });

    [title, intro, form, help, canvas, legend, stats, logTitle, log].forEach((c) => container.appendChild(c));
    const renderer = new MatrixRenderer(canvas);

    function say(msg) {
      log.appendChild(el('li', null, '#' + (++state.opCount) + ' ' + msg));
      while (log.children.length > 60) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    }

    function readValues() {
      const out = makeMatrix(state.rows, state.cols, 0);
      for (let r = 0; r < state.rows; r++) for (let c = 0; c < state.cols; c++) out[r][c] = state.engine.get(r, c);
      return out;
    }

    function readTree() {
      const t = state.engine.treeFor(state.treeNo);
      const out = makeMatrix(state.rows, state.cols, 0);
      for (let i = 1; i <= state.rows; i++) for (let j = 1; j <= state.cols; j++) out[i - 1][j - 1] = t.at(i, j);
      return out;
    }

    function computeQuery() {
      const q = state.rect;
      state.query = state.engine.rangeSum(q.r1, q.c1, q.r2, q.c2);
    }

    function termText(t) {
      const where = '(' + t.row + ', ' + t.col + ')';
      const cells = t.cells.length ? t.cells.map((c) => '(' + c.i + ',' + c.j + ')').join(' ') : 'none';
      return t.name + ' ' + (t.sign > 0 ? '+' : '-') + ' prefix' + where + ' = ' + t.sum + ' from cells ' + cells;
    }

    function refresh() {
      computeQuery();
      const q = state.rect;
      const touched = {};
      state.query.terms.forEach((t) => {
        t.cells.forEach((c) => {
          const k = c.i + ',' + c.j;
          (touched[k] = touched[k] || []).push(t.name);
        });
      });
      renderer.setState({
        rows: state.rows, cols: state.cols, values: readValues(), tree: readTree(), rect: q, cursor: state.cursor,
        inspect: state.inspect, touched: touched, treeLabel: TREE_LABELS[state.treeNo]
      });
      const brute = bruteForceSum(state.plain, q.r1, q.c1, q.r2, q.c2);
      const area = (q.r2 - q.r1 + 1) * (q.c2 - q.c1 + 1);
      fillStat(statA, 'Rectangle (' + q.r1 + ',' + q.c1 + ') to (' + q.r2 + ',' + q.c2 + ')', [
        'BIT sum: ' + state.query.sum,
        'brute force over ' + area + ' cells: ' + brute + (brute === state.query.sum ? ' (match)' : ' (MISMATCH)'),
        'distinct tree cells read: ' + state.query.cells.length + ' of ' + (state.rows * state.cols)
      ]);
      fillStat(statB, 'Inclusion-exclusion terms', state.query.terms.map(termText));
      legend.textContent = '';
      TERM_ORDER.forEach((name, k) => {
        const t = state.query.terms[k];
        const li = el('li', { class: 'f2d-chip' });
        const dot = el('span', { class: 'f2d-dot', 'aria-hidden': 'true' });
        dot.style.background = TERM_COLORS[name];
        li.appendChild(dot);
        li.appendChild(document.createTextNode(name + ' ' + (t.sign > 0 ? '+' : '-') + ' prefix(' + t.row + ', ' + t.col + ')'));
        legend.appendChild(li);
      });
      fR1.input.value = String(q.r1);
      fC1.input.value = String(q.c1);
      fR2.input.value = String(q.r2);
      fC2.input.value = String(q.c2);
    }

    function fillStat(box, head, lines) {
      box.textContent = '';
      box.appendChild(el('strong', null, head));
      lines.forEach((l) => box.appendChild(el('div', null, l)));
    }

    function build(rows, cols) {
      state.rows = rows;
      state.cols = cols;
      state.engine = new RangeFenwick2D(rows, cols);
      state.plain = makeMatrix(rows, cols, 0);
      fR1.input.max = fR2.input.max = String(rows - 1);
      fC1.input.max = fC2.input.max = String(cols - 1);
      state.rect = { r1: Math.min(1, rows - 1), c1: Math.min(1, cols - 1), r2: Math.min(3, rows - 1), c2: Math.min(3, cols - 1) };
      state.anchor = { r: state.rect.r1, c: state.rect.c1 };
      state.cursor = { r: state.rect.r2, c: state.rect.c2 };
      state.inspect = null;
    }

    function setRect(r1, c1, r2, c2) {
      state.rect = {
        r1: clampInt(Math.min(r1, r2), 0, state.rows - 1), r2: clampInt(Math.max(r1, r2), 0, state.rows - 1),
        c1: clampInt(Math.min(c1, c2), 0, state.cols - 1), c2: clampInt(Math.max(c1, c2), 0, state.cols - 1)
      };
    }

    function announceQuery() {
      const q = state.rect;
      const terms = state.query.terms.map(termText).join('; ');
      say('query rows ' + q.r1 + '..' + q.r2 + ', cols ' + q.c1 + '..' + q.c2 + ' = ' + state.query.sum +
        ' using ' + state.query.cells.length + ' distinct tree cells. ' + terms + '.');
    }

    function readNumber(input, lo, hi, label) {
      const v = Number(input.value);
      if (input.value === '' || !Number.isInteger(v) || v < lo || v > hi) {
        say('input error: ' + label + ' must be an integer from ' + lo + ' to ' + hi + '.');
        return null;
      }
      return v;
    }

    function readRectFields() {
      const r1 = readNumber(fR1.input, 0, state.rows - 1, 'top row');
      const c1 = readNumber(fC1.input, 0, state.cols - 1, 'left col');
      const r2 = readNumber(fR2.input, 0, state.rows - 1, 'bottom row');
      const c2 = readNumber(fC2.input, 0, state.cols - 1, 'right col');
      if (r1 === null || c1 === null || r2 === null || c2 === null) return false;
      setRect(r1, c1, r2, c2);
      state.anchor = { r: state.rect.r1, c: state.rect.c1 };
      state.cursor = { r: state.rect.r2, c: state.rect.c2 };
      return true;
    }

    function doRangeAdd(v) {
      const q = state.rect;
      const w = state.engine.rangeAdd(q.r1, q.c1, q.r2, q.c2, v);
      bruteForceAdd(state.plain, q.r1, q.c1, q.r2, q.c2, v);
      refresh();
      say('rectangle add ' + v + ' on rows ' + q.r1 + '..' + q.r2 + ', cols ' + q.c1 + '..' + q.c2 +
        ': four difference-array corners, ' + w.writes + ' tree-cell writes across ' + w.cells.length + ' distinct cells per tree.');
    }

    function doPointAdd(r, c, v) {
      const w = state.engine.add(r, c, v);
      state.plain[r][c] += v;
      refresh();
      say('point add ' + v + ' at (' + r + ', ' + c + '): ' + w.writes + ' tree-cell writes per tree (update path i += i & -i).');
    }

    function randomFill() {
      build(state.rows, state.cols);
      for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
          const v = Math.floor(rand() * 19) - 9;
          if (v !== 0) {
            state.engine.add(r, c, v);
            state.plain[r][c] += v;
          }
        }
      }
      refresh();
      say('random fill: integers from -9 to 9 applied as point updates.');
    }

    function reset() {
      build(state.rows, state.cols);
      refresh();
      say('reset: ' + state.rows + ' x ' + state.cols + ' zero matrix.');
    }

    function selectTree(k) {
      state.treeNo = k;
      treeSel.value = String(k);
      refresh();
    }

    bQuery.addEventListener('click', () => {
      if (readRectFields()) {
        refresh();
        announceQuery();
      }
    });
    bPoint.addEventListener('click', () => {
      const v = readNumber(fVal.input, -999, 999, 'value');
      if (v !== null) doPointAdd(state.cursor.r, state.cursor.c, v);
    });
    bRange.addEventListener('click', () => {
      const v = readNumber(fVal.input, -999, 999, 'value');
      if (v !== null && readRectFields()) doRangeAdd(v);
    });
    bRandom.addEventListener('click', randomFill);
    bReset.addEventListener('click', reset);
    bResize.addEventListener('click', () => {
      const r = readNumber(fRows.input, 1, MAX_DIM, 'rows');
      const c = readNumber(fCols.input, 1, MAX_DIM, 'cols');
      if (r === null || c === null) return;
      build(r, c);
      refresh();
      say('resized to ' + r + ' x ' + c + '.');
    });
    treeSel.addEventListener('change', () => selectTree(Number(treeSel.value)));
    [fR1, fC1, fR2, fC2].forEach((f) => f.input.addEventListener('change', () => {
      if (readRectFields()) refresh();
    }));
    form.addEventListener('submit', (e) => e.preventDefault());

    canvas.addEventListener('keydown', (e) => {
      const k = e.key;
      const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (moves[k]) {
        const m = moves[k];
        state.cursor = { r: clampInt(state.cursor.r + m[0], 0, state.rows - 1), c: clampInt(state.cursor.c + m[1], 0, state.cols - 1) };
        if (!e.shiftKey) state.anchor = { r: state.cursor.r, c: state.cursor.c };
        setRect(state.anchor.r, state.anchor.c, state.cursor.r, state.cursor.c);
        refresh();
      } else if (k === 'q' || k === 'Q' || k === 'Enter') {
        announceQuery();
      } else if (k === 'p' || k === 'P') {
        const v = readNumber(fVal.input, -999, 999, 'value');
        if (v !== null) doPointAdd(state.cursor.r, state.cursor.c, v);
      } else if (k === 'a' || k === 'A') {
        const v = readNumber(fVal.input, -999, 999, 'value');
        if (v !== null) doRangeAdd(v);
      } else if (k >= '1' && k <= '4') {
        selectTree(Number(k));
      } else if (k === 'r' || k === 'R') {
        reset();
      } else if (k === 'Escape') {
        state.anchor = { r: state.cursor.r, c: state.cursor.c };
        setRect(state.cursor.r, state.cursor.c, state.cursor.r, state.cursor.c);
        state.inspect = null;
        refresh();
      } else return;
      e.preventDefault();
    });

    function pointOf(e) {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    }

    canvas.addEventListener('pointerdown', (e) => {
      const p = pointOf(e);
      const hit = renderer.cellAt(p.x, p.y, false);
      if (!hit) return;
      canvas.focus();
      if (hit.panel === 'tree') {
        state.inspect = { i: hit.r + 1, j: hit.c + 1 };
        const a = coverage(state.inspect.i);
        const b = coverage(state.inspect.j);
        refresh();
        say('tree cell (' + state.inspect.i + ', ' + state.inspect.j + ') covers rows ' + a.lo + '..' + a.hi +
          ' and cols ' + b.lo + '..' + b.hi + ' of the difference weights; stored value ' + state.engine.treeFor(state.treeNo).at(state.inspect.i, state.inspect.j) + '.');
        return;
      }
      state.inspect = null;
      state.dragging = true;
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events have no active pointer */ }
      }
      state.anchor = { r: hit.r, c: hit.c };
      state.cursor = { r: hit.r, c: hit.c };
      setRect(hit.r, hit.c, hit.r, hit.c);
      refresh();
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!state.dragging) return;
      const p = pointOf(e);
      const hit = renderer.cellAt(p.x, p.y, true);
      state.cursor = { r: hit.r, c: hit.c };
      setRect(state.anchor.r, state.anchor.c, hit.r, hit.c);
      refresh();
    });
    const endDrag = () => {
      if (!state.dragging) return;
      state.dragging = false;
      announceQuery();
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderer.resize(), 60);
    };
    global.addEventListener('resize', onResize);

    build(state.rows, state.cols);
    refresh();
    renderer.resize();
    say('ready: ' + state.rows + ' x ' + state.cols + ' matrix. Try Random fill, then drag a rectangle.');

    return {
      state: state,
      renderer: renderer,
      reset: reset,
      randomFill: randomFill,
      rangeAdd: (r1, c1, r2, c2, v) => {
        setRect(r1, c1, r2, c2);
        doRangeAdd(v);
      },
      pointAdd: doPointAdd,
      query: (r1, c1, r2, c2) => {
        setRect(r1, c1, r2, c2);
        refresh();
        announceQuery();
        return state.query.sum;
      },
      destroy: function () {
        global.removeEventListener('resize', onResize);
        clearTimeout(resizeTimer);
      }
    };
  }

  const API = {
    Fenwick2D, RangeFenwick2D, DifferenceGrid, MatrixRenderer, mount,
    lowbit, coverage, rectTerms, prefixTable, prefixRangeSum, bruteForceSum, bruteForceAdd, makeMatrix, mulberry32
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.Fenwick2DMatrixLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
