/**
 * Chaikin & Doo-Sabin Subdivision Lab
 * Corner-cutting on a 2D control polygon next to Doo-Sabin dual-mesh
 * subdivision of a 3D control cage, drawn as a wireframe on a 2D canvas.
 * ArcadeVerse - Pure Vanilla JavaScript, no external libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   Chaikin   - chaikinStep / chaikinLevels / chaikinCount / bsplineLimit / convexHull
 *   Doo-Sabin - validateMesh / meshStats / doosabinStep / doosabinLevels / meshEdges
 *   View math - rotatePoint / unrotatePoint / projectPoint
 *   mount     - two canvases, controls, keyboard operation, aria-live results
 *
 * Scope: Chaikin corner cutting (ratio parameter, closed and open) and
 * Doo-Sabin on closed oriented 3D meshes. Catmull-Clark is not implemented.
 */

(function (global) {
  'use strict';

  // ------------------------------------------------------- engine: Chaikin

  const MAX_RATIO = 0.5;

  function checkRatio(ratio) {
    if (typeof ratio !== 'number' || !isFinite(ratio) || ratio <= 0 || ratio > MAX_RATIO) {
      throw new RangeError('ratio must be a number in (0, 0.5]');
    }
    return ratio;
  }

  function checkPoints(points) {
    if (!Array.isArray(points)) throw new TypeError('points must be an array of [x, y]');
    for (const p of points) {
      if (!Array.isArray(p) || p.length < 2 || !isFinite(p[0]) || !isFinite(p[1])) {
        throw new TypeError('every point must be a finite [x, y] pair');
      }
    }
  }

  /**
   * One round of corner cutting. Every edge (p, q) is replaced by two points,
   * a = (1 - r) p + r q and b = r p + (1 - r) q. r = 1/4 is classic Chaikin.
   * Closed polygons of N points give exactly 2N points. Open polylines of N
   * points (N >= 2) give 2(N - 1) points; with keepEnds the first and last new
   * points are the original end points so the curve stays pinned to them.
   */
  function chaikinStep(points, closed, ratio, keepEnds) {
    const r = checkRatio(ratio === undefined ? 0.25 : ratio);
    checkPoints(points);
    const n = points.length;
    if (n === 0) return [];
    if (n === 1 && !closed) return [[points[0][0], points[0][1]]];
    const pinned = keepEnds !== false;
    const edges = closed ? n : n - 1;
    const out = [];
    for (let i = 0; i < edges; i++) {
      const p = points[i];
      const q = points[(i + 1) % n];
      out.push([(1 - r) * p[0] + r * q[0], (1 - r) * p[1] + r * q[1]]);
      out.push([r * p[0] + (1 - r) * q[0], r * p[1] + (1 - r) * q[1]]);
    }
    if (!closed && pinned) {
      out[0] = [points[0][0], points[0][1]];
      out[out.length - 1] = [points[n - 1][0], points[n - 1][1]];
    }
    return out;
  }

  /** Returns [level0, level1, ..., levelK] where level0 is a copy of the input. */
  function chaikinLevels(points, closed, k, ratio, keepEnds) {
    if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
    checkPoints(points);
    const levels = [points.map((p) => [p[0], p[1]])];
    for (let i = 0; i < k; i++) {
      levels.push(chaikinStep(levels[i], closed, ratio, keepEnds));
    }
    return levels;
  }

  /**
   * Vertex count after k rounds. Closed: 2^k * N. Open: 2^k * (N - 2) + 2
   * for N >= 2, and N itself for N < 2.
   */
  function chaikinCount(n, closed, k) {
    if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be a non-negative integer');
    if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
    if (n === 0) return 0;
    if (closed) return Math.pow(2, k) * n;
    if (n === 1) return 1;
    return Math.pow(2, k) * (n - 2) + 2;
  }

  /**
   * Samples the uniform quadratic B-spline that classic Chaikin (ratio 1/4)
   * converges to. Closed curves use the polygon cyclically; open curves
   * double the end points so the curve starts and ends on them.
   */
  function bsplineLimit(points, closed, samplesPerSegment) {
    checkPoints(points);
    const s = samplesPerSegment === undefined ? 16 : samplesPerSegment;
    if (!Number.isInteger(s) || s < 1) throw new RangeError('samplesPerSegment must be a positive integer');
    const n = points.length;
    if (n === 0) return [];
    if (n < 3 && !closed) {
      return n === 1 ? [[points[0][0], points[0][1]]] : [points[0].slice(0, 2), points[1].slice(0, 2)];
    }
    let ctrl;
    if (closed) {
      ctrl = points.concat([points[0]]);
      ctrl.unshift(points[n - 1]);
    } else {
      ctrl = [points[0]].concat(points, [points[n - 1]]);
    }
    const out = [];
    const segs = ctrl.length - 2;
    for (let i = 0; i < segs; i++) {
      const a = ctrl[i];
      const b = ctrl[i + 1];
      const c = ctrl[i + 2];
      const last = i === segs - 1;
      const count = last && !closed ? s + 1 : s;
      for (let j = 0; j < count; j++) {
        const t = j / s;
        const wa = 0.5 * (1 - t) * (1 - t);
        const wb = 0.5 * (-2 * t * t + 2 * t + 1);
        const wc = 0.5 * t * t;
        out.push([wa * a[0] + wb * b[0] + wc * c[0], wa * a[1] + wb * b[1] + wc * c[1]]);
      }
    }
    return out;
  }

  function cross(o, a, b) {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  }

  /** Andrew monotone chain. Counter-clockwise hull, collinear points dropped. */
  function convexHull(points) {
    checkPoints(points);
    const pts = points.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const uniq = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    if (uniq.length < 3) return uniq;
    const lower = [];
    for (const p of uniq) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
      lower.push(p);
    }
    const upper = [];
    for (let i = uniq.length - 1; i >= 0; i--) {
      const p = uniq[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
      upper.push(p);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
  }

  /** True when p lies in (or on, within eps) a counter-clockwise convex hull. */
  function insideHull(hull, p, eps) {
    const e = eps === undefined ? 1e-9 : eps;
    if (hull.length === 0) return false;
    if (hull.length === 1) return Math.hypot(p[0] - hull[0][0], p[1] - hull[0][1]) <= e;
    if (hull.length === 2) {
      const a = hull[0];
      const b = hull[1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (Math.abs(cross(a, b, p)) > e * len) return false;
      const dot = (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]);
      return dot >= -e * len && dot <= len * len + e * len;
    }
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i];
      const b = hull[(i + 1) % hull.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (cross(a, b, p) < -e * len) return false;
    }
    return true;
  }

  function distToSegment(p, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    let t = l2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  }

  /** Largest distance from any of `points` to the polyline `curve`. */
  function maxDistanceToPolyline(points, curve) {
    if (curve.length === 0) return 0;
    let worst = 0;
    for (const p of points) {
      let best = Infinity;
      if (curve.length === 1) best = Math.hypot(p[0] - curve[0][0], p[1] - curve[0][1]);
      for (let i = 0; i + 1 < curve.length; i++) {
        const d = distToSegment(p, curve[i], curve[i + 1]);
        if (d < best) best = d;
      }
      if (best > worst) worst = best;
    }
    return worst;
  }

  // ----------------------------------------------------- engine: Doo-Sabin

  const MESH_PRESETS = {
    cube: {
      label: 'Cube (8 vertices, 6 quads)',
      vertices: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      faces: [[4, 5, 6, 7], [3, 2, 1, 0], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]
    },
    prism: {
      label: 'Triangular prism (6 vertices)',
      vertices: [[1, 0, -1], [-0.5, 0.866, -1], [-0.5, -0.866, -1], [1, 0, 1], [-0.5, 0.866, 1], [-0.5, -0.866, 1]],
      faces: [[3, 4, 5], [2, 1, 0], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]]
    },
    tetra: {
      label: 'Tetrahedron (4 triangles)',
      vertices: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
      faces: [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]]
    }
  };

  function cloneMesh(mesh) {
    return {
      vertices: mesh.vertices.map((v) => [v[0], v[1], v[2]]),
      faces: mesh.faces.map((f) => f.slice())
    };
  }

  /**
   * Checks that a mesh is a closed, consistently oriented 2-manifold surface:
   * every directed edge appears exactly once and its reverse exists once.
   * Returns a Map of "a,b" -> { f, i } (face f, corner i holds a -> b).
   */
  function validateMesh(mesh) {
    if (!mesh || !Array.isArray(mesh.vertices) || !Array.isArray(mesh.faces)) {
      throw new TypeError('mesh needs vertices and faces arrays');
    }
    const nv = mesh.vertices.length;
    for (const v of mesh.vertices) {
      if (!Array.isArray(v) || v.length < 3 || !v.slice(0, 3).every(isFinite)) {
        throw new TypeError('every vertex must be a finite [x, y, z] triple');
      }
    }
    if (mesh.faces.length === 0) throw new RangeError('mesh has no faces');
    const edges = new Map();
    mesh.faces.forEach((face, f) => {
      if (!Array.isArray(face) || face.length < 3) throw new RangeError('face ' + f + ' needs at least 3 vertices');
      face.forEach((a, i) => {
        const b = face[(i + 1) % face.length];
        if (!Number.isInteger(a) || a < 0 || a >= nv) throw new RangeError('face ' + f + ' has a bad vertex index');
        if (a === b) throw new RangeError('face ' + f + ' has a degenerate edge');
        const key = a + ',' + b;
        if (edges.has(key)) throw new RangeError('edge ' + key + ' is used twice in the same direction');
        edges.set(key, { f: f, i: i });
      });
    });
    for (const key of edges.keys()) {
      const parts = key.split(',');
      if (!edges.has(parts[1] + ',' + parts[0])) {
        throw new RangeError('mesh is open or inconsistently oriented at edge ' + key);
      }
    }
    return edges;
  }

  /** Vertex, edge and face counts plus the Euler characteristic V - E + F. */
  function meshStats(mesh) {
    const edges = validateMesh(mesh);
    const used = new Set();
    mesh.faces.forEach((f) => f.forEach((v) => used.add(v)));
    const V = used.size;
    const E = edges.size / 2;
    const F = mesh.faces.length;
    return { V: V, E: E, F: F, euler: V - E + F };
  }

  /** Counts predicted by the Doo-Sabin rules: V' = 2E, E' = 4E, F' = F + E + V
   * (every new vertex has valence 4: one face, two edge quads and one vertex polygon). */
  function dooSabinCounts(stats, k) {
    let { V, E, F } = stats;
    for (let i = 0; i < k; i++) {
      const nV = 2 * E;
      const nE = 4 * E;
      const nF = F + E + V;
      V = nV;
      E = nE;
      F = nF;
    }
    return { V: V, E: E, F: F, euler: V - E + F };
  }

  /**
   * One Doo-Sabin step. Each face with n corners gets n new points, the corner
   * point i being sum over j of w(n, j) * v[i + j] with w(n, 0) = (n + 5) / (4n)
   * and w(n, j) = (3 + 2 cos(2 pi j / n)) / (4n). The new mesh has one face per
   * old face, one quad per old edge and one n-gon per old vertex.
   */
  function doosabinStep(mesh) {
    const edges = validateMesh(mesh);
    const vertices = [];
    const idOf = [];
    mesh.faces.forEach((face, f) => {
      const n = face.length;
      const weights = [];
      for (let j = 0; j < n; j++) {
        weights.push(j === 0 ? (n + 5) / (4 * n) : (3 + 2 * Math.cos((2 * Math.PI * j) / n)) / (4 * n));
      }
      const ids = [];
      for (let i = 0; i < n; i++) {
        let x = 0;
        let y = 0;
        let z = 0;
        for (let j = 0; j < n; j++) {
          const v = mesh.vertices[face[(i + j) % n]];
          x += weights[j] * v[0];
          y += weights[j] * v[1];
          z += weights[j] * v[2];
        }
        ids.push(vertices.length);
        vertices.push([x, y, z]);
      }
      idOf.push(ids);
    });

    const faces = idOf.map((ids) => ids.slice());

    // One quad per undirected edge, built from the face that owns a -> b with a < b.
    mesh.faces.forEach((face, f) => {
      const n = face.length;
      for (let i = 0; i < n; i++) {
        const a = face[i];
        const b = face[(i + 1) % n];
        if (a > b) continue;
        const g = edges.get(b + ',' + a);
        faces.push([idOf[f][(i + 1) % n], idOf[f][i], idOf[g.f][(g.i + 1) % mesh.faces[g.f].length], idOf[g.f][g.i]]);
      }
    });

    // One polygon per old vertex, walking the faces around it.
    const seen = new Set();
    mesh.faces.forEach((face, f0) => {
      face.forEach((v, i0) => {
        if (seen.has(v)) return;
        seen.add(v);
        const ring = [];
        let f = f0;
        let i = i0;
        let guard = 0;
        do {
          ring.push(idOf[f][i]);
          const cur = mesh.faces[f];
          const prev = cur[(i - 1 + cur.length) % cur.length];
          const next = edges.get(v + ',' + prev);
          f = next.f;
          i = next.i;
          guard++;
        } while ((f !== f0 || i !== i0) && guard < 4096);
        faces.push(ring);
      });
    });

    return { vertices: vertices, faces: faces };
  }

  /** [mesh0, mesh1, ..., meshK] where mesh0 is a copy of the cage. */
  function doosabinLevels(mesh, k) {
    if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
    const levels = [cloneMesh(mesh)];
    for (let i = 0; i < k; i++) levels.push(doosabinStep(levels[i]));
    return levels;
  }

  /** Unique undirected edges of a mesh as [a, b] index pairs. */
  function meshEdges(mesh) {
    const seen = new Set();
    const out = [];
    for (const face of mesh.faces) {
      for (let i = 0; i < face.length; i++) {
        const a = face[i];
        const b = face[(i + 1) % face.length];
        const key = a < b ? a + ',' + b : b + ',' + a;
        if (!seen.has(key)) {
          seen.add(key);
          out.push(a < b ? [a, b] : [b, a]);
        }
      }
    }
    return out;
  }

  // ------------------------------------------------------------- view math

  /** Rotates about Y by yaw, then about X by pitch. Returns [x, y, depth]. */
  function rotatePoint(p, yaw, pitch) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const x1 = p[0] * cy + p[2] * sy;
    const z1 = -p[0] * sy + p[2] * cy;
    return [x1, p[1] * cp - z1 * sp, p[1] * sp + z1 * cp];
  }

  /** Inverse of rotatePoint. */
  function unrotatePoint(q, yaw, pitch) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const y1 = q[1] * cp + q[2] * sp;
    const z1 = -q[1] * sp + q[2] * cp;
    return [q[0] * cy - z1 * sy, y1, q[0] * sy + z1 * cy];
  }

  // ------------------------------------------------------------- lab (DOM)

  const W2 = 720;
  const H2 = 420;
  const W3 = 720;
  const H3 = 480;
  const MAX_K2 = 6;
  const MAX_K3 = 4;
  const MAX_POINTS = 24;
  const HIT_RADIUS = 18;

  const POLY_PRESETS = {
    square: { label: 'Square (closed)', closed: true, points: [[220, 120], [500, 120], [500, 300], [220, 300]] },
    star: {
      label: 'Star (closed)',
      closed: true,
      points: [[360, 50], [420, 160], [550, 160], [450, 240], [490, 370], [360, 290], [230, 370], [270, 240], [170, 160], [300, 160]]
    },
    zigzag: {
      label: 'Zigzag (open)',
      closed: false,
      points: [[80, 320], [180, 100], [280, 320], [380, 100], [480, 320], [580, 100], [660, 300]]
    },
    triangle: { label: 'Triangle (closed)', closed: true, points: [[360, 70], [560, 340], [160, 340]] }
  };

  let uid = 0;

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function level2Color(i, k, alpha) {
    const hue = 190 + (k === 0 ? 0 : (i / k) * 120);
    return 'hsla(' + Math.round(hue) + ', 85%, 62%, ' + alpha + ')';
  }

  function tracePath(ctx, pts, closed) {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    if (closed && pts.length > 2) ctx.closePath();
  }

  function prepCanvas(canvas, lw, lh) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || lw));
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    const w = Math.round(cssW * dpr);
    const h = Math.round((w * lh) / lw);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(w / lw, 0, 0, w / lw, 0, 0);
    ctx.clearRect(0, 0, lw, lh);
    return ctx;
  }

  function mount(container, options) {
    const opts = options || {};
    const id = 'cdl' + ++uid;
    const reduce = typeof opts.reducedMotion === 'boolean'
      ? opts.reducedMotion
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const cs = {
      points: POLY_PRESETS.star.points.map((p) => p.slice()),
      closed: true,
      pin: true,
      k: 3,
      ratio: 0.25,
      all: true,
      limit: true,
      hull: true,
      selected: 0,
      drag: false
    };
    const ds = {
      mesh: cloneMesh(MESH_PRESETS.cube),
      preset: 'cube',
      level: 2,
      yaw: 0.6,
      pitch: 0.45,
      cage: true,
      spin: false,
      selected: 0,
      drag: null,
      raf: 0
    };

    container.classList.add('cdl-lab');
    container.textContent = '';

    const mkCheck = (cid, label, checked) => {
      const wrap = el('label', { class: 'cdl-check', for: id + cid });
      const input = el('input', { id: id + cid, type: 'checkbox' });
      input.checked = checked;
      wrap.appendChild(input);
      wrap.appendChild(el('span', null, label));
      return { wrap: wrap, input: input };
    };
    const mkRange = (cid, label, min, max, step, value) => {
      const wrap = el('label', { class: 'cdl-field', for: id + cid });
      const out = el('output', { for: id + cid, class: 'cdl-out' }, String(value));
      const head = el('span', { class: 'cdl-field-head' });
      head.appendChild(el('span', null, label));
      head.appendChild(out);
      const input = el('input', { id: id + cid, type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) });
      wrap.appendChild(head);
      wrap.appendChild(input);
      return { wrap: wrap, input: input, out: out };
    };
    const mkBtn = (txt, cid) => el('button', { type: 'button', class: 'cdl-btn', id: id + cid }, txt);
    const mkSelect = (cid, label, table) => {
      const wrap = el('label', { class: 'cdl-field', for: id + cid });
      wrap.appendChild(el('span', null, label));
      const sel = el('select', { id: id + cid });
      Object.keys(table).forEach((key) => sel.appendChild(el('option', { value: key }, table[key].label)));
      wrap.appendChild(sel);
      return { wrap: wrap, sel: sel };
    };

    container.appendChild(el('h2', { class: 'cdl-title' }, 'Subdivision lab: Chaikin and Doo-Sabin'));
    container.appendChild(el('p', { class: 'cdl-intro' },
      'Both schemes cut corners of a control cage and repeat. Chaikin cuts each polygon edge at 1/4 and 3/4 and ' +
      'converges to a quadratic B-spline. Doo-Sabin shrinks every face of a 3D mesh toward its interior and joins ' +
      'the pieces into new face, edge and vertex polygons.'));

    // ---- Chaikin section
    container.appendChild(el('h3', { class: 'cdl-sub' }, 'Chaikin corner cutting (2D)'));
    const cForm = el('form', { class: 'cdl-controls', 'aria-label': 'Chaikin controls' });
    const cK = mkRange('-ck', 'Iterations k', 0, MAX_K2, 1, cs.k);
    const cRatio = mkRange('-cr', 'Cut ratio', 0.05, 0.5, 0.05, cs.ratio);
    const cPreset = mkSelect('-cp', 'Preset', POLY_PRESETS);
    cPreset.sel.value = 'star';
    const cClosed = mkCheck('-cc', 'Closed polygon', cs.closed);
    const cPin = mkCheck('-cn', 'Pin open end points', cs.pin);
    const cAll = mkCheck('-ca', 'Show every iteration', cs.all);
    const cLimit = mkCheck('-cl', 'Show B-spline limit', cs.limit);
    const cHull = mkCheck('-ch', 'Show convex hull', cs.hull);
    const cAdd = mkBtn('Add point', '-add');
    const cDel = mkBtn('Remove point', '-del');
    const cReset = mkBtn('Reset', '-cres');
    [cK.wrap, cRatio.wrap, cPreset.wrap, cClosed.wrap, cPin.wrap, cAll.wrap, cLimit.wrap, cHull.wrap, cAdd, cDel, cReset]
      .forEach((c) => cForm.appendChild(c));
    container.appendChild(cForm);
    container.appendChild(el('p', { class: 'cdl-help', id: id + '-chelp' },
      'Drag a control point with the pointer, or focus the canvas and use [ and ] to pick a point, arrow keys to move it ' +
      '(Shift for big steps), A to add, Delete to remove, C to toggle closed, plus and minus to change k. ' +
      'Double-click adds a point.'));
    const c2 = el('canvas', {
      class: 'cdl-canvas cdl-canvas-2d', tabindex: '0', role: 'application', width: String(W2), height: String(H2),
      'aria-label': 'Chaikin control polygon editor', 'aria-describedby': id + '-chelp'
    });
    container.appendChild(c2);
    const cLegend = el('p', { class: 'cdl-legend' },
      'Legend: grey dashed line is the control polygon, blue to green lines are iterations 1 to k (thick is the latest), ' +
      'amber dashed is the B-spline limit, dotted green is the convex hull.');
    container.appendChild(cLegend);
    const cResult = el('div', { class: 'cdl-result', role: 'status', 'aria-live': 'polite' });
    container.appendChild(cResult);

    // ---- Doo-Sabin section
    container.appendChild(el('h3', { class: 'cdl-sub' }, 'Doo-Sabin subdivision (3D wireframe)'));
    const dForm = el('form', { class: 'cdl-controls', 'aria-label': 'Doo-Sabin controls' });
    const dLevel = mkRange('-dl', 'Level', 0, MAX_K3, 1, ds.level);
    const dPreset = mkSelect('-dp', 'Control cage', MESH_PRESETS);
    const dCage = mkCheck('-dc', 'Show control cage', ds.cage);
    const dSpin = mkCheck('-ds', 'Auto-rotate', false);
    if (reduce) {
      dSpin.input.disabled = true;
      dSpin.wrap.title = 'Disabled because reduced motion is requested';
    }
    const dReset = mkBtn('Reset cage', '-dres');
    [dLevel.wrap, dPreset.wrap, dCage.wrap, dSpin.wrap, dReset].forEach((c) => dForm.appendChild(c));
    container.appendChild(dForm);
    container.appendChild(el('p', { class: 'cdl-help', id: id + '-dhelp' },
      'Drag empty space to rotate. Drag a cage vertex to move it in the view plane. Keys on the canvas: arrows rotate, ' +
      '[ and ] pick a cage vertex, W A S D move it in x and y, Q and E move it in z, plus and minus change the level.'));
    const c3 = el('canvas', {
      class: 'cdl-canvas cdl-canvas-3d', tabindex: '0', role: 'application', width: String(W3), height: String(H3),
      'aria-label': 'Doo-Sabin 3D wireframe viewer', 'aria-describedby': id + '-dhelp'
    });
    container.appendChild(c3);
    container.appendChild(el('p', { class: 'cdl-legend' },
      'Legend: bright lines are the subdivided wireframe, dim dashed lines are the original control cage, ' +
      'the white ring marks the selected cage vertex. Lines nearer the viewer are brighter.'));
    const dResult = el('div', { class: 'cdl-result', role: 'status', 'aria-live': 'polite' });
    container.appendChild(dResult);

    // ---------------------------------------------------- Chaikin drawing

    function chaikinData() {
      const levels = chaikinLevels(cs.points, cs.closed, cs.k, cs.ratio, cs.pin);
      return levels;
    }

    function drawChaikin() {
      const ctx = prepCanvas(c2, W2, H2);
      const levels = chaikinData();
      const last = levels[levels.length - 1];
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(0, 0, W2, H2);

      if (cs.hull && cs.points.length >= 3) {
        const hull = convexHull(cs.points);
        ctx.setLineDash([2, 5]);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
        ctx.lineWidth = 1.5;
        tracePath(ctx, hull, true);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (cs.limit && cs.points.length >= 3 && Math.abs(cs.ratio - 0.25) < 1e-9) {
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        tracePath(ctx, bsplineLimit(cs.points, cs.closed, 24), cs.closed);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.lineJoin = 'round';
      for (let i = 1; i < levels.length; i++) {
        const isLast = i === levels.length - 1;
        if (!cs.all && !isLast) continue;
        ctx.strokeStyle = level2Color(i, cs.k, isLast ? 1 : 0.45);
        ctx.lineWidth = isLast ? 3 : 1.25;
        tracePath(ctx, levels[i], cs.closed);
        ctx.stroke();
      }
      if (last.length <= 200 && cs.k > 0) {
        ctx.fillStyle = level2Color(cs.k, cs.k, 1);
        last.forEach((p) => {
          ctx.beginPath();
          ctx.arc(p[0], p[1], 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      tracePath(ctx, cs.points, cs.closed);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '13px system-ui, sans-serif';
      cs.points.forEach((p, i) => {
        const sel = i === cs.selected;
        ctx.beginPath();
        ctx.arc(p[0], p[1], sel ? 9 : 6.5, 0, Math.PI * 2);
        ctx.fillStyle = sel ? '#f8fafc' : '#1e293b';
        ctx.fill();
        ctx.lineWidth = sel ? 3 : 2;
        ctx.strokeStyle = sel ? '#fbbf24' : '#94a3b8';
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('P' + i, p[0] + 11, p[1] - 9);
      });
    }

    function chaikinReport(prefix) {
      const levels = chaikinData();
      const last = levels[levels.length - 1];
      const n = cs.points.length;
      const expected = chaikinCount(n, cs.closed, cs.k);
      const hull = convexHull(cs.points);
      const inside = last.every((p) => insideHull(hull, p, 1e-7));
      let msg = (prefix ? prefix + ' ' : '') + 'k=' + cs.k + ', ratio ' + cs.ratio.toFixed(2) + ', ' +
        (cs.closed ? 'closed' : 'open') + ' polygon with ' + n + ' control points: ' + last.length + ' vertices ' +
        (cs.closed ? '(2^' + cs.k + ' x ' + n + ' = ' + expected + ')' : '(2^' + cs.k + ' x (' + n + ' - 2) + 2 = ' + expected + ')') +
        '. All inside the control hull: ' + (inside ? 'yes' : 'no') + '.';
      if (!cs.closed && cs.pin) {
        msg += ' Pinned open ends stay on the end points, so they differ from the B-spline near the ends.';
      } else if (Math.abs(cs.ratio - 0.25) < 1e-9 && n >= 3 && cs.k > 0) {
        const d = maxDistanceToPolyline(last, bsplineLimit(cs.points, cs.closed, 24));
        msg += ' Largest distance to the B-spline limit: ' + d.toFixed(2) + ' px.';
      } else if (Math.abs(cs.ratio - 0.25) >= 1e-9) {
        msg += ' The B-spline limit applies to ratio 0.25 only.';
      }
      cResult.textContent = msg;
    }

    function chaikinRefresh(prefix) {
      cK.out.textContent = String(cs.k);
      cRatio.out.textContent = cs.ratio.toFixed(2);
      cDel.disabled = cs.points.length <= 1;
      cAdd.disabled = cs.points.length >= MAX_POINTS;
      cs.selected = Math.max(0, Math.min(cs.points.length - 1, cs.selected));
      drawChaikin();
      chaikinReport(prefix);
    }

    function nearestPoint(pts, x, y) {
      let best = -1;
      let bd = HIT_RADIUS;
      pts.forEach((p, i) => {
        const d = Math.hypot(p[0] - x, p[1] - y);
        if (d <= bd) {
          bd = d;
          best = i;
        }
      });
      return best;
    }

    function logical(canvas, e, lw, lh) {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / (r.width || lw)) * lw, ((e.clientY - r.top) / (r.height || lh)) * lh];
    }

    function clampPoint(p) {
      p[0] = Math.max(8, Math.min(W2 - 8, p[0]));
      p[1] = Math.max(8, Math.min(H2 - 8, p[1]));
    }

    function addPoint(at) {
      if (cs.points.length >= MAX_POINTS) {
        chaikinRefresh('Point limit reached (' + MAX_POINTS + ').');
        return;
      }
      const n = cs.points.length;
      const i = cs.selected;
      let p;
      if (at) {
        p = at;
      } else if (n === 1) {
        p = [cs.points[0][0] + 60, cs.points[0][1] + 40];
      } else {
        const a = cs.points[i];
        const b = cs.points[(i + 1) % n];
        p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (i === n - 1 && !cs.closed) p = [a[0] + 40, a[1] + 30];
      }
      clampPoint(p);
      cs.points.splice(i + 1, 0, p);
      cs.selected = i + 1;
      chaikinRefresh('Added point P' + cs.selected + '.');
    }

    function removePoint() {
      if (cs.points.length <= 1) return;
      cs.points.splice(cs.selected, 1);
      chaikinRefresh('Removed a point.');
    }

    function setK(k) {
      cs.k = Math.max(0, Math.min(MAX_K2, k));
      cK.input.value = String(cs.k);
      chaikinRefresh();
    }

    function loadPreset(key) {
      const p = POLY_PRESETS[key];
      cs.points = p.points.map((q) => q.slice());
      cs.closed = p.closed;
      cClosed.input.checked = p.closed;
      cs.selected = 0;
      chaikinRefresh('Loaded ' + p.label + '.');
    }

    cK.input.addEventListener('input', () => setK(Number(cK.input.value)));
    cRatio.input.addEventListener('input', () => {
      cs.ratio = Number(cRatio.input.value);
      chaikinRefresh();
    });
    cPreset.sel.addEventListener('change', () => loadPreset(cPreset.sel.value));
    cClosed.input.addEventListener('change', () => {
      cs.closed = cClosed.input.checked;
      chaikinRefresh();
    });
    cPin.input.addEventListener('change', () => {
      cs.pin = cPin.input.checked;
      chaikinRefresh();
    });
    cAll.input.addEventListener('change', () => {
      cs.all = cAll.input.checked;
      chaikinRefresh();
    });
    cLimit.input.addEventListener('change', () => {
      cs.limit = cLimit.input.checked;
      chaikinRefresh();
    });
    cHull.input.addEventListener('change', () => {
      cs.hull = cHull.input.checked;
      chaikinRefresh();
    });
    cAdd.addEventListener('click', () => addPoint(null));
    cDel.addEventListener('click', removePoint);
    cReset.addEventListener('click', () => loadPreset(cPreset.sel.value));
    cForm.addEventListener('submit', (e) => e.preventDefault());

    c2.addEventListener('pointerdown', (e) => {
      const [x, y] = logical(c2, e, W2, H2);
      const hit = nearestPoint(cs.points, x, y);
      c2.focus();
      if (hit >= 0) {
        cs.selected = hit;
        cs.drag = true;
        if (c2.setPointerCapture) c2.setPointerCapture(e.pointerId);
        chaikinRefresh();
        e.preventDefault();
      }
    });
    c2.addEventListener('pointermove', (e) => {
      if (!cs.drag) return;
      const [x, y] = logical(c2, e, W2, H2);
      const p = cs.points[cs.selected];
      p[0] = x;
      p[1] = y;
      clampPoint(p);
      chaikinRefresh();
    });
    const endDrag = () => {
      cs.drag = false;
    };
    c2.addEventListener('pointerup', endDrag);
    c2.addEventListener('pointercancel', endDrag);
    c2.addEventListener('dblclick', (e) => {
      const [x, y] = logical(c2, e, W2, H2);
      if (nearestPoint(cs.points, x, y) < 0) addPoint([x, y]);
    });
    c2.addEventListener('keydown', (e) => {
      const k = e.key;
      const step = e.shiftKey ? 20 : 4;
      const p = cs.points[cs.selected];
      if (k === '[') cs.selected = (cs.selected - 1 + cs.points.length) % cs.points.length;
      else if (k === ']') cs.selected = (cs.selected + 1) % cs.points.length;
      else if (k === 'ArrowLeft') p[0] -= step;
      else if (k === 'ArrowRight') p[0] += step;
      else if (k === 'ArrowUp') p[1] -= step;
      else if (k === 'ArrowDown') p[1] += step;
      else if (k === 'a' || k === 'A') return (addPoint(null), e.preventDefault());
      else if (k === 'Delete' || k === 'Backspace') return (removePoint(), e.preventDefault());
      else if (k === 'c' || k === 'C') {
        cs.closed = !cs.closed;
        cClosed.input.checked = cs.closed;
      } else if (k === '+' || k === '=') return (setK(cs.k + 1), e.preventDefault());
      else if (k === '-' || k === '_') return (setK(cs.k - 1), e.preventDefault());
      else return;
      clampPoint(cs.points[cs.selected]);
      e.preventDefault();
      chaikinRefresh('Point P' + cs.selected + ' at ' + Math.round(cs.points[cs.selected][0]) + ', ' +
        Math.round(cs.points[cs.selected][1]) + '.');
    });

    // -------------------------------------------------- Doo-Sabin drawing

    const SCALE3 = 130;

    function screenOf(v) {
      const q = rotatePoint(v, ds.yaw, ds.pitch);
      return [W3 / 2 + q[0] * SCALE3, H3 / 2 - q[1] * SCALE3, q[2]];
    }

    function drawMeshLines(ctx, mesh, rgb, baseAlpha, width, dash) {
      const proj = mesh.vertices.map(screenOf);
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      meshEdges(mesh).forEach((ab) => {
        const a = proj[ab[0]];
        const b = proj[ab[1]];
        const depth = (a[2] + b[2]) / 2;
        const t = Math.max(0, Math.min(1, 0.5 + depth / 3.2));
        ctx.strokeStyle = 'rgba(' + rgb + ',' + (baseAlpha * (0.35 + 0.65 * t)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }

    function dooLevels() {
      return doosabinLevels(ds.mesh, ds.level);
    }

    function drawDoo() {
      const ctx = prepCanvas(c3, W3, H3);
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(0, 0, W3, H3);
      const levels = dooLevels();
      ctx.lineCap = 'round';
      drawMeshLines(ctx, levels[levels.length - 1], '56, 189, 248', 1, ds.level === 0 ? 2.2 : 1.4, null);
      if (ds.cage && ds.level > 0) drawMeshLines(ctx, ds.mesh, '148, 163, 184', 0.9, 1.4, [5, 5]);
      ds.mesh.vertices.forEach((v, i) => {
        const s = screenOf(v);
        const sel = i === ds.selected;
        ctx.beginPath();
        ctx.arc(s[0], s[1], sel ? 7 : 4, 0, Math.PI * 2);
        ctx.fillStyle = sel ? '#f8fafc' : '#fbbf24';
        ctx.fill();
        if (sel) {
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#fbbf24';
          ctx.stroke();
        }
      });
    }

    function dooReport(prefix) {
      const levels = dooLevels();
      const m = levels[levels.length - 1];
      const cage = meshStats(ds.mesh);
      const s = meshStats(m);
      const p = dooSabinCounts(cage, ds.level);
      const ok = p.V === s.V && p.E === s.E && p.F === s.F;
      const v = ds.mesh.vertices[ds.selected];
      dResult.textContent = (prefix ? prefix + ' ' : '') + 'Level ' + ds.level + ': ' + s.V + ' vertices, ' + s.E +
        ' edges, ' + s.F + ' faces. Euler V - E + F = ' + s.euler + ' (cage ' + cage.euler + '). ' +
        'Rule check V=2E, E=4E, F=F+E+V from the cage: ' + (ok ? 'matches' : 'MISMATCH') + '. Selected cage vertex ' +
        ds.selected + ' at ' + v.map((c) => c.toFixed(2)).join(', ') + '.';
    }

    function dooRefresh(prefix) {
      dLevel.out.textContent = String(ds.level);
      drawDoo();
      dooReport(prefix);
    }

    function setLevel(l) {
      ds.level = Math.max(0, Math.min(MAX_K3, l));
      dLevel.input.value = String(ds.level);
      dooRefresh();
    }

    function loadMesh(key) {
      ds.preset = key;
      ds.mesh = cloneMesh(MESH_PRESETS[key]);
      ds.selected = 0;
      dooRefresh('Loaded ' + MESH_PRESETS[key].label + '.');
    }

    function moveSelected(dx, dy, dz) {
      const v = ds.mesh.vertices[ds.selected];
      v[0] = Math.max(-2, Math.min(2, v[0] + dx));
      v[1] = Math.max(-2, Math.min(2, v[1] + dy));
      v[2] = Math.max(-2, Math.min(2, v[2] + dz));
    }

    function spinStep() {
      ds.raf = 0;
      if (!ds.spin) return;
      ds.yaw += 0.012;
      drawDoo();
      ds.raf = global.requestAnimationFrame(spinStep);
    }

    dLevel.input.addEventListener('input', () => setLevel(Number(dLevel.input.value)));
    dPreset.sel.addEventListener('change', () => loadMesh(dPreset.sel.value));
    dCage.input.addEventListener('change', () => {
      ds.cage = dCage.input.checked;
      dooRefresh();
    });
    dSpin.input.addEventListener('change', () => {
      ds.spin = dSpin.input.checked && !reduce;
      if (ds.spin && !ds.raf) ds.raf = global.requestAnimationFrame(spinStep);
      dResult.textContent = ds.spin ? 'Auto-rotate on.' : 'Auto-rotate off.';
    });
    dReset.addEventListener('click', () => loadMesh(dPreset.sel.value));
    dForm.addEventListener('submit', (e) => e.preventDefault());

    c3.addEventListener('pointerdown', (e) => {
      const [x, y] = logical(c3, e, W3, H3);
      c3.focus();
      let best = -1;
      let bd = HIT_RADIUS;
      ds.mesh.vertices.forEach((v, i) => {
        const s = screenOf(v);
        const d = Math.hypot(s[0] - x, s[1] - y);
        if (d <= bd) {
          bd = d;
          best = i;
        }
      });
      if (c3.setPointerCapture) c3.setPointerCapture(e.pointerId);
      if (best >= 0) {
        ds.selected = best;
        ds.drag = { mode: 'vertex', x: x, y: y };
        dooRefresh();
      } else {
        ds.drag = { mode: 'rotate', x: x, y: y };
      }
      e.preventDefault();
    });
    c3.addEventListener('pointermove', (e) => {
      if (!ds.drag) return;
      const [x, y] = logical(c3, e, W3, H3);
      const dx = x - ds.drag.x;
      const dy = y - ds.drag.y;
      ds.drag.x = x;
      ds.drag.y = y;
      if (ds.drag.mode === 'rotate') {
        ds.yaw += dx * 0.01;
        ds.pitch = Math.max(-1.5, Math.min(1.5, ds.pitch + dy * 0.01));
      } else {
        const w = unrotatePoint([dx / SCALE3, -dy / SCALE3, 0], ds.yaw, ds.pitch);
        moveSelected(w[0], w[1], w[2]);
      }
      dooRefresh();
    });
    const endDrag3 = () => {
      ds.drag = null;
    };
    c3.addEventListener('pointerup', endDrag3);
    c3.addEventListener('pointercancel', endDrag3);
    c3.addEventListener('keydown', (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const n = ds.mesh.vertices.length;
      const st = e.shiftKey ? 0.3 : 0.1;
      if (k === 'ArrowLeft') ds.yaw -= 0.12;
      else if (k === 'ArrowRight') ds.yaw += 0.12;
      else if (k === 'ArrowUp') ds.pitch = Math.max(-1.5, ds.pitch - 0.12);
      else if (k === 'ArrowDown') ds.pitch = Math.min(1.5, ds.pitch + 0.12);
      else if (k === '[') ds.selected = (ds.selected - 1 + n) % n;
      else if (k === ']') ds.selected = (ds.selected + 1) % n;
      else if (k === 'a') moveSelected(-st, 0, 0);
      else if (k === 'd') moveSelected(st, 0, 0);
      else if (k === 'w') moveSelected(0, st, 0);
      else if (k === 's') moveSelected(0, -st, 0);
      else if (k === 'q') moveSelected(0, 0, -st);
      else if (k === 'e') moveSelected(0, 0, st);
      else if (k === '+' || k === '=') return (setLevel(ds.level + 1), e.preventDefault());
      else if (k === '-' || k === '_') return (setLevel(ds.level - 1), e.preventDefault());
      else return;
      e.preventDefault();
      dooRefresh();
    });

    let resizeTimer = 0;
    const onResize = () => {
      global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(() => {
        drawChaikin();
        drawDoo();
      }, 60);
    };
    global.addEventListener('resize', onResize);

    chaikinRefresh('Ready.');
    dooRefresh('Ready.');

    return {
      chaikin: cs,
      doosabin: ds,
      setK: setK,
      setLevel: setLevel,
      addPoint: addPoint,
      removePoint: removePoint,
      redraw: function () {
        drawChaikin();
        drawDoo();
      },
      destroy: function () {
        ds.spin = false;
        if (ds.raf) global.cancelAnimationFrame(ds.raf);
        global.removeEventListener('resize', onResize);
      }
    };
  }

  const API = {
    MAX_RATIO, MESH_PRESETS, POLY_PRESETS,
    chaikinStep, chaikinLevels, chaikinCount, bsplineLimit, convexHull, insideHull, maxDistanceToPolyline,
    validateMesh, meshStats, dooSabinCounts, doosabinStep, doosabinLevels, meshEdges, cloneMesh,
    rotatePoint, unrotatePoint, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.ChaikinDooSabinLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
