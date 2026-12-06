/**
 * Tearable Cloth Lab
 * Verlet / position-based distance-constraint cloth with anisotropic link
 * stiffness and yield strain, per-link tensile strain heatmap, wind gusts,
 * drag and blade-cut cursor modes. ArcadeVerse - Pure Vanilla JavaScript.
 *
 * Layers (kept apart so the engine is testable under node):
 *   rng / geometry   - seeded PRNG, segment intersection, colour ramp
 *   createCloth      - node grid, warp / weft / shear links, pins
 *   stepCloth        - Verlet integration, wind field, Gauss-Seidel constraint
 *                      relaxation, yield-strain tearing, floor and bounds
 *   cutSegment       - blade: breaks every link crossed by a segment
 *   dragNode         - rate-limited pull on one node (pulled node is held)
 *   analysis         - strain, energy, connected pieces
 *   mount            - canvas, controls, keyboard, aria-live status
 *
 * Model
 *   Nodes have unit mass (inverse mass 0 when pinned; a pinned node is never
 *   moved by integration, constraints, wind, floor or drag). Links are three
 *   families: warp (horizontal), weft (vertical) and shear (diagonal). Each
 *   family has its own stiffness (fraction of the length error removed per
 *   relaxation pass) and its own yield strain. Strain of a link is
 *   (length - rest) / rest, measured after relaxation, so it is the residual
 *   load the solver could not remove. A link whose tensile strain exceeds
 *   yield * jitter * tearScale is removed permanently; the load it carried is
 *   immediately redistributed to its neighbours, which is what produces
 *   cascading tears. Compression never tears a link.
 *
 * Units: pixels and seconds. Fixed time step with sub-steps keeps the
 * integration stable regardless of the display refresh rate.
 */

