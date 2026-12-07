/**
 * A* vs. Jump Point Search (JPS) Grid Pathfinder Lab
 * Side-by-side comparison on an editable uniform-cost grid.
 * ArcadeVerse - Pure Vanilla JavaScript, no external libraries.
 *
 * Movement rule (stated once, used identically by A* and JPS):
 *   - 8-connected moves. Straight steps cost 1, diagonal steps cost sqrt(2).
 *   - A diagonal step is legal only when BOTH orthogonally adjacent cells and
 *     the target cell are free. Corner cutting and squeezing between two
 *     diagonal obstacles are therefore forbidden.
 *   - Cells outside the grid count as obstacles.
 *
 * Layers (kept apart so the engine is testable under node):
 *   Grid, searchAStar, searchJPS, validatePath, compare - pure, no DOM
 *   GridRenderer / mount                                 - 2D canvas, controls, aria-live log
 */

(function (global) {
  'use strict';

  // ---------------------------------------------------------------- engine

  const SQRT2 = Math.SQRT2;
  const EPS = 1e-9;
  const DIRS8 = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1]
  ];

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

  /** Octile distance: the exact shortest cost on an empty 8-connected grid. */
  function octile(dx, dy) {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    return ax + ay + (SQRT2 - 2) * Math.min(ax, ay);
  }

  class Grid {
    constructor(w, h) {
      if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) {
        throw new RangeError('grid size must be positive integers');
      }
      this.w = w;
      this.h = h;
      this.cells = new Uint8Array(w * h);
    }

    /** Build from rows of text: '#' is an obstacle, anything else is free. */
    static fromRows(rows) {
      const g = new Grid(rows[0].length, rows.length);
      rows.forEach((row, y) => {
        for (let x = 0; x < g.w; x++) if (row[x] === '#') g.cells[y * g.w + x] = 1;
      });
      return g;
    }

    inBounds(x, y) {
      return x >= 0 && y >= 0 && x < this.w && y < this.h;
    }

    isBlocked(x, y) {
      return x < 0 || y < 0 || x >= this.w || y >= this.h || this.cells[y * this.w + x] === 1;
    }

    isFree(x, y) {
      return !this.isBlocked(x, y);
    }

    set(x, y, blocked) {
      if (this.inBounds(x, y)) this.cells[y * this.w + x] = blocked ? 1 : 0;
    }

    toggle(x, y) {
      if (this.inBounds(x, y)) this.cells[y * this.w + x] ^= 1;
    }

    clear() {
      this.cells.fill(0);
    }

    clone() {
      const g = new Grid(this.w, this.h);
      g.cells.set(this.cells);
      return g;
    }

    count() {
      let n = 0;
      for (let i = 0; i < this.cells.length; i++) n += this.cells[i];
      return n;
    }

    /** Fill with random obstacles at the given density, keeping `keep` cells free. */
    randomize(rand, density, keep) {
      this.clear();
      for (let i = 0; i < this.cells.length; i++) this.cells[i] = rand() < density ? 1 : 0;
      (keep || []).forEach((p) => this.set(p.x, p.y, false));
    }

    /**
     * Move legality for A* and JPS. Straight: target must be free.
     * Diagonal: target and both orthogonal neighbours must be free.
     */
    canMove(x, y, dx, dy) {
      if (this.isBlocked(x + dx, y + dy)) return false;
      if (dx !== 0 && dy !== 0) {
        return this.isFree(x + dx, y) && this.isFree(x, y + dy);
      }
      return true;
    }
  }

  /** Binary min-heap ordered by f, ties broken toward larger g. */
  class Heap {
    constructor() {
      this.f = [];
      this.g = [];
      this.id = [];
    }

    get size() {
      return this.id.length;
    }

    _less(i, j) {
      const d = this.f[i] - this.f[j];
      if (d < -EPS) return true;
      if (d > EPS) return false;
      return this.g[i] > this.g[j];
    }

    _swap(i, j) {
      let t = this.f[i]; this.f[i] = this.f[j]; this.f[j] = t;
      t = this.g[i]; this.g[i] = this.g[j]; this.g[j] = t;
      t = this.id[i]; this.id[i] = this.id[j]; this.id[j] = t;
    }

    push(f, g, id) {
      this.f.push(f);
      this.g.push(g);
      this.id.push(id);
      let i = this.id.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (!this._less(i, p)) break;
        this._swap(i, p);
        i = p;
      }
    }

    pop() {
      const top = { f: this.f[0], g: this.g[0], id: this.id[0] };
      const last = this.id.length - 1;
      this._swap(0, last);
      this.f.pop();
      this.g.pop();
      this.id.pop();
      let i = 0;
      const n = this.id.length;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < n && this._less(l, m)) m = l;
        if (r < n && this._less(r, m)) m = r;
        if (m === i) break;
        this._swap(i, m);
        i = m;
      }
      return top;
    }
  }

  function emptyResult(algorithm, reason) {
    return {
      algorithm: algorithm,
      found: false,
      reason: reason || 'no path',
      cost: Infinity,
      path: [],
      expanded: 0,
      expandedOrder: [],
      generated: 0,
      scanned: 0,
      jumpPoints: [],
      jumpPath: []
    };
  }

  /** Shared endpoint check; returns a result when the query is trivial or invalid. */
  function trivialCase(grid, start, goal, algorithm) {
    if (!grid.inBounds(start.x, start.y) || !grid.inBounds(goal.x, goal.y)) {
      return emptyResult(algorithm, 'endpoint outside grid');
    }
    if (grid.isBlocked(start.x, start.y)) return emptyResult(algorithm, 'start is blocked');
    if (grid.isBlocked(goal.x, goal.y)) return emptyResult(algorithm, 'goal is blocked');
    if (start.x === goal.x && start.y === goal.y) {
      const r = emptyResult(algorithm, 'start equals goal');
      r.found = true;
      r.cost = 0;
      r.path = [{ x: start.x, y: start.y }];
      r.jumpPath = [{ x: start.x, y: start.y }];
      return r;
    }
    return null;
  }

  /** Walk parent links back from the goal and return cell ids start -> goal. */
  function chain(parent, goalId) {
    const ids = [];
    for (let id = goalId; id !== -1; id = parent[id]) ids.push(id);
    return ids.reverse();
  }

  /** Total cost of a path of adjacent cells. */
  function pathCost(path) {
    let c = 0;
    for (let i = 1; i < path.length; i++) {
      c += (path[i].x !== path[i - 1].x && path[i].y !== path[i - 1].y) ? SQRT2 : 1;
    }
    return c;
  }

  /** Octile-distance A* baseline over single-cell neighbours. */
  function searchAStar(grid, start, goal) {
    const trivial = trivialCase(grid, start, goal, 'astar');
    if (trivial) return trivial;
    const w = grid.w;
    const n = w * grid.h;
    const g = new Float64Array(n).fill(Infinity);
    const parent = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap = new Heap();
    const sid = start.y * w + start.x;
    const gid = goal.y * w + goal.x;
    const res = emptyResult('astar', 'no path');
    g[sid] = 0;
    heap.push(octile(goal.x - start.x, goal.y - start.y), 0, sid);
    res.generated = 1;

    while (heap.size > 0) {
      const top = heap.pop();
      const id = top.id;
      if (closed[id] || top.g > g[id] + EPS) continue;
      closed[id] = 1;
      const x = id % w;
      const y = (id - x) / w;
      res.expanded++;
      res.expandedOrder.push({ x: x, y: y });
      if (id === gid) {
        res.found = true;
        res.reason = 'ok';
        res.cost = g[id];
        res.path = chain(parent, id).map((v) => ({ x: v % w, y: Math.floor(v / w) }));
        res.jumpPath = res.path.slice();
        return res;
      }
      for (let k = 0; k < 8; k++) {
        const dx = DIRS8[k][0];
        const dy = DIRS8[k][1];
        if (!grid.canMove(x, y, dx, dy)) continue;
        const nx = x + dx;
        const ny = y + dy;
        const nid = ny * w + nx;
        if (closed[nid]) continue;
        const ng = g[id] + (dx !== 0 && dy !== 0 ? SQRT2 : 1);
        if (ng + EPS < g[nid]) {
          g[nid] = ng;
          parent[nid] = id;
          heap.push(ng + octile(goal.x - nx, goal.y - ny), ng, nid);
          res.generated++;
        }
      }
    }
    return res;
  }

  /**
   * Jump Point Search for the no-corner-cutting rule above.
   *
   * Pruning with parent direction d:
   *   - diagonal d=(dx,dy): successors are (dx,0), (0,dy), (dx,dy).
   *   - straight d: the straight successor, plus forced neighbours.
   * Forced neighbour (horizontal move into x with direction dx): the cell
   * (x, y+s) is free while (x-dx, y+s) is blocked. The parent could not have
   * reached (x, y+s) with a diagonal step, so x must be expanded. Vertical
   * moves are the mirror image.
   * A diagonal scan stops at a cell when either of its straight scans finds a
   * jump point, or when it reaches the goal.
   */
  function searchJPS(grid, start, goal) {
    const trivial = trivialCase(grid, start, goal, 'jps');
    if (trivial) return trivial;
    const w = grid.w;
    const n = w * grid.h;
    const gx = goal.x;
    const gy = goal.y;
    const gid = gy * w + gx;
    const res = emptyResult('jps', 'no path');
    const kind = new Map();
    let lastKind = '';

    function hasForced(x, y, dx, dy) {
      if (dy === 0) {
        for (let s = -1; s <= 1; s += 2) {
          if (grid.isBlocked(x - dx, y + s) && grid.isFree(x, y + s)) return true;
        }
      } else {
        for (let s = -1; s <= 1; s += 2) {
          if (grid.isBlocked(x + s, y - dy) && grid.isFree(x + s, y)) return true;
        }
      }
      return false;
    }

    function jumpStraight(x, y, dx, dy) {
      for (;;) {
        x += dx;
        y += dy;
        if (grid.isBlocked(x, y)) return -1;
        res.scanned++;
        if (x === gx && y === gy) { lastKind = 'goal'; return y * w + x; }
        if (hasForced(x, y, dx, dy)) { lastKind = 'forced'; return y * w + x; }
      }
    }

    function jump(x, y, dx, dy) {
      if (dx === 0 || dy === 0) return jumpStraight(x, y, dx, dy);
      for (;;) {
        if (!grid.canMove(x, y, dx, dy)) return -1;
        x += dx;
        y += dy;
        res.scanned++;
        if (x === gx && y === gy) { lastKind = 'goal'; return y * w + x; }
        if (jumpStraight(x, y, dx, 0) !== -1 || jumpStraight(x, y, 0, dy) !== -1) {
          lastKind = 'diagonal';
          return y * w + x;
        }
      }
    }

    /** Pruned successor directions for a node reached with direction (pdx, pdy). */
    function successorDirs(x, y, pdx, pdy) {
      if (pdx === 0 && pdy === 0) return DIRS8;
      if (pdx !== 0 && pdy !== 0) return [[pdx, 0], [0, pdy], [pdx, pdy]];
      const out = [[pdx, pdy]];
      for (let s = -1; s <= 1; s += 2) {
        if (pdy === 0) {
          if (grid.isBlocked(x - pdx, y + s) && grid.isFree(x, y + s)) {
            out.push([0, s]);
            if (grid.canMove(x, y, pdx, s)) out.push([pdx, s]);
          }
        } else if (grid.isBlocked(x + s, y - pdy) && grid.isFree(x + s, y)) {
          out.push([s, 0]);
          if (grid.canMove(x, y, s, pdy)) out.push([s, pdy]);
        }
      }
      return out;
    }

    const g = new Float64Array(n).fill(Infinity);
    const parent = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap = new Heap();
    const sid = start.y * w + start.x;
    g[sid] = 0;
    heap.push(octile(gx - start.x, gy - start.y), 0, sid);
    res.generated = 1;

    while (heap.size > 0) {
      const top = heap.pop();
      const id = top.id;
      if (closed[id] || top.g > g[id] + EPS) continue;
      closed[id] = 1;
      const x = id % w;
      const y = (id - x) / w;
      res.expanded++;
      res.expandedOrder.push({ x: x, y: y, kind: id === sid ? 'start' : (kind.get(id) || 'jump') });
      if (id === gid) {
        res.found = true;
        res.reason = 'ok';
        res.cost = g[id];
        const ids = chain(parent, id);
        res.jumpPath = ids.map((v) => ({ x: v % w, y: Math.floor(v / w), kind: v === sid ? 'start' : kind.get(v) }));
        res.path = expandSegments(res.jumpPath);
        res.jumpPoints = res.expandedOrder.slice();
        return res;
      }
      const p = parent[id];
      let pdx = 0;
      let pdy = 0;
      if (p !== -1) {
        pdx = Math.sign(x - (p % w));
        pdy = Math.sign(y - Math.floor(p / w));
      }
      const dirs = successorDirs(x, y, pdx, pdy);
      for (let k = 0; k < dirs.length; k++) {
        const dx = dirs[k][0];
        const dy = dirs[k][1];
        if (!grid.canMove(x, y, dx, dy)) continue;
        const j = jump(x, y, dx, dy);
        if (j === -1 || closed[j]) continue;
        const jx = j % w;
        const jy = (j - jx) / w;
        const ng = g[id] + octile(jx - x, jy - y);
        if (ng + EPS < g[j]) {
          g[j] = ng;
          parent[j] = id;
          kind.set(j, lastKind);
          heap.push(ng + octile(gx - jx, gy - jy), ng, j);
          res.generated++;
        }
      }
    }
    res.jumpPoints = res.expandedOrder.slice();
    return res;
  }

  /** Fill in the straight or diagonal runs between consecutive jump points. */
  function expandSegments(points) {
    const out = [{ x: points[0].x, y: points[0].y }];
    for (let i = 1; i < points.length; i++) {
      let x = points[i - 1].x;
      let y = points[i - 1].y;
      const dx = Math.sign(points[i].x - x);
      const dy = Math.sign(points[i].y - y);
      while (x !== points[i].x || y !== points[i].y) {
        x += dx;
        y += dy;
        out.push({ x: x, y: y });
      }
    }
    return out;
  }

  /**
   * Check a path: starts/ends correctly, every step is one legal 8-neighbour
   * move (no obstacle, no corner cutting). Returns { ok, reason }.
   */
  function validatePath(grid, path, start, goal) {
    if (!path || path.length === 0) return { ok: false, reason: 'empty path' };
    if (path[0].x !== start.x || path[0].y !== start.y) return { ok: false, reason: 'path does not begin at start' };
    const last = path[path.length - 1];
    if (last.x !== goal.x || last.y !== goal.y) return { ok: false, reason: 'path does not end at goal' };
    if (grid.isBlocked(start.x, start.y)) return { ok: false, reason: 'start is blocked' };
    for (let i = 1; i < path.length; i++) {
      const dx = path[i].x - path[i - 1].x;
      const dy = path[i].y - path[i - 1].y;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) {
        return { ok: false, reason: 'step ' + i + ' is not between adjacent cells' };
      }
      if (grid.isBlocked(path[i].x, path[i].y)) return { ok: false, reason: 'step ' + i + ' enters an obstacle' };
      if (!grid.canMove(path[i - 1].x, path[i - 1].y, dx, dy)) {
        return { ok: false, reason: 'step ' + i + ' cuts a corner' };
      }
    }
    return { ok: true, reason: 'ok' };
  }

  /** Run both algorithms and summarise. speedup = A* expanded / JPS expanded. */
  function compare(grid, start, goal) {
    const a = searchAStar(grid, start, goal);
    const j = searchJPS(grid, start, goal);
    const sameReach = a.found === j.found;
    const sameCost = sameReach && (!a.found || Math.abs(a.cost - j.cost) < 1e-7);
    return {
      astar: a,
      jps: j,
      sameReachability: sameReach,
      sameCost: sameCost,
      speedup: j.expanded > 0 ? a.expanded / j.expanded : 0
    };
  }

  // ------------------------------------------------------------ presets

  const COLS = 32;
  const ROWS = 20;

  const PRESETS = {
    open: { label: 'Open field', build: () => ({ grid: new Grid(COLS, ROWS), start: { x: 2, y: 3 }, goal: { x: 29, y: 16 } }) },
    rooms: {
      label: 'Walls with gaps',
      build: () => {
        const g = new Grid(COLS, ROWS);
        [8, 15, 22].forEach((cx, i) => {
          for (let y = 0; y < ROWS; y++) g.set(cx, y, true);
          const gap = [14, 4, 12][i];
          g.set(cx, gap, false);
          g.set(cx, gap + 1, false);
        });
        return { grid: g, start: { x: 2, y: 2 }, goal: { x: 29, y: 17 } };
      }
    },
    scatter: {
      label: 'Scattered obstacles',
      build: () => {
        const g = new Grid(COLS, ROWS);
        const start = { x: 2, y: 10 };
        const goal = { x: 29, y: 9 };
        g.randomize(mulberry32(2407), 0.2, [start, goal]);
        return { grid: g, start: start, goal: goal };
      }
    }
  };

  // ------------------------------------------------------------ renderer

  const PALETTE = {
    bg: '#0b1220',
    cell: '#111a2e',
    gridLine: '#1b2740',
    wall: '#475569',
    visited: 'rgba(56, 189, 248, 0.28)',
    jump: '#38bdf8',
    forced: '#f472b6',
    path: '#fbbf24',
    segment: 'rgba(148, 163, 184, 0.7)',
    start: '#34d399',
    goal: '#f97316',
    text: '#0b1220',
    cursor: '#f8fafc'
  };

  class GridRenderer {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.cols = options.cols;
      this.rows = options.rows;
      this.cell = Math.floor(canvas.width / this.cols);
      this.title = options.title;
      this.data = null;
    }

    setData(d) {
      this.data = d;
      this.draw();
    }

    cellAt(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const px = ((clientX - rect.left) / rect.width) * this.canvas.width;
      const py = ((clientY - rect.top) / rect.height) * this.canvas.height;
      const x = Math.floor(px / this.cell);
      const y = Math.floor(py / this.cell);
      if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return null;
      return { x: x, y: y };
    }

    _center(p) {
      return { x: (p.x + 0.5) * this.cell, y: (p.y + 0.5) * this.cell };
    }

    draw() {
      const ctx = this.ctx;
      const c = this.cell;
      const d = this.data;
      ctx.fillStyle = PALETTE.bg;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      if (!d) return;
      ctx.fillStyle = PALETTE.cell;
      ctx.fillRect(0, 0, this.cols * c, this.rows * c);
      ctx.strokeStyle = PALETTE.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= this.cols; x++) {
        ctx.moveTo(x * c + 0.5, 0);
        ctx.lineTo(x * c + 0.5, this.rows * c);
      }
      for (let y = 0; y <= this.rows; y++) {
        ctx.moveTo(0, y * c + 0.5);
        ctx.lineTo(this.cols * c, y * c + 0.5);
      }
      ctx.stroke();

      const grid = d.grid;
      ctx.fillStyle = PALETTE.wall;
      for (let y = 0; y < grid.h; y++) {
        for (let x = 0; x < grid.w; x++) {
          if (grid.cells[y * grid.w + x]) ctx.fillRect(x * c + 1, y * c + 1, c - 1, c - 1);
        }
      }

      const res = d.result;
      if (res) {
        const shown = Math.min(res.expandedOrder.length, Math.floor(res.expandedOrder.length * d.progress + 1e-9));
        if (res.algorithm === 'astar') {
          ctx.fillStyle = PALETTE.visited;
          for (let i = 0; i < shown; i++) {
            const p = res.expandedOrder[i];
            ctx.fillRect(p.x * c + 1, p.y * c + 1, c - 1, c - 1);
          }
        } else {
          // Jump segments between consecutive jump points on the solution.
          if (d.progress >= 1 && res.jumpPath.length > 1) {
            ctx.strokeStyle = PALETTE.segment;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            res.jumpPath.forEach((p, i) => {
              const q = this._center(p);
              if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
            });
            ctx.stroke();
            ctx.setLineDash([]);
          }
          for (let i = 0; i < shown; i++) this._marker(res.expandedOrder[i]);
        }
        if (d.progress >= 1 && res.found && res.path.length > 1) {
          ctx.strokeStyle = PALETTE.path;
          ctx.lineWidth = 3;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          res.path.forEach((p, i) => {
            const q = this._center(p);
            if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
          });
          ctx.stroke();
        }
      }

      this._endpoint(d.start, PALETTE.start, 'S');
      this._endpoint(d.goal, PALETTE.goal, 'G');

      if (d.cursor) {
        ctx.strokeStyle = PALETTE.cursor;
        ctx.lineWidth = 2;
        ctx.strokeRect(d.cursor.x * c + 1.5, d.cursor.y * c + 1.5, c - 2, c - 2);
        if (d.cursorActive) {
          ctx.setLineDash([3, 2]);
          ctx.strokeRect(d.cursor.x * c - 1.5, d.cursor.y * c - 1.5, c + 3, c + 3);
          ctx.setLineDash([]);
        }
      }
    }

    /** Jump point marker: forced = ring, diagonal/other = diamond. */
    _marker(p) {
      if (p.kind === 'start') return;
      const ctx = this.ctx;
      const q = this._center(p);
      const r = this.cell * 0.28;
      if (p.kind === 'forced') {
        ctx.strokeStyle = PALETTE.forced;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(q.x, q.y, r + 1, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = PALETTE.jump;
        ctx.beginPath();
        ctx.moveTo(q.x, q.y - r - 1);
        ctx.lineTo(q.x + r + 1, q.y);
        ctx.lineTo(q.x, q.y + r + 1);
        ctx.lineTo(q.x - r - 1, q.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    _endpoint(p, color, letter) {
      const ctx = this.ctx;
      const c = this.cell;
      ctx.fillStyle = color;
      ctx.fillRect(p.x * c + 1, p.y * c + 1, c - 1, c - 1);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '700 ' + Math.round(c * 0.62) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, (p.x + 0.5) * c, (p.y + 0.5) * c + 1);
    }
  }

  // ------------------------------------------------------------ lab (DOM)

  const CANVAS_W = 640;
  const CANVAS_H = 400;

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function fmt(x) {
    return Number.isFinite(x) ? x.toFixed(3) : 'none';
  }

  function mount(container, options) {
    const opts = options || {};
    const reduce = typeof opts.reducedMotion === 'boolean'
      ? opts.reducedMotion
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const rand = mulberry32(opts.seed || 2407);

    const base = PRESETS.rooms.build();
    const state = {
      grid: base.grid,
      start: base.start,
      goal: base.goal,
      tool: 'wall',
      cursor: { x: 0, y: 0 },
      focused: false,
      results: null,
      progress: 1,
      raf: 0,
      painting: null,
      opCount: 0
    };

    container.classList.add('jps-lab');
    container.textContent = '';

    const title = el('h2', { class: 'jps-title' }, 'Jump Point Search vs. A*');
    const intro = el('p', { class: 'jps-intro' },
      'Both searches run on the same grid. A* expands neighbouring cells one at a time; JPS scans along rows, columns and diagonals ' +
      'and only stops at jump points: the goal, or a cell with a forced neighbour (pink ring). Blue diamonds are other jump points.');
    const rule = el('p', { class: 'jps-rule' },
      'Movement rule used by both algorithms: 8 directions, straight cost 1, diagonal cost 1.414. ' +
      'A diagonal step needs both side cells and the target free, so corner cutting is not allowed.');

    const form = el('form', { class: 'jps-controls', 'aria-label': 'Pathfinder controls' });
    const toolBox = el('div', { class: 'jps-tools', role: 'group', 'aria-label': 'Paint tool' });
    const tools = [['wall', 'Wall'], ['erase', 'Erase'], ['start', 'Set start'], ['goal', 'Set goal']];
    const toolBtns = {};
    tools.forEach((t) => {
      const b = el('button', { type: 'button', class: 'jps-btn jps-tool', id: 'jps-tool-' + t[0], 'aria-pressed': t[0] === 'wall' ? 'true' : 'false' }, t[1]);
      toolBtns[t[0]] = b;
      toolBox.appendChild(b);
    });

    const presetWrap = el('label', { class: 'jps-field', for: 'jps-preset' });
    presetWrap.appendChild(el('span', null, 'Preset'));
    const presetSel = el('select', { id: 'jps-preset' });
    Object.keys(PRESETS).forEach((k) => presetSel.appendChild(el('option', { value: k }, PRESETS[k].label)));
    presetSel.value = 'rooms';
    presetWrap.appendChild(presetSel);

    const densWrap = el('label', { class: 'jps-field', for: 'jps-density' });
    densWrap.appendChild(el('span', null, 'Random density'));
    const dens = el('select', { id: 'jps-density' });
    ['10', '20', '30', '40'].forEach((v) => dens.appendChild(el('option', { value: v }, v + ' percent')));
    dens.value = '20';
    densWrap.appendChild(dens);

    const mkBtn = (txt, id, cls) => el('button', { type: 'button', class: 'jps-btn ' + (cls || ''), id: id }, txt);
    const bRun = mkBtn('Run both', 'jps-run', 'jps-primary');
    const bRandom = mkBtn('Random obstacles', 'jps-random');
    const bClear = mkBtn('Clear walls', 'jps-clear');
    const bLoad = mkBtn('Load preset', 'jps-load');
    [toolBox, presetWrap, bLoad, densWrap, bRandom, bClear, bRun].forEach((c) => form.appendChild(c));

    const help = el('p', { class: 'jps-help', id: 'jps-help' },
      'Mouse: click or drag on either grid with the chosen tool. Keyboard: focus a grid, move with the arrow keys, ' +
      'Space toggles a wall, S sets the start, G sets the goal, Enter runs both searches, C clears walls, R adds random obstacles.');

    const panels = el('div', { class: 'jps-panels' });
    function makePanel(name, label) {
      const box = el('figure', { class: 'jps-panel' });
      box.appendChild(el('figcaption', { class: 'jps-caption' }, label));
      const canvas = el('canvas', {
        class: 'jps-canvas', tabindex: '0', role: 'application', width: String(CANVAS_W), height: String(CANVAS_H),
        'aria-label': label + ' grid, ' + COLS + ' by ' + ROWS + ' cells', 'aria-describedby': 'jps-help', id: 'jps-canvas-' + name
      });
      box.appendChild(canvas);
      const stat = el('div', { class: 'jps-stat' });
      box.appendChild(stat);
      panels.appendChild(box);
      return { canvas: canvas, stat: stat, renderer: new GridRenderer(canvas, { cols: COLS, rows: ROWS, title: label }) };
    }
    const pa = makePanel('astar', 'A* (octile heuristic)');
    const pj = makePanel('jps', 'Jump Point Search');

    const summary = el('div', { class: 'jps-summary', 'aria-live': 'polite', id: 'jps-summary' }, 'Run both searches to compare them.');
    const logTitle = el('h3', { class: 'jps-log-title' }, 'Run log');
    const log = el('ol', { class: 'jps-log', 'aria-live': 'polite', 'aria-label': 'Run log', role: 'log' });

    [title, intro, rule, form, help, panels, summary, logTitle, log].forEach((c) => container.appendChild(c));

    function say(msg) {
      log.appendChild(el('li', null, '#' + (++state.opCount) + ' ' + msg));
      while (log.children.length > 50) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    }

    function statFill(box, r, extra) {
      box.textContent = '';
      if (!r) {
        box.appendChild(el('div', null, 'not run yet'));
        return;
      }
      box.appendChild(el('div', null, r.found ? 'path found, cost ' + fmt(r.cost) : 'no path (' + r.reason + ')'));
      box.appendChild(el('div', null, 'nodes expanded: ' + r.expanded));
      box.appendChild(el('div', null, 'nodes generated: ' + r.generated));
      if (extra) box.appendChild(el('div', null, extra));
    }

    function draw() {
      const r = state.results;
      const common = { grid: state.grid, start: state.start, goal: state.goal, progress: state.progress, cursor: state.focused ? state.cursor : null, cursorActive: true };
      pa.renderer.setData(Object.assign({}, common, { result: r ? r.astar : null }));
      pj.renderer.setData(Object.assign({}, common, { result: r ? r.jps : null }));
    }

    function describe() {
      const r = state.results;
      statFill(pa.stat, r && r.astar);
      statFill(pj.stat, r && r.jps, r ? 'cells scanned: ' + r.jps.scanned + ', jump points on path: ' + Math.max(0, r.jps.jumpPath.length - 2) : null);
      if (!r) {
        summary.textContent = 'Run both searches to compare them.';
        return;
      }
      if (!r.astar.found && !r.jps.found) {
        summary.textContent = 'Neither search found a path (' + r.astar.reason + '). A* expanded ' + r.astar.expanded + ' nodes, JPS ' + r.jps.expanded + '.';
      } else {
        summary.textContent = 'Both costs ' + (r.sameCost ? 'match at ' + fmt(r.astar.cost) : 'DIFFER (A* ' + fmt(r.astar.cost) + ', JPS ' + fmt(r.jps.cost) + ')') +
          '. A* expanded ' + r.astar.expanded + ', JPS expanded ' + r.jps.expanded + '. Speedup ratio (A* / JPS): ' + r.speedup.toFixed(2) + 'x.';
      }
    }

    function invalidate(why) {
      cancelAnimationFrame(state.raf);
      if (state.results) {
        state.results = null;
        state.progress = 1;
        describe();
        if (why) say(why);
      }
      draw();
    }

    function run() {
      cancelAnimationFrame(state.raf);
      const r = compare(state.grid, state.start, state.goal);
      state.results = r;
      describe();
      say('run: ' + (r.astar.found ? 'cost ' + fmt(r.astar.cost) : 'no path') + '; A* expanded ' + r.astar.expanded + ', JPS expanded ' + r.jps.expanded +
        (r.jps.expanded > 0 ? ', speedup ' + r.speedup.toFixed(2) + 'x' : '') + '; costs ' + (r.sameCost ? 'equal' : 'DIFFER') + '.');
      if (reduce) {
        state.progress = 1;
        draw();
        return;
      }
      state.progress = 0;
      const t0 = Date.now();
      const step = () => {
        state.progress = Math.min(1, (Date.now() - t0) / 900);
        draw();
        if (state.progress < 1) state.raf = requestAnimationFrame(step);
      };
      step();
    }

    function setTool(t) {
      state.tool = t;
      Object.keys(toolBtns).forEach((k) => toolBtns[k].setAttribute('aria-pressed', k === t ? 'true' : 'false'));
    }

    function samePt(a, b) {
      return a.x === b.x && a.y === b.y;
    }

    /** Apply the active tool at a cell. Returns true when the grid changed. */
    function applyAt(p, paintValue) {
      if (state.tool === 'start') {
        state.grid.set(p.x, p.y, false);
        state.start = { x: p.x, y: p.y };
        return true;
      }
      if (state.tool === 'goal') {
        state.grid.set(p.x, p.y, false);
        state.goal = { x: p.x, y: p.y };
        return true;
      }
      if (samePt(p, state.start) || samePt(p, state.goal)) return false;
      const want = paintValue === undefined ? (state.tool === 'wall') : paintValue;
      if ((state.grid.cells[p.y * state.grid.w + p.x] === 1) === want) return false;
      state.grid.set(p.x, p.y, want);
      return true;
    }

    function toggleWall(p) {
      if (samePt(p, state.start) || samePt(p, state.goal)) {
        say('cannot place a wall on the start or goal cell.');
        return;
      }
      state.grid.toggle(p.x, p.y);
      invalidate();
      say('cell ' + p.x + ',' + p.y + ' is now ' + (state.grid.isBlocked(p.x, p.y) ? 'a wall' : 'free') + '.');
    }

    function onPointerDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      const p = e.currentTarget === pa.canvas ? pa.renderer.cellAt(e.clientX, e.clientY) : pj.renderer.cellAt(e.clientX, e.clientY);
      if (!p) return;
      e.currentTarget.focus();
      state.cursor = p;
      if (state.tool === 'start' || state.tool === 'goal') {
        applyAt(p);
        invalidate('moved ' + state.tool + ' to ' + p.x + ',' + p.y + '.');
        return;
      }
      const current = state.grid.cells[p.y * state.grid.w + p.x] === 1;
      state.painting = state.tool === 'erase' ? false : !current;
      if (applyAt(p, state.painting)) invalidate();
      else draw();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
    }

    function onPointerMove(e) {
      if (state.painting === null) return;
      const p = e.currentTarget === pa.canvas ? pa.renderer.cellAt(e.clientX, e.clientY) : pj.renderer.cellAt(e.clientX, e.clientY);
      if (!p) return;
      state.cursor = p;
      if (applyAt(p, state.painting)) invalidate();
      else draw();
    }

    function onPointerUp() {
      if (state.painting !== null) {
        state.painting = null;
        say('painted. ' + state.grid.count() + ' walls on the grid.');
      }
    }

    [pa.canvas, pj.canvas].forEach((cv) => {
      cv.addEventListener('pointerdown', onPointerDown);
      cv.addEventListener('pointermove', onPointerMove);
      cv.addEventListener('pointerup', onPointerUp);
      cv.addEventListener('pointercancel', onPointerUp);
      cv.addEventListener('focus', () => { state.focused = true; draw(); });
      cv.addEventListener('blur', () => { state.focused = false; draw(); });
      cv.addEventListener('keydown', (e) => {
        const k = e.key;
        const c = state.cursor;
        if (k === 'ArrowRight') c.x = Math.min(COLS - 1, c.x + 1);
        else if (k === 'ArrowLeft') c.x = Math.max(0, c.x - 1);
        else if (k === 'ArrowDown') c.y = Math.min(ROWS - 1, c.y + 1);
        else if (k === 'ArrowUp') c.y = Math.max(0, c.y - 1);
        else if (k === ' ' || k === 'Spacebar') { toggleWall(c); e.preventDefault(); return; }
        else if (k === 's' || k === 'S') {
          state.grid.set(c.x, c.y, false);
          state.start = { x: c.x, y: c.y };
          invalidate('start moved to ' + c.x + ',' + c.y + '.');
        } else if (k === 'g' || k === 'G') {
          state.grid.set(c.x, c.y, false);
          state.goal = { x: c.x, y: c.y };
          invalidate('goal moved to ' + c.x + ',' + c.y + '.');
        } else if (k === 'Enter') run();
        else if (k === 'c' || k === 'C') clearWalls();
        else if (k === 'r' || k === 'R') randomWalls();
        else return;
        e.preventDefault();
        draw();
      });
    });

    function clearWalls() {
      state.grid.clear();
      invalidate();
      say('all walls cleared.');
    }

    function randomWalls() {
      const d = Number(dens.value) / 100;
      state.grid.randomize(rand, d, [state.start, state.goal]);
      invalidate();
      say('random obstacles at ' + dens.value + ' percent: ' + state.grid.count() + ' walls.');
    }

    function loadPreset() {
      const b = PRESETS[presetSel.value].build();
      state.grid = b.grid;
      state.start = b.start;
      state.goal = b.goal;
      invalidate();
      say('loaded preset: ' + PRESETS[presetSel.value].label + '.');
    }

    Object.keys(toolBtns).forEach((k) => toolBtns[k].addEventListener('click', () => {
      setTool(k);
      say('tool: ' + toolBtns[k].textContent + '.');
    }));
    bRun.addEventListener('click', run);
    bClear.addEventListener('click', clearWalls);
    bRandom.addEventListener('click', randomWalls);
    bLoad.addEventListener('click', loadPreset);
    form.addEventListener('submit', (e) => e.preventDefault());

    describe();
    draw();
    say('ready: ' + COLS + ' by ' + ROWS + ' grid. Paint walls, then press Run both.');

    return {
      state: state,
      run: run,
      clearWalls: clearWalls,
      randomWalls: randomWalls,
      loadPreset: loadPreset,
      setTool: setTool,
      destroy: function () {
        cancelAnimationFrame(state.raf);
      }
    };
  }

  const API = {
    COLS, ROWS, PRESETS, SQRT2, octile, mulberry32, Grid, searchAStar, searchJPS,
    pathCost, validatePath, compare, GridRenderer, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.JPSGridPathfinder = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
