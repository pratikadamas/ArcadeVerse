/**
 * Reynolds Steering Lab
 * 2D boids with a predator and a per-boid force debugger. Implements Craig
 * Reynolds' steering behaviors (separation, alignment, cohesion, seek, flee,
 * obstacle avoidance) on a toroidal world, with a spatial hash for neighbor
 * queries and live force vectors for a selected focal boid.
 * ArcadeVerse - Pure Vanilla JavaScript, no libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   vectors / wrap   - plain {x, y} helpers and toroidal shortest deltas
 *   SpatialHash      - uniform grid with wraparound, checked against brute force
 *   steering rules   - each rule returns a force already clamped to maxForce
 *   world / step     - deterministic fixed-step integration, predator, obstacles
 *   mount            - canvas, sliders, keyboard, readout, aria-live announcements
 *
 * Conventions
 *   Units are pixels, pixels per second and pixels per second squared.
 *   Steering force = limit(desiredVelocity - velocity, maxForce) (Reynolds).
 *   The debugger shows each rule AFTER its weight is applied, so the arrows are
 *   exactly what is summed. The total is the weighted sum clamped to maxForce.
 *   The world wraps: every distance and direction uses the shortest toroidal
 *   delta, so flocks interact across the edges.
 */

(function (global) {
  'use strict';

  const EPS = 1e-9;
  const MAX_QUERY_RADIUS = 150;

  const RULES = ['sep', 'ali', 'coh', 'seek', 'flee', 'avoid'];
  const RULE_LABELS = {
    sep: 'Separation',
    ali: 'Alignment',
    coh: 'Cohesion',
    seek: 'Seek target',
    flee: 'Flee predator',
    avoid: 'Obstacle avoidance'
  };

  // ------------------------------------------------------------- vectors

  const V = {
    add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y }),
    sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y }),
    scale: (a, k) => ({ x: a.x * k, y: a.y * k }),
    len: (a) => Math.hypot(a.x, a.y),
    zero: () => ({ x: 0, y: 0 }),
    limit(a, max) {
      const l = Math.hypot(a.x, a.y);
      if (!(l > max)) return { x: a.x, y: a.y };
      if (l < EPS) return { x: 0, y: 0 };
      return { x: (a.x / l) * max, y: (a.y / l) * max };
    },
    setLen(a, len) {
      const l = Math.hypot(a.x, a.y);
      if (l < EPS) return { x: 0, y: 0 };
      return { x: (a.x / l) * len, y: (a.y / l) * len };
    }
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Shortest signed difference to - from on a ring of the given size. */
  function wrapDelta(from, to, size) {
    let d = to - from;
    if (d > size / 2) d -= size;
    else if (d < -size / 2) d += size;
    return d;
  }

  function wrapCoord(v, size) {
    const m = v % size;
    return m < 0 ? m + size : (m >= size ? 0 : m);
  }

  /** Vector from a to b taking the shortest toroidal route. */
  function torusDelta(a, b, w, h) {
    return { x: wrapDelta(a.x, b.x, w), y: wrapDelta(a.y, b.y, h) };
  }

  // -------------------------------------------------------- spatial hash

  /**
   * Uniform grid over a torus. The cell size is at least the largest query
   * radius, so a query only ever needs the 3x3 block around the query cell.
   */
  class SpatialHash {
    constructor(width, height, minCell) {
      this.width = width;
      this.height = height;
      this.cols = Math.max(1, Math.floor(width / Math.max(minCell, 1)));
      this.rows = Math.max(1, Math.floor(height / Math.max(minCell, 1)));
      this.cw = width / this.cols;
      this.ch = height / this.rows;
      this.cells = new Array(this.cols * this.rows);
      this.clear();
    }

    clear() {
      for (let i = 0; i < this.cells.length; i++) this.cells[i] = [];
    }

    cellOf(x, y) {
      const cx = Math.min(this.cols - 1, Math.max(0, Math.floor(x / this.cw)));
      const cy = Math.min(this.rows - 1, Math.max(0, Math.floor(y / this.ch)));
      return { cx, cy };
    }

    insert(index, x, y) {
      const c = this.cellOf(x, y);
      this.cells[c.cy * this.cols + c.cx].push(index);
    }

    build(items) {
      this.clear();
      for (let i = 0; i < items.length; i++) this.insert(i, items[i].x, items[i].y);
    }

    /** Candidate indices from the 3x3 cell block (a superset of the radius). */
    candidates(x, y) {
      const c = this.cellOf(x, y);
      const seen = new Set();
      const out = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = (c.cx + dx + this.cols) % this.cols;
          const cy = (c.cy + dy + this.rows) % this.rows;
          const key = cy * this.cols + cx;
          if (seen.has(key)) continue;
          seen.add(key);
          const cell = this.cells[key];
          for (let k = 0; k < cell.length; k++) out.push(cell[k]);
        }
      }
      return out;
    }

    /** Indices within radius of (x, y), sorted ascending, optionally skipping one. */
    query(items, x, y, radius, skip) {
      const r = Math.min(radius, MAX_QUERY_RADIUS, Math.min(this.cw, this.ch));
      const r2 = r * r;
      const cand = this.candidates(x, y);
      const out = [];
      for (let k = 0; k < cand.length; k++) {
        const j = cand[k];
        if (j === skip) continue;
        const dx = wrapDelta(x, items[j].x, this.width);
        const dy = wrapDelta(y, items[j].y, this.height);
        if (dx * dx + dy * dy <= r2) out.push(j);
      }
      out.sort((a, b) => a - b);
      return out;
    }
  }

  /** Reference implementation used by the tests and the self-check button. */
  function bruteForceNeighbors(items, i, radius, width, height) {
    const r = Math.min(radius, MAX_QUERY_RADIUS);
    const out = [];
    for (let j = 0; j < items.length; j++) {
      if (j === i) continue;
      const dx = wrapDelta(items[i].x, items[j].x, width);
      const dy = wrapDelta(items[i].y, items[j].y, height);
      if (dx * dx + dy * dy <= r * r) out.push(j);
    }
    return out;
  }

  // --------------------------------------------------------------- world

  const DEFAULTS = {
    width: 640,
    height: 420,
    count: 60,
    maxSpeed: 90,
    maxForce: 160,
    neighborRadius: 60,
    separationRadius: 24,
    fleeRadius: 110,
    predatorSpeedFactor: 1.15,
    predatorForceFactor: 1.4,
    catchRadius: 7,
    weights: { sep: 1.6, ali: 1.0, coh: 0.9, seek: 0, flee: 2.5, avoid: 2.0 },
    predator: true,
    obstacles: true
  };

  function cloneWeights(w) {
    const out = {};
    for (const k of RULES) out[k] = w[k];
    return out;
  }

  function defaultObstacles(width, height) {
    return [
      { x: width * 0.28, y: height * 0.35, r: 26 },
      { x: width * 0.72, y: height * 0.68, r: 32 },
      { x: width * 0.55, y: height * 0.2, r: 18 }
    ];
  }

  function createWorld(options) {
    const cfg = Object.assign({}, DEFAULTS, options || {});
    cfg.weights = cloneWeights(Object.assign({}, DEFAULTS.weights, (options && options.weights) || {}));
    const rand = mulberry32(cfg.seed === undefined ? 1 : cfg.seed);
    const world = {
      width: cfg.width,
      height: cfg.height,
      maxSpeed: cfg.maxSpeed,
      maxForce: cfg.maxForce,
      neighborRadius: cfg.neighborRadius,
      separationRadius: cfg.separationRadius,
      fleeRadius: cfg.fleeRadius,
      predatorSpeedFactor: cfg.predatorSpeedFactor,
      predatorForceFactor: cfg.predatorForceFactor,
      catchRadius: cfg.catchRadius,
      weights: cfg.weights,
      predatorEnabled: !!cfg.predator,
      obstacles: cfg.obstacles ? defaultObstacles(cfg.width, cfg.height) : [],
      target: { x: cfg.width / 2, y: cfg.height / 2 },
      boids: [],
      predator: null,
      time: 0,
      catches: 0,
      rand,
      hash: null,
      forces: []
    };
    for (let i = 0; i < cfg.count; i++) {
      const a = rand() * Math.PI * 2;
      const s = world.maxSpeed * (0.4 + 0.6 * rand());
      world.boids.push({
        x: rand() * world.width,
        y: rand() * world.height,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        cooldown: 0
      });
    }
    world.predator = {
      x: rand() * world.width,
      y: rand() * world.height,
      vx: 0,
      vy: 0,
      rest: 0
    };
    rebuildHash(world);
    return world;
  }

  function rebuildHash(world) {
    const cell = Math.max(world.neighborRadius, world.separationRadius, 8);
    const rad = Math.min(cell, MAX_QUERY_RADIUS);
    const h = world.hash;
    if (!h || h.width !== world.width || h.height !== world.height || Math.abs(h.requested - rad) > 1e-9) {
      world.hash = new SpatialHash(world.width, world.height, rad);
      world.hash.requested = rad;
    }
    world.hash.build(world.boids);
  }

  // ---------------------------------------------------- steering behaviors

  /** Reynolds steer: head for desired velocity, limited to maxForce. */
  function steerToward(desired, vel, maxForce) {
    return V.limit({ x: desired.x - vel.x, y: desired.y - vel.y }, maxForce);
  }

  function separationForce(world, i, neighbors) {
    const b = world.boids[i];
    const r = Math.min(world.separationRadius, world.neighborRadius);
    let sx = 0, sy = 0, n = 0;
    for (let k = 0; k < neighbors.length; k++) {
      const o = world.boids[neighbors[k]];
      const dx = wrapDelta(o.x, b.x, world.width);
      const dy = wrapDelta(o.y, b.y, world.height);
      const d = Math.hypot(dx, dy);
      if (d >= r) continue;
      const dd = Math.max(d, 1e-3);
      // Unit direction away from o, weighted by 1 / distance (closer pushes harder).
      sx += (dx / dd) / dd;
      sy += (dy / dd) / dd;
      n++;
    }
    if (n === 0) return V.zero();
    const desired = V.setLen({ x: sx, y: sy }, world.maxSpeed);
    return steerToward(desired, { x: b.vx, y: b.vy }, world.maxForce);
  }

  function alignmentForce(world, i, neighbors) {
    const b = world.boids[i];
    if (neighbors.length === 0) return V.zero();
    let ax = 0, ay = 0;
    for (let k = 0; k < neighbors.length; k++) {
      const o = world.boids[neighbors[k]];
      ax += o.vx;
      ay += o.vy;
    }
    const desired = V.setLen({ x: ax, y: ay }, world.maxSpeed);
    return steerToward(desired, { x: b.vx, y: b.vy }, world.maxForce);
  }

  function cohesionForce(world, i, neighbors) {
    const b = world.boids[i];
    if (neighbors.length === 0) return V.zero();
    let cx = 0, cy = 0;
    for (let k = 0; k < neighbors.length; k++) {
      const o = world.boids[neighbors[k]];
      cx += wrapDelta(b.x, o.x, world.width);
      cy += wrapDelta(b.y, o.y, world.height);
    }
    const toCentre = { x: cx / neighbors.length, y: cy / neighbors.length };
    const desired = V.setLen(toCentre, world.maxSpeed);
    return steerToward(desired, { x: b.vx, y: b.vy }, world.maxForce);
  }

  function seekForce(world, i) {
    const b = world.boids[i];
    if (!world.target) return V.zero();
    const to = torusDelta(b, world.target, world.width, world.height);
    const d = V.len(to);
    if (d < EPS) return V.zero();
    // Arrive: slow down inside 60 px so the boid does not orbit the target.
    const speed = d < 60 ? world.maxSpeed * (d / 60) : world.maxSpeed;
    return steerToward(V.setLen(to, speed), { x: b.vx, y: b.vy }, world.maxForce);
  }

  function fleeForce(world, i) {
    const b = world.boids[i];
    if (!world.predatorEnabled || !world.predator) return V.zero();
    const away = torusDelta(world.predator, b, world.width, world.height);
    const d = V.len(away);
    if (d >= world.fleeRadius) return V.zero();
    const dir = d < EPS ? { x: 1, y: 0 } : away;
    return steerToward(V.setLen(dir, world.maxSpeed), { x: b.vx, y: b.vy }, world.maxForce);
  }

  function avoidanceForce(world, i) {
    const b = world.boids[i];
    const speed = Math.hypot(b.vx, b.vy);
    if (speed < EPS || world.obstacles.length === 0) return V.zero();
    const look = 28 + speed * 0.6;
    const ahead = { x: (b.vx / speed) * look, y: (b.vy / speed) * look };
    let best = null;
    let bestD = Infinity;
    for (let k = 0; k < world.obstacles.length; k++) {
      const o = world.obstacles[k];
      const rel = torusDelta(b, o, world.width, world.height);
      const margin = o.r + 8;
      // Distance from the obstacle centre to the ahead segment (boid -> ahead).
      const ll = ahead.x * ahead.x + ahead.y * ahead.y;
      const t = Math.max(0, Math.min(1, (rel.x * ahead.x + rel.y * ahead.y) / ll));
      const px = ahead.x * t - rel.x;
      const py = ahead.y * t - rel.y;
      const dist = Math.hypot(px, py);
      if (dist < margin) {
        const along = Math.hypot(rel.x, rel.y);
        if (along < bestD) {
          bestD = along;
          // Push the nose away from the obstacle centre; sideways if dead centre.
          best = dist < EPS ? { x: -ahead.y, y: ahead.x } : { x: px, y: py };
        }
      }
    }
    if (!best) return V.zero();
    return steerToward(V.setLen(best, world.maxSpeed), { x: b.vx, y: b.vy }, world.maxForce);
  }

  /**
   * All rule forces for boid i. Each entry in `rules` is the weighted force;
   * `raw` is before weighting; `total` is the weighted sum clamped to maxForce.
   */
  function computeForces(world, i, neighbors) {
    const nb = neighbors || world.hash.query(world.boids, world.boids[i].x, world.boids[i].y, world.neighborRadius, i);
    const raw = {
      sep: separationForce(world, i, nb),
      ali: alignmentForce(world, i, nb),
      coh: cohesionForce(world, i, nb),
      seek: seekForce(world, i),
      flee: fleeForce(world, i),
      avoid: avoidanceForce(world, i)
    };
    const rules = {};
    let sx = 0, sy = 0;
    for (const k of RULES) {
      const w = world.weights[k];
      rules[k] = { x: raw[k].x * w, y: raw[k].y * w };
      sx += rules[k].x;
      sy += rules[k].y;
    }
    const sum = { x: sx, y: sy };
    return { raw, rules, sum, total: V.limit(sum, world.maxForce), neighborCount: nb.length, neighbors: nb };
  }

  function stepPredator(world, dt) {
    const p = world.predator;
    if (!p || !world.predatorEnabled || world.boids.length === 0) return;
    if (p.rest > 0) p.rest = Math.max(0, p.rest - dt);
    const maxSpeed = world.maxSpeed * world.predatorSpeedFactor;
    const maxForce = world.maxForce * world.predatorForceFactor;
    let target = null;
    let best = Infinity;
    for (let i = 0; i < world.boids.length; i++) {
      const b = world.boids[i];
      const to = torusDelta(p, b, world.width, world.height);
      const d = Math.hypot(to.x, to.y);
      if (d < best) { best = d; target = to; }
    }
    let ax = 0, ay = 0;
    if (target && p.rest <= 0) {
      const desired = V.setLen(target, maxSpeed);
      const f = V.limit({ x: desired.x - p.vx, y: desired.y - p.vy }, maxForce);
      ax = f.x;
      ay = f.y;
    }
    if (best < world.catchRadius && p.rest <= 0) {
      world.catches++;
      p.rest = 1.2;
    }
    const v = V.limit({ x: p.vx + ax * dt, y: p.vy + ay * dt }, maxSpeed);
    p.vx = v.x;
    p.vy = v.y;
    p.x = wrapCoord(p.x + p.vx * dt, world.width);
    p.y = wrapCoord(p.y + p.vy * dt, world.height);
  }

  /** Advance the world one fixed step. Deterministic given the seed and inputs. */
  function step(world, dt) {
    rebuildHash(world);
    const n = world.boids.length;
    const forces = new Array(n);
    for (let i = 0; i < n; i++) {
      forces[i] = computeForces(world, i);
    }
    for (let i = 0; i < n; i++) {
      const b = world.boids[i];
      const f = forces[i].total;
      let v = V.limit({ x: b.vx + f.x * dt, y: b.vy + f.y * dt }, world.maxSpeed);
      // Keep a small minimum speed so a flock never freezes in place.
      const s = V.len(v);
      const minSpeed = world.maxSpeed * 0.2;
      if (s < minSpeed) {
        v = s < EPS ? { x: minSpeed, y: 0 } : V.setLen(v, minSpeed);
      }
      b.vx = v.x;
      b.vy = v.y;
      b.x = wrapCoord(b.x + b.vx * dt, world.width);
      b.y = wrapCoord(b.y + b.vy * dt, world.height);
    }
    world.forces = forces;
    stepPredator(world, dt);
    world.time += dt;
    return forces;
  }

  // --------------------------------------------------------------- mount

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    }
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const COLORS = {
    sep: '#f87171',
    ali: '#4ade80',
    coh: '#60a5fa',
    seek: '#fbbf24',
    flee: '#f472b6',
    avoid: '#c084fc',
    total: '#f8fafc'
  };

  function mount(container, options) {
    const opts = options || {};
    const reduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const FIXED_DT = 1 / 60;
    const ARROW_SCALE = 0.55; // px of arrow per unit of force

    const state = {
      world: createWorld({ seed: opts.seed === undefined ? 7 : opts.seed }),
      seed: opts.seed === undefined ? 7 : opts.seed,
      selected: 0,
      paused: reduced,
      showVectors: true,
      showRadius: true,
      reducedMotion: reduced,
      lastForces: null
    };

    container.innerHTML = '';
    const root = el('section', { class: 'rsl-lab', 'aria-label': 'Reynolds steering lab' });
    root.appendChild(el('h2', { class: 'rsl-title' }, 'Reynolds Steering Lab'));
    root.appendChild(el('p', { class: 'rsl-intro' },
      'A flock of boids steered by separation, alignment, cohesion, seek, flee and obstacle avoidance. ' +
      'Select a boid to see the force vector each rule contributes to it.'));

    const stage = el('div', { class: 'rsl-stage' });
    const canvas = el('canvas', {
      class: 'rsl-canvas', id: 'rsl-world', width: String(state.world.width), height: String(state.world.height),
      tabindex: '0', role: 'application', 'aria-describedby': 'rsl-help',
      'aria-label': 'Boid world. Left and right arrows change the focal boid.'
    });
    stage.appendChild(canvas);
    root.appendChild(stage);
    root.appendChild(el('p', { class: 'rsl-help', id: 'rsl-help' },
      'Canvas keys: Left/Right pick the focal boid, Space pause or resume, N advance one step, ' +
      'W A S D move the seek target, R reseed, V toggle vectors. Click a boid to select it; Shift+click places the target.'));

    const legend = el('ul', { class: 'rsl-legend', 'aria-label': 'Force vector colors' });
    for (const k of RULES.concat(['total'])) {
      const li = el('li');
      const sw = el('span', { class: 'rsl-swatch', 'aria-hidden': 'true' });
      sw.style.background = COLORS[k];
      li.appendChild(sw);
      li.appendChild(document.createTextNode(k === 'total' ? 'Total (clamped)' : RULE_LABELS[k]));
      legend.appendChild(li);
    }
    root.appendChild(legend);

    // readout
    const readout = el('table', { class: 'rsl-readout', 'aria-label': 'Forces on the focal boid' });
    const thead = el('thead');
    const hr = el('tr');
    ['Rule', 'Weight', 'Force x', 'Force y', 'Mag.'].forEach((h) => hr.appendChild(el('th', { scope: 'col' }, h)));
    thead.appendChild(hr);
    readout.appendChild(thead);
    const tbody = el('tbody');
    const cells = {};
    for (const k of RULES.concat(['total'])) {
      const tr = el('tr');
      tr.appendChild(el('th', { scope: 'row' }, k === 'total' ? 'Total (clamped)' : RULE_LABELS[k]));
      cells[k] = {
        w: el('td'), x: el('td'), y: el('td'), m: el('td')
      };
      tr.appendChild(cells[k].w);
      tr.appendChild(cells[k].x);
      tr.appendChild(cells[k].y);
      tr.appendChild(cells[k].m);
      tbody.appendChild(tr);
    }
    readout.appendChild(tbody);
    root.appendChild(readout);

    const info = el('p', { class: 'rsl-info' });
    root.appendChild(info);
    const live = el('p', { class: 'rsl-visually-hidden', role: 'status', 'aria-live': 'polite' });
    root.appendChild(live);

    // controls
    const form = el('form', { class: 'rsl-controls', 'aria-label': 'Steering controls' });
    form.addEventListener('submit', (e) => e.preventDefault());
    const inputs = {};

    function slider(id, label, min, max, stepV, value, onInput) {
      const wrap = el('label', { class: 'rsl-field', for: id });
      const span = el('span', { class: 'rsl-field-label' });
      const name = el('span', null, label);
      const val = el('output', { for: id, class: 'rsl-value' });
      span.appendChild(name);
      span.appendChild(val);
      const input = el('input', { type: 'range', id, min: String(min), max: String(max), step: String(stepV), value: String(value) });
      const refresh = () => { val.textContent = String(Number(input.value)); };
      input.addEventListener('input', () => { refresh(); onInput(Number(input.value)); render(); });
      refresh();
      wrap.appendChild(span);
      wrap.appendChild(input);
      form.appendChild(wrap);
      inputs[id] = { input, refresh };
      return input;
    }

    for (const k of RULES) {
      slider('rsl-w-' + k, RULE_LABELS[k] + ' weight', 0, 4, 0.1, state.world.weights[k], (v) => { state.world.weights[k] = v; });
    }
    slider('rsl-radius', 'Neighbor radius', 20, 120, 2, state.world.neighborRadius, (v) => {
      state.world.neighborRadius = v;
      if (state.world.separationRadius > v) state.world.separationRadius = v;
      rebuildHash(state.world);
    });
    slider('rsl-sep-radius', 'Separation radius', 6, 60, 1, state.world.separationRadius, (v) => {
      state.world.separationRadius = Math.min(v, state.world.neighborRadius);
    });
    slider('rsl-speed', 'Max speed', 30, 200, 5, state.world.maxSpeed, (v) => { state.world.maxSpeed = v; });
    slider('rsl-force', 'Max force', 20, 400, 10, state.world.maxForce, (v) => { state.world.maxForce = v; });
    const focal = slider('rsl-focal', 'Focal boid index', 0, state.world.boids.length - 1, 1, 0, (v) => {
      select(v);
    });

    function check(id, label, value, onChange) {
      const wrap = el('label', { class: 'rsl-check', for: id });
      const input = el('input', { type: 'checkbox', id });
      input.checked = value;
      input.addEventListener('change', () => { onChange(input.checked); render(); });
      wrap.appendChild(input);
      wrap.appendChild(document.createTextNode(' ' + label));
      form.appendChild(wrap);
      inputs[id] = { input };
    }
    check('rsl-vectors', 'Show force vectors', true, (v) => { state.showVectors = v; });
    check('rsl-rings', 'Show radii', true, (v) => { state.showRadius = v; });
    check('rsl-predator', 'Predator', true, (v) => { state.world.predatorEnabled = v; });
    check('rsl-obstacles', 'Obstacles', true, (v) => {
      state.world.obstacles = v ? defaultObstacles(state.world.width, state.world.height) : [];
    });

    const btnRow = el('div', { class: 'rsl-buttons' });
    function button(id, label, onClick) {
      const b = el('button', { type: 'button', id, class: 'rsl-btn' }, label);
      b.addEventListener('click', onClick);
      btnRow.appendChild(b);
      return b;
    }
    const pauseBtn = button('rsl-pause', state.paused ? 'Resume' : 'Pause', () => togglePause());
    button('rsl-step', 'Step', () => { advance(1); });
    button('rsl-reset', 'Reseed', () => reseed());
    form.appendChild(btnRow);
    root.appendChild(form);
    container.appendChild(root);

    const ctx = canvas.getContext('2d');

    function select(i) {
      const n = state.world.boids.length;
      state.selected = ((i % n) + n) % n;
      focal.value = String(state.selected);
      inputs['rsl-focal'].refresh();
      live.textContent = 'Focal boid ' + state.selected + ' selected.';
      render();
    }

    function togglePause() {
      state.paused = !state.paused;
      pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
      live.textContent = state.paused ? 'Paused.' : 'Running.';
      if (!state.paused) { last = 0; schedule(); }
      render();
    }

    function reseed() {
      state.seed = (state.seed * 1103515245 + 12345) >>> 0;
      const old = state.world;
      state.world = createWorld({ seed: state.seed, count: old.boids.length });
      for (const k of RULES) state.world.weights[k] = old.weights[k];
      state.world.maxSpeed = old.maxSpeed;
      state.world.maxForce = old.maxForce;
      state.world.neighborRadius = old.neighborRadius;
      state.world.separationRadius = old.separationRadius;
      state.world.predatorEnabled = old.predatorEnabled;
      state.world.obstacles = old.obstacles;
      rebuildHash(state.world);
      live.textContent = 'World reseeded.';
      render();
    }

    function advance(n) {
      for (let i = 0; i < n; i++) step(state.world, FIXED_DT);
      render();
    }

    // drawing
    function arrow(x, y, vx, vy, color, width) {
      const len = Math.hypot(vx, vy) * ARROW_SCALE;
      if (len < 1.5) return;
      const ux = vx / Math.hypot(vx, vy);
      const uy = vy / Math.hypot(vx, vy);
      const ex = x + ux * len;
      const ey = y + uy * len;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      const hs = Math.min(7, 3 + len * 0.1);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - ux * hs - uy * hs * 0.55, ey - uy * hs + ux * hs * 0.55);
      ctx.lineTo(ex - ux * hs + uy * hs * 0.55, ey - uy * hs - ux * hs * 0.55);
      ctx.closePath();
      ctx.fill();
    }

    function ring(x, y, r, color, dash) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function drawBoid(b, color, size) {
      const a = Math.atan2(b.vy, b.vx);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(a) * size, b.y + Math.sin(a) * size);
      ctx.lineTo(b.x + Math.cos(a + 2.5) * size * 0.8, b.y + Math.sin(a + 2.5) * size * 0.8);
      ctx.lineTo(b.x + Math.cos(a - 2.5) * size * 0.8, b.y + Math.sin(a - 2.5) * size * 0.8);
      ctx.closePath();
      ctx.fill();
    }

    function fmt(n) {
      return (Math.abs(n) < 0.005 ? 0 : n).toFixed(1);
    }

    function render() {
      const w = state.world;
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(0, 0, w.width, w.height);

      for (const o of w.obstacles) {
        ctx.fillStyle = '#243049';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (w.weights.seek > 0 && w.target) {
        ctx.strokeStyle = COLORS.seek;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w.target.x - 8, w.target.y);
        ctx.lineTo(w.target.x + 8, w.target.y);
        ctx.moveTo(w.target.x, w.target.y - 8);
        ctx.lineTo(w.target.x, w.target.y + 8);
        ctx.stroke();
      }

      for (let i = 0; i < w.boids.length; i++) {
        if (i !== state.selected) drawBoid(w.boids[i], '#7dd3fc', 5);
      }

      const sel = w.boids[state.selected];
      const f = computeForces(w, state.selected);
      state.lastForces = f;

      if (state.showRadius) {
        ring(sel.x, sel.y, w.neighborRadius, 'rgba(148,163,184,0.7)', [4, 4]);
        ring(sel.x, sel.y, Math.min(w.separationRadius, w.neighborRadius), 'rgba(248,113,113,0.8)', [2, 3]);
        for (const j of f.neighbors) {
          const o = w.boids[j];
          ring(o.x, o.y, 8, 'rgba(250,204,21,0.8)');
        }
      }
      drawBoid(sel, '#facc15', 8);

      if (w.predatorEnabled && w.predator) {
        const p = w.predator;
        drawBoid({ x: p.x, y: p.y, vx: p.vx || 1, vy: p.vy }, '#ef4444', 11);
        if (state.showRadius) ring(p.x, p.y, w.fleeRadius, 'rgba(239,68,68,0.45)', [3, 5]);
      }

      if (state.showVectors) {
        for (const k of RULES) arrow(sel.x, sel.y, f.rules[k].x, f.rules[k].y, COLORS[k], 2);
        arrow(sel.x, sel.y, f.total.x, f.total.y, COLORS.total, 3);
      }

      for (const k of RULES) {
        cells[k].w.textContent = w.weights[k].toFixed(1);
        cells[k].x.textContent = fmt(f.rules[k].x);
        cells[k].y.textContent = fmt(f.rules[k].y);
        cells[k].m.textContent = fmt(V.len(f.rules[k]));
      }
      cells.total.w.textContent = '-';
      cells.total.x.textContent = fmt(f.total.x);
      cells.total.y.textContent = fmt(f.total.y);
      cells.total.m.textContent = fmt(V.len(f.total)) + ' / ' + fmt(w.maxForce);

      const speed = Math.hypot(sel.vx, sel.vy);
      info.textContent = 'Boid ' + state.selected + ' of ' + w.boids.length + ': speed ' + fmt(speed) +
        ', ' + f.neighborCount + ' neighbors in radius, catches ' + w.catches +
        (state.paused ? ', paused' : '') + (state.reducedMotion ? ', reduced motion (manual stepping)' : '') + '.';
      canvas.setAttribute('aria-label', 'Boid world. Focal boid ' + state.selected + ' with ' + f.neighborCount +
        ' neighbors. Left and right arrows change the focal boid.');
    }

    // animation
    let raf = 0;
    let last = 0;
    let acc = 0;
    function frame(ts) {
      raf = 0;
      if (state.paused || state.destroyed) return;
      if (!last) last = ts;
      acc += Math.min(0.1, (ts - last) / 1000);
      last = ts;
      let steps = 0;
      while (acc >= FIXED_DT && steps < 5) {
        step(state.world, FIXED_DT);
        acc -= FIXED_DT;
        steps++;
      }
      render();
      schedule();
    }
    function schedule() {
      if (raf || state.paused || state.destroyed) return;
      raf = global.requestAnimationFrame(frame);
    }

    // input
    function canvasPoint(e) {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * state.world.width,
        y: ((e.clientY - r.top) / r.height) * state.world.height
      };
    }

    canvas.addEventListener('pointerdown', (e) => {
      const p = canvasPoint(e);
      const w = state.world;
      if (e.shiftKey) {
        w.target = { x: p.x, y: p.y };
        live.textContent = 'Seek target placed.';
        render();
        return;
      }
      let best = -1;
      let bd = 22;
      for (let i = 0; i < w.boids.length; i++) {
        const d = Math.hypot(wrapDelta(p.x, w.boids[i].x, w.width), wrapDelta(p.y, w.boids[i].y, w.height));
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) select(best);
      canvas.focus();
    });

    canvas.addEventListener('keydown', (e) => {
      const key = e.key;
      const w = state.world;
      let handled = true;
      if (key === 'ArrowRight') select(state.selected + 1);
      else if (key === 'ArrowLeft') select(state.selected - 1);
      else if (key === ' ' || key === 'Spacebar') togglePause();
      else if (key === 'n' || key === 'N') advance(1);
      else if (key === 'r' || key === 'R') reseed();
      else if (key === 'v' || key === 'V') {
        state.showVectors = !state.showVectors;
        inputs['rsl-vectors'].input.checked = state.showVectors;
        render();
      } else if (key === 'w' || key === 'W') { w.target.y = wrapCoord(w.target.y - 20, w.height); render(); }
      else if (key === 's' || key === 'S') { w.target.y = wrapCoord(w.target.y + 20, w.height); render(); }
      else if (key === 'a' || key === 'A') { w.target.x = wrapCoord(w.target.x - 20, w.width); render(); }
      else if (key === 'd' || key === 'D') { w.target.x = wrapCoord(w.target.x + 20, w.width); render(); }
      else handled = false;
      if (handled) e.preventDefault();
    });

    const onVisibility = () => {
      if (global.document && global.document.hidden) {
        if (raf) { global.cancelAnimationFrame(raf); raf = 0; }
      } else {
        last = 0;
        schedule();
      }
    };
    if (global.document) global.document.addEventListener('visibilitychange', onVisibility);

    function destroy() {
      state.destroyed = true;
      if (raf) global.cancelAnimationFrame(raf);
      if (global.document) global.document.removeEventListener('visibilitychange', onVisibility);
      container.innerHTML = '';
    }

    render();
    schedule();

    return { state, render, advance, select, togglePause, reseed, destroy };
  }

  const API = {
    EPS, RULES, RULE_LABELS, DEFAULTS, V, mulberry32, wrapDelta, wrapCoord, torusDelta,
    SpatialHash, bruteForceNeighbors, createWorld, rebuildHash, steerToward,
    separationForce, alignmentForce, cohesionForce, seekForce, fleeForce, avoidanceForce,
    computeForces, stepPredator, step, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.ReynoldsSteeringLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