(function (global) {
  'use strict';

  const FIXED_DT = 1 / 60;
  const SUBSTEPS = 3;
  const ITERATIONS = 6;
  const EPS = 1e-9;

  // ------------------------------------------------------------- utilities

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

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // Proper segment / segment intersection (touching endpoints count).
  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const d1x = bx - ax, d1y = by - ay;
    const d2x = dx - cx, d2y = dy - cy;
    const den = d1x * d2y - d1y * d2x;
    const ex = cx - ax, ey = cy - ay;
    if (Math.abs(den) < EPS) {
      // Parallel: only a collinear overlap counts.
      if (Math.abs(ex * d1y - ey * d1x) > 1e-7) return false;
      const len2 = d1x * d1x + d1y * d1y;
      if (len2 < EPS) {
        const l2 = d2x * d2x + d2y * d2y;
        if (l2 < EPS) return Math.abs(ex) < 1e-7 && Math.abs(ey) < 1e-7;
        const t0 = ((ax - cx) * d2x + (ay - cy) * d2y) / l2;
        return t0 >= 0 && t0 <= 1 && Math.abs((ax - cx) * d2y - (ay - cy) * d2x) < 1e-7 * Math.sqrt(l2);
      }
      const t0 = (ex * d1x + ey * d1y) / len2;
      const t1 = ((dx - ax) * d1x + (dy - ay) * d1y) / len2;
      return Math.max(Math.min(t0, t1), 0) <= Math.min(Math.max(t0, t1), 1);
    }
    const t = (ex * d2y - ey * d2x) / den;
    const u = (ex * d1y - ey * d1x) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  }

  const HEAT_STOPS = [
    [37, 99, 235],
    [34, 211, 238],
    [74, 222, 128],
    [250, 204, 21],
    [239, 68, 68]
  ];

  // ratio 0 (slack) .. 1 (at yield) -> "rgb(r,g,b)"
  function heatColor(ratio) {
    const r = clamp(Number.isFinite(ratio) ? ratio : 0, 0, 1) * (HEAT_STOPS.length - 1);
    const i = Math.min(Math.floor(r), HEAT_STOPS.length - 2);
    const f = r - i;
    const a = HEAT_STOPS[i], b = HEAT_STOPS[i + 1];
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * f) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * f) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * f) + ')';
  }

  // ------------------------------------------------------------- material

  // Anisotropic defaults. Warp (horizontal) runs along the weave and is the
  // stiffest and strongest, weft (vertical) is weaker, shear (diagonal) the
  // weakest, so the cloth prefers to rip along the grain.
  const DEFAULT_MATERIAL = {
    warp: { stiffness: 0.95, yieldStrain: 0.55 },
    weft: { stiffness: 0.80, yieldStrain: 0.42 },
    shear: { stiffness: 0.45, yieldStrain: 0.34 },
    jitter: 0.08
  };

  function cloneMaterial(m) {
    const src = m || DEFAULT_MATERIAL;
    const out = {};
    for (const k of ['warp', 'weft', 'shear']) {
      const s = src[k] || DEFAULT_MATERIAL[k];
      out[k] = { stiffness: s.stiffness, yieldStrain: s.yieldStrain };
    }
    out.jitter = src.jitter === undefined ? DEFAULT_MATERIAL.jitter : src.jitter;
    return out;
  }

  // ------------------------------------------------------------- cloth

  /**
   * options: cols, rows, spacing, originX, originY, pin ('top'|'corners'|
   * 'topCorners'|'none'|'grid'), seed, material, bounds {x0,y0,x1,y1},
   * gravity (px/s^2), damping (0..1 velocity kept per sub-step),
   * tearScale (multiplier on every yield strain), shear (bool).
   */
  function createCloth(options) {
    const o = options || {};
    const cols = Math.max(2, o.cols | 0 || 30);
    const rows = Math.max(2, o.rows | 0 || 20);
    const spacing = o.spacing > 0 ? o.spacing : 15;
    const originX = o.originX === undefined ? 0 : o.originX;
    const originY = o.originY === undefined ? 0 : o.originY;
    const rand = mulberry32(o.seed === undefined ? 2399 : o.seed);
    const material = cloneMaterial(o.material);
    const x = new Float64Array(cols * rows);
    const y = new Float64Array(cols * rows);
    const px = new Float64Array(cols * rows);
    const py = new Float64Array(cols * rows);
    const invMass = new Float64Array(cols * rows);
    const idx = (c, r) => r * cols + c;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = idx(c, r);
        x[i] = px[i] = originX + c * spacing;
        y[i] = py[i] = originY + r * spacing;
        invMass[i] = 1;
      }
    }

    const links = [];
    function addLink(a, b, type) {
      const dx = x[b] - x[a], dy = y[b] - y[a];
      const jit = 1 + (rand() * 2 - 1) * material.jitter;
      links.push({
        a, b, type,
        rest: Math.hypot(dx, dy),
        stiffness: material[type].stiffness,
        yieldStrain: material[type].yieldStrain * jit,
        broken: false,
        strain: 0
      });
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (c + 1 < cols) addLink(idx(c, r), idx(c + 1, r), 'warp');
        if (r + 1 < rows) addLink(idx(c, r), idx(c, r + 1), 'weft');
        if (o.shear !== false && c + 1 < cols && r + 1 < rows) {
          addLink(idx(c, r), idx(c + 1, r + 1), 'shear');
          addLink(idx(c + 1, r), idx(c, r + 1), 'shear');
        }
      }
    }

    const cloth = {
      cols, rows, spacing, x, y, px, py, invMass, links,
      count: cols * rows,
      gravity: o.gravity === undefined ? 900 : o.gravity,
      damping: o.damping === undefined ? 0.995 : o.damping,
      tearScale: o.tearScale === undefined ? 1 : o.tearScale,
      bounds: o.bounds || null,
      material,
      time: 0,
      tornTotal: 0,
      gust: { phase: rand() * 6.28318, phase2: rand() * 6.28318, boost: 0 },
      held: -1,
      heldInvMass: 1
    };
    setPins(cloth, o.pin === undefined ? 'top' : o.pin);
    return cloth;
  }

  function setPins(cloth, mode) {
    const { cols, rows, invMass } = cloth;
    invMass.fill(1);
    const pin = (c, r) => { invMass[r * cols + c] = 0; };
    if (mode === 'top') {
      for (let c = 0; c < cols; c += 2) pin(c, 0);
      pin(cols - 1, 0);
    } else if (mode === 'topCorners') {
      pin(0, 0); pin(cols - 1, 0);
    } else if (mode === 'corners') {
      pin(0, 0); pin(cols - 1, 0); pin(0, rows - 1); pin(cols - 1, rows - 1);
    } else if (mode === 'grid') {
      for (let r = 0; r < rows; r += 6) for (let c = 0; c < cols; c += 7) pin(c, r);
    } else if (mode === 'left') {
      for (let r = 0; r < rows; r += 2) pin(0, r);
      pin(0, rows - 1);
    }
  }

  // ------------------------------------------------------------- forces

  /**
   * Wind acceleration (px/s^2) at a point. A steady breeze plus a travelling
   * gust front: a smooth envelope moving across the cloth in x, modulated by
   * two incommensurate sines so it never repeats exactly. cloth.gust.boost
   * (0..1) is a one-shot gust added by the "Gust" control and decays.
   */
  function windAccel(cloth, wx, wy, t, strength) {
    if (!strength) return { ax: 0, ay: 0 };
    const g = cloth.gust;
    const front = Math.sin(t * 1.7 + wx * 0.012 + g.phase);
    const swirl = Math.sin(t * 2.9 - wy * 0.015 + g.phase2);
    const env = 0.35 + 0.65 * Math.max(0, front) + g.boost * 1.8;
    return {
      ax: strength * env * (0.8 + 0.2 * swirl),
      ay: strength * 0.18 * swirl * env
    };
  }

  function triggerGust(cloth) {
    cloth.gust.boost = 1;
  }

  // ------------------------------------------------------------- stepping

  function relax(cloth) {
    const { x, y, invMass, links } = cloth;
    for (let n = 0; n < links.length; n++) {
      const L = links[n];
      if (L.broken) continue;
      const a = L.a, b = L.b;
      const dx = x[b] - x[a], dy = y[b] - y[a];
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len < EPS) continue;
      const w = invMass[a] + invMass[b];
      if (w === 0) continue;
      const corr = (len - L.rest) / len * L.stiffness / w;
      const cx = dx * corr, cy = dy * corr;
      x[a] += cx * invMass[a]; y[a] += cy * invMass[a];
      x[b] -= cx * invMass[b]; y[b] -= cy * invMass[b];
    }
  }

  function measureStrain(cloth) {
    const { x, y, links } = cloth;
    let max = 0;
    for (let n = 0; n < links.length; n++) {
      const L = links[n];
      if (L.broken) { L.strain = 0; continue; }
      const len = Math.hypot(x[L.b] - x[L.a], y[L.b] - y[L.a]);
      L.strain = (len - L.rest) / L.rest;
      if (L.strain > max) max = L.strain;
    }
    return max;
  }

  /**
   * Remove every link whose tensile strain exceeds its yield threshold.
   * Pure of the integrator so it can be tested directly. Returns the number
   * of links torn.
   */
  function tearOverstretched(cloth) {
    let torn = 0;
    const scale = cloth.tearScale;
    for (let n = 0; n < cloth.links.length; n++) {
      const L = cloth.links[n];
      if (L.broken) continue;
      if (L.strain > L.yieldStrain * scale) {
        L.broken = true;
        torn++;
      }
    }
    cloth.tornTotal += torn;
    return torn;
  }

  function applyBounds(cloth) {
    const b = cloth.bounds;
    if (!b) return;
    const { x, y, px, py, invMass } = cloth;
    for (let i = 0; i < cloth.count; i++) {
      if (invMass[i] === 0) continue;
      if (x[i] < b.x0) { x[i] = b.x0; px[i] = x[i]; }
      else if (x[i] > b.x1) { x[i] = b.x1; px[i] = x[i]; }
      if (y[i] > b.y1) {
        y[i] = b.y1;
        py[i] = y[i];
        px[i] = x[i] - (x[i] - px[i]) * 0.5; // floor friction
      } else if (y[i] < b.y0) { y[i] = b.y0; py[i] = y[i]; }
    }
  }

  /**
   * Advance by one fixed frame (dt, split into SUBSTEPS Verlet sub-steps).
   * wind: strength in px/s^2 (0 disables). Returns links torn this frame.
   */
  function stepCloth(cloth, dt, wind) {
    const h = (dt || FIXED_DT) / SUBSTEPS;
    const h2 = h * h;
    const { x, y, px, py, invMass } = cloth;
    let torn = 0;
    for (let s = 0; s < SUBSTEPS; s++) {
      cloth.time += h;
      for (let i = 0; i < cloth.count; i++) {
        if (invMass[i] === 0) continue;
        const vx = (x[i] - px[i]) * cloth.damping;
        const vy = (y[i] - py[i]) * cloth.damping;
        const w = windAccel(cloth, x[i], y[i], cloth.time, wind);
        px[i] = x[i];
        py[i] = y[i];
        x[i] += vx + w.ax * h2;
        y[i] += vy + (cloth.gravity + w.ay) * h2;
      }
      for (let k = 0; k < ITERATIONS; k++) relax(cloth);
      applyBounds(cloth);
      measureStrain(cloth);
      torn += tearOverstretched(cloth);
    }
    cloth.gust.boost *= Math.pow(0.1, (dt || FIXED_DT));
    if (cloth.gust.boost < 1e-3) cloth.gust.boost = 0;
    return torn;
  }

  // ------------------------------------------------------------- interaction

  function nearestNode(cloth, qx, qy, maxDist) {
    let best = -1, bd = (maxDist === undefined ? Infinity : maxDist * maxDist);
    for (let i = 0; i < cloth.count; i++) {
      const dx = cloth.x[i] - qx, dy = cloth.y[i] - qy;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // A node that has lost every link is debris, grabbing it is pointless.
  function isConnected(cloth, node) {
    for (let n = 0; n < cloth.links.length; n++) {
      const L = cloth.links[n];
      if (!L.broken && (L.a === node || L.b === node)) return true;
    }
    return false;
  }

  function grabNode(cloth, node) {
    releaseNode(cloth);
    if (node < 0 || cloth.invMass[node] === 0) return false;
    cloth.held = node;
    cloth.heldInvMass = cloth.invMass[node];
    cloth.invMass[node] = 0; // held node is kinematic while dragged
    return true;
  }

  function releaseNode(cloth) {
    if (cloth.held >= 0) {
      cloth.invMass[cloth.held] = cloth.heldInvMass;
      cloth.px[cloth.held] = cloth.x[cloth.held];
      cloth.py[cloth.held] = cloth.y[cloth.held];
      cloth.held = -1;
    }
  }

  /**
   * Move the held node toward (tx, ty) by at most maxStep pixels. The rate
   * limit is what makes pulling physical: the cloth sees a finite pull speed,
   * not a teleport that would tear everything at once.
   */
  function dragNode(cloth, tx, ty, maxStep) {
    const i = cloth.held;
    if (i < 0) return 0;
    const dx = tx - cloth.x[i], dy = ty - cloth.y[i];
    const d = Math.hypot(dx, dy);
    const lim = maxStep === undefined ? 12 : maxStep;
    const f = d > lim ? lim / d : 1;
    cloth.x[i] += dx * f;
    cloth.y[i] += dy * f;
    cloth.px[i] = cloth.x[i];
    cloth.py[i] = cloth.y[i];
    return d * f;
  }

  /** Blade: tear every intact link whose segment crosses (ax,ay)-(bx,by). */
  function cutSegment(cloth, ax, ay, bx, by) {
    let cut = 0;
    const { x, y } = cloth;
    for (let n = 0; n < cloth.links.length; n++) {
      const L = cloth.links[n];
      if (L.broken) continue;
      if (segmentsIntersect(ax, ay, bx, by, x[L.a], y[L.a], x[L.b], y[L.b])) {
        L.broken = true;
        cut++;
      }
    }
    cloth.tornTotal += cut;
    return cut;
  }

  // ------------------------------------------------------------- analysis

  function maxStrain(cloth) {
    let m = -Infinity;
    for (const L of cloth.links) if (!L.broken && L.strain > m) m = L.strain;
    return m === -Infinity ? 0 : m;
  }

  /**
   * Energy in model units, unit node mass. Kinetic uses the Verlet velocity
   * (x - px) / h (h = sub-step). Elastic is 0.5 * k * dl^2 per intact link with the PBD
   * effective stiffness k = stiffness / h^2 (h = sub-step) and dl the length
   * error, so it is the work needed to hold the current stretch. Gravity
   * potential is g * (-y) per unit mass and is optional. Position-based
   * projection is dissipative but not exactly conservative, so the tests use
   * this as a bounded diagnostic rather than an exact invariant.
   */
  function energy(cloth, withGravity) {
    const dt = FIXED_DT;
    const h = dt / SUBSTEPS;
    const h2 = h * h;
    let kin = 0, pot = 0, ela = 0;
    for (let i = 0; i < cloth.count; i++) {
      const vx = (cloth.x[i] - cloth.px[i]) / h;
      const vy = (cloth.y[i] - cloth.py[i]) / h;
      kin += 0.5 * (vx * vx + vy * vy);
      if (withGravity) pot += cloth.gravity * -cloth.y[i];
    }
    for (const L of cloth.links) {
      if (L.broken) continue;
      const len = Math.hypot(cloth.x[L.b] - cloth.x[L.a], cloth.y[L.b] - cloth.y[L.a]);
      const s = (len - L.rest) / L.rest;
      const dl = L.rest * s;
      ela += 0.5 * (L.stiffness / h2) * dl * dl;
    }
    return { kinetic: kin, elastic: ela, potential: pot, total: kin + ela + pot };
  }

  /** Connected pieces via union-find over intact links. */
  function pieces(cloth) {
    const parent = new Int32Array(cloth.count);
    for (let i = 0; i < cloth.count; i++) parent[i] = i;
    const find = (i) => {
      while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
      return i;
    };
    for (const L of cloth.links) {
      if (L.broken) continue;
      const ra = find(L.a), rb = find(L.b);
      if (ra !== rb) parent[ra] = rb;
    }
    const size = new Map();
    const pinned = new Set();
    const heldPin = cloth.held;
    for (let i = 0; i < cloth.count; i++) {
      const r = find(i);
      size.set(r, (size.get(r) || 0) + 1);
      if (cloth.invMass[i] === 0 && i !== heldPin) pinned.add(r);
    }
    let multi = 0, detached = 0, loose = 0;
    for (const [r, n] of size) {
      if (n > 1) {
        multi++;
        if (!pinned.has(r)) detached++;
      } else {
        loose++;
      }
    }
    return { pieces: multi, detached, loose, total: size.size };
  }

  function finiteState(cloth) {
    for (let i = 0; i < cloth.count; i++) {
      if (!Number.isFinite(cloth.x[i]) || !Number.isFinite(cloth.y[i])) return false;
    }
    return true;
  }

  // ------------------------------------------------------------- UI

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const W = 640, H = 440;
  const PRESETS = {
    top: 'Hung from the top edge',
    topCorners: 'Hung from two corners',
    corners: 'Pinned at four corners',
    grid: 'Pinned at a grid of points',
    left: 'Flag on a left pole'
  };

  function mount(container, options) {
    const opts = options || {};
    const reduce = typeof opts.reducedMotion === 'boolean'
      ? opts.reducedMotion
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const state = {
      cloth: null,
      mode: 'drag',
      preset: 'top',
      heat: true,
      wind: reduce ? 0 : 160,
      tearScale: 1,
      running: !reduce,
      cursor: { x: W / 2, y: H / 2 },
      pointer: null,
      blade: null,
      trail: [],
      keySlash: null,
      lastReport: '',
      seed: opts.seed || 2399
    };

    function build() {
      const cols = 30, rows = 20, spacing = 15;
      const ox = state.preset === 'left' ? 90 : (W - (cols - 1) * spacing) / 2;
      state.cloth = createCloth({
        cols, rows, spacing, originX: ox, originY: 36,
        pin: state.preset, seed: state.seed, tearScale: state.tearScale,
        bounds: { x0: 4, y0: 4, x1: W - 4, y1: H - 6 }
      });
      state.trail = [];
      state.blade = null;
      state.keySlash = null;
    }

    container.classList.add('tcl-lab');
    container.textContent = '';

    const title = el('h2', { class: 'tcl-title' }, 'Tearable Cloth Lab');
    const intro = el('p', { class: 'tcl-intro' },
      'A Verlet cloth of warp, weft and shear links. Each link colours by tensile strain as a fraction of its yield strain; past yield it tears and the load shifts to its neighbours. ' +
      'Drag a node to pull, or switch to the blade and slice. The weave is anisotropic: horizontal threads are strongest, diagonals weakest.');

    const form = el('form', { class: 'tcl-controls', 'aria-label': 'Cloth controls' });
    form.addEventListener('submit', (e) => e.preventDefault());
    const mkBtn = (txt, id) => el('button', { type: 'button', class: 'tcl-btn', id: id }, txt);

    const modeSet = el('fieldset', { class: 'tcl-fieldset' });
    modeSet.appendChild(el('legend', null, 'Cursor mode'));
    const modeInputs = {};
    [['drag', 'Drag (D)'], ['cut', 'Cut (C)']].forEach(([val, label]) => {
      const lab = el('label', { class: 'tcl-check' });
      const inp = el('input', { type: 'radio', name: 'tcl-mode', value: val });
      if (val === state.mode) inp.checked = true;
      inp.addEventListener('change', () => { if (inp.checked) setMode(val); });
      modeInputs[val] = inp;
      lab.appendChild(inp);
      lab.appendChild(document.createTextNode(' ' + label));
      modeSet.appendChild(lab);
    });

    const presetWrap = el('label', { class: 'tcl-field', for: 'tcl-preset' }, 'Pinning');
    const presetSel = el('select', { id: 'tcl-preset' });
    Object.keys(PRESETS).forEach((k) => {
      const o = el('option', { value: k }, PRESETS[k]);
      presetSel.appendChild(o);
    });
    presetWrap.appendChild(presetSel);

    const windWrap = el('label', { class: 'tcl-field', for: 'tcl-wind' }, 'Wind strength');
    const windRange = el('input', { type: 'range', id: 'tcl-wind', min: '0', max: '600', step: '10', value: String(state.wind) });
    windWrap.appendChild(windRange);

    const tearWrap = el('label', { class: 'tcl-field', for: 'tcl-tear' }, 'Tear threshold');
    const tearRange = el('input', { type: 'range', id: 'tcl-tear', min: '0.3', max: '2', step: '0.05', value: '1' });
    tearWrap.appendChild(tearRange);

    const heatLabel = el('label', { class: 'tcl-check' });
    const heatBox = el('input', { type: 'checkbox', id: 'tcl-heat' });
    heatBox.checked = true;
    heatLabel.appendChild(heatBox);
    heatLabel.appendChild(document.createTextNode(' Strain heatmap'));

    const gustBtn = mkBtn('Wind gust (W)', 'tcl-gust');
    const playBtn = mkBtn(state.running ? 'Pause (P)' : 'Play (P)', 'tcl-play');
    const stepBtn = mkBtn('Step 10 frames', 'tcl-step');
    const resetBtn = mkBtn('Reset (R)', 'tcl-reset');

    [modeSet, presetWrap, windWrap, tearWrap, heatLabel, gustBtn, playBtn, stepBtn, resetBtn].forEach((n) => form.appendChild(n));

    const stage = el('div', { class: 'tcl-stage' });
    const canvas = el('canvas', {
      id: 'tcl-canvas', class: 'tcl-canvas', width: String(W), height: String(H),
      tabindex: '0', role: 'application',
      'aria-label': 'Cloth canvas. Arrow keys move the cursor, hold Shift for fine steps. In drag mode Enter grabs the nearest node and Enter again releases it. In cut mode Enter marks the blade start and Enter again slices to the cursor.'
    });
    stage.appendChild(canvas);

    const legend = el('div', { class: 'tcl-legend', 'aria-hidden': 'true' });
    legend.appendChild(el('span', null, 'slack'));
    legend.appendChild(el('span', { class: 'tcl-ramp' }));
    legend.appendChild(el('span', null, 'at yield (tears)'));

    const readout = el('div', { class: 'tcl-readout', role: 'status', 'aria-live': 'polite' });
    const help = el('p', { class: 'tcl-help' },
      'Keyboard: Arrow keys move the cursor (Shift = 1 px), Enter grab/release or start/finish a slice, D / C change mode, W gust, P play or pause, S step, R reset. ' +
      (reduce ? 'Reduced motion is on: the simulation starts paused with no ambient wind; use Play or Step.' : 'The simulation honours the reduced-motion preference.'));

    container.appendChild(title);
    container.appendChild(intro);
    container.appendChild(form);
    container.appendChild(stage);
    container.appendChild(legend);
    container.appendChild(readout);
    container.appendChild(help);

    const ctx = canvas.getContext('2d');

    function setMode(m) {
      state.mode = m;
      modeInputs[m].checked = true;
      releaseNode(state.cloth);
      state.pointer = null;
      state.keySlash = null;
      canvas.classList.toggle('tcl-cut', m === 'cut');
      render();
    }

    function report(force) {
      const c = state.cloth;
      const p = pieces(c);
      const total = c.links.length;
      const text = 'Links torn ' + c.tornTotal + ' of ' + total +
        '. Pieces ' + p.pieces + ', detached ' + p.detached + '. Peak strain ' +
        (Math.round(maxStrain(c) * 100)) + ' percent.';
      // Announce only when the discrete counts change, not every frame.
      const key = c.tornTotal + ':' + p.pieces + ':' + p.detached;
      if (force || key !== state.lastReport) {
        state.lastReport = key;
        readout.textContent = text;
      }
    }

    function draw() {
      const c = state.cloth;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(0, 0, W, H);
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const L of c.links) {
        if (L.broken) continue;
        if (L.type === 'shear' && !state.heat) continue;
        const ratio = L.strain / (L.yieldStrain * c.tearScale);
        ctx.strokeStyle = state.heat ? heatColor(Math.sqrt(Math.max(0, ratio))) : '#94a3b8';
        ctx.globalAlpha = L.type === 'shear' ? 0.55 : 1;
        ctx.beginPath();
        ctx.moveTo(c.x[L.a], c.y[L.a]);
        ctx.lineTo(c.x[L.b], c.y[L.b]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < c.count; i++) {
        if (c.invMass[i] === 0 && i !== c.held) {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(c.x[i] - 3, c.y[i] - 3, 6, 6);
        }
      }
      if (c.held >= 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x[c.held], c.y[c.held], 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (state.trail.length > 1) {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(state.trail[0].x, state.trail[0].y);
        for (let i = 1; i < state.trail.length; i++) ctx.lineTo(state.trail[i].x, state.trail[i].y);
        ctx.stroke();
      }
      // Keyboard cursor / pointer marker
      const cu = state.cursor;
      ctx.strokeStyle = state.mode === 'cut' ? '#fb7185' : '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cu.x - 8, cu.y); ctx.lineTo(cu.x + 8, cu.y);
      ctx.moveTo(cu.x, cu.y - 8); ctx.lineTo(cu.x, cu.y + 8);
      ctx.stroke();
      if (state.keySlash) {
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(state.keySlash.x, state.keySlash.y);
        ctx.lineTo(cu.x, cu.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    function render() {
      draw();
      report(false);
    }

    function frame() {
      const c = state.cloth;
      if (c.held >= 0 && state.pointer) {
        dragNode(c, state.pointer.x, state.pointer.y, 6);
      } else if (c.held >= 0) {
        dragNode(c, state.cursor.x, state.cursor.y, 6);
      }
      stepCloth(c, FIXED_DT, state.wind);
      if (!finiteState(c)) build();
    }

    // Fixed time step accumulator so behaviour does not depend on refresh rate.
    let last = 0, acc = 0, raf = 0;
    function loop(ts) {
      raf = global.requestAnimationFrame(loop);
      if (!last) last = ts;
      acc += Math.min(0.1, (ts - last) / 1000);
      last = ts;
      if (state.running) {
        let n = 0;
        while (acc >= FIXED_DT && n < 4) { frame(); acc -= FIXED_DT; n++; }
        if (n === 4) acc = 0;
      } else {
        acc = 0;
      }
      render();
    }

    function toCanvas(ev) {
      const r = canvas.getBoundingClientRect();
      return {
        x: clamp((ev.clientX - r.left) * (W / r.width), 0, W),
        y: clamp((ev.clientY - r.top) * (H / r.height), 0, H)
      };
    }

    canvas.addEventListener('pointerdown', (ev) => {
      const p = toCanvas(ev);
      state.cursor = p;
      state.pointer = p;
      if (canvas.setPointerCapture) { try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } }
      if (state.mode === 'drag') {
        const n = nearestNode(state.cloth, p.x, p.y, 28);
        if (n >= 0 && isConnected(state.cloth, n)) grabNode(state.cloth, n);
      } else {
        state.blade = p;
        state.trail = [p];
      }
      if (!state.running) render();
      ev.preventDefault();
    });

    canvas.addEventListener('pointermove', (ev) => {
      const p = toCanvas(ev);
      state.cursor = p;
      if (!state.pointer) { if (!state.running) render(); return; }
      state.pointer = p;
      if (state.mode === 'cut' && state.blade) {
        cutSegment(state.cloth, state.blade.x, state.blade.y, p.x, p.y);
        state.blade = p;
        state.trail.push(p);
        if (state.trail.length > 24) state.trail.shift();
      } else if (state.mode === 'drag' && state.cloth.held >= 0 && !state.running) {
        dragNode(state.cloth, p.x, p.y, 1e9);
      }
      if (!state.running) render();
    });

    function endPointer() {
      state.pointer = null;
      state.blade = null;
      state.trail = [];
      releaseNode(state.cloth);
      render();
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);

    function gust() {
      triggerGust(state.cloth);
      if (state.wind === 0) {
        // A gust with zero baseline wind still needs a force to act through.
        state.wind = 120;
        windRange.value = '120';
      }
      readout.textContent = 'Wind gust released.';
    }

    function togglePlay() {
      state.running = !state.running;
      playBtn.textContent = state.running ? 'Pause (P)' : 'Play (P)';
      readout.textContent = state.running ? 'Simulation running.' : 'Simulation paused.';
    }

    function stepFrames(n) {
      for (let i = 0; i < n; i++) frame();
      render();
    }

    function reset() {
      build();
      state.lastReport = '';
      report(true);
      render();
    }

    canvas.addEventListener('keydown', (ev) => {
      const k = ev.key;
      const big = ev.shiftKey ? 1 : 10;
      let handled = true;
      if (k === 'ArrowLeft') state.cursor.x = clamp(state.cursor.x - big, 0, W);
      else if (k === 'ArrowRight') state.cursor.x = clamp(state.cursor.x + big, 0, W);
      else if (k === 'ArrowUp') state.cursor.y = clamp(state.cursor.y - big, 0, H);
      else if (k === 'ArrowDown') state.cursor.y = clamp(state.cursor.y + big, 0, H);
      else if (k === 'Enter' || k === ' ') {
        if (state.mode === 'drag') {
          if (state.cloth.held >= 0) {
            releaseNode(state.cloth);
            readout.textContent = 'Node released.';
          } else {
            const n = nearestNode(state.cloth, state.cursor.x, state.cursor.y, 40);
            if (n >= 0 && isConnected(state.cloth, n) && grabNode(state.cloth, n)) {
              readout.textContent = 'Node grabbed. Arrow keys pull it; Enter releases.';
            } else {
              readout.textContent = 'No free node near the cursor.';
            }
          }
        } else if (!state.keySlash) {
          state.keySlash = { x: state.cursor.x, y: state.cursor.y };
          readout.textContent = 'Blade start set. Move the cursor and press Enter to slice.';
        } else {
          const n = cutSegment(state.cloth, state.keySlash.x, state.keySlash.y, state.cursor.x, state.cursor.y);
          state.keySlash = null;
          state.lastReport = '';
          report(true);
          readout.textContent = 'Sliced ' + n + ' links. ' + readout.textContent;
        }
      } else if (k === 'Escape') { state.keySlash = null; releaseNode(state.cloth); }
      else if (k === 'd' || k === 'D') setMode('drag');
      else if (k === 'c' || k === 'C') setMode('cut');
      else if (k === 'w' || k === 'W') gust();
      else if (k === 'p' || k === 'P') togglePlay();
      else if (k === 's' || k === 'S') stepFrames(10);
      else if (k === 'r' || k === 'R') reset();
      else handled = false;
      if (handled) {
        ev.preventDefault();
        if (!state.running) render();
      }
    });

    presetSel.addEventListener('change', () => { state.preset = presetSel.value; reset(); });
    windRange.addEventListener('input', () => { state.wind = Number(windRange.value); });
    tearRange.addEventListener('input', () => {
      state.tearScale = Number(tearRange.value);
      state.cloth.tearScale = state.tearScale;
    });
    heatBox.addEventListener('change', () => { state.heat = heatBox.checked; render(); });
    gustBtn.addEventListener('click', gust);
    playBtn.addEventListener('click', togglePlay);
    stepBtn.addEventListener('click', () => stepFrames(10));
    resetBtn.addEventListener('click', reset);

    build();
    report(true);
    render();
    if (typeof global.requestAnimationFrame === 'function') raf = global.requestAnimationFrame(loop);

    return {
      state,
      render,
      reset,
      step: stepFrames,
      destroy() { if (raf && global.cancelAnimationFrame) global.cancelAnimationFrame(raf); }
    };
  }

  const API = {
    FIXED_DT, SUBSTEPS, ITERATIONS, DEFAULT_MATERIAL,
    mulberry32, clamp, segmentsIntersect, heatColor,
    createCloth, setPins, windAccel, triggerGust,
    stepCloth, relax, measureStrain, tearOverstretched,
    nearestNode, grabNode, releaseNode, dragNode, cutSegment,
    maxStrain, energy, pieces, finiteState, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.TearableClothLab = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
