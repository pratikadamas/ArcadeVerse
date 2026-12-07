/**
 * svg-path-flattener.js
 * Deterministic SVG path data (`d` attribute) parser and adaptive Bezier flattener.
 * - Tokenizer/parser for M m L l H h V v C c S s Q q T t A a Z z with implicit
 *   repeated commands, compact numbers (".5.5", "1e-3", "-.5") and arc flags.
 * - Errors carry the zero-based character position of the problem.
 * - Normalisation to absolute M/L/C/Q/Z (H/V -> L, S -> C, T -> Q, A -> C).
 * - De Casteljau adaptive subdivision with an explicit flatness tolerance.
 *   Flatness test: the control points lie within `tolerance` of the chord
 *   segment. The curve lies in the convex hull of its control points and the
 *   distance to a segment is convex, so the polyline is never farther than
 *   `tolerance` from the true curve (verified by the unit tests).
 * Pure Vanilla JS / CSS3, no external libs, runs in node and browsers.
 */

'use strict';

const ARG_COUNT = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const MAX_DEPTH = 18;

class PathSyntaxError extends Error {
  constructor(message, position) {
    super(message + ' at position ' + position);
    this.name = 'PathSyntaxError';
    this.reason = message;
    this.position = position;
  }
}

/* ---------- Tokenizer / parser ---------- */

const isDigit = c => c >= '0' && c <= '9';
const isSpace = c => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

function readNumber(src, i) {
  const start = i;
  if (src[i] === '+' || src[i] === '-') i++;
  let digits = 0;
  while (i < src.length && isDigit(src[i])) { i++; digits++; }
  if (src[i] === '.') {
    i++;
    while (i < src.length && isDigit(src[i])) { i++; digits++; }
  }
  if (!digits) throw new PathSyntaxError('Expected a number', start);
  if (src[i] === 'e' || src[i] === 'E') {
    let j = i + 1;
    if (src[j] === '+' || src[j] === '-') j++;
    if (!isDigit(src[j] || '')) throw new PathSyntaxError('Malformed exponent', i);
    while (j < src.length && isDigit(src[j])) j++;
    i = j;
  }
  const value = Number(src.slice(start, i));
  if (!Number.isFinite(value)) throw new PathSyntaxError('Number out of range', start);
  return { value, end: i };
}

/** Skip whitespace and at most one comma. Returns the new index. */
function skipSeparators(src, i) {
  while (i < src.length && isSpace(src[i])) i++;
  if (src[i] === ',') {
    i++;
    while (i < src.length && isSpace(src[i])) i++;
  }
  return i;
}

/**
 * Parse path data. Never throws: returns { commands, error } where commands are
 * the fully valid commands read before the first error (SVG error handling),
 * each { cmd, args, index }, with implicit repeats expanded and M/m repeats
 * turned into L/l.
 */
function parsePathData(d) {
  const src = String(d);
  const commands = [];
  let i = 0;
  let error = null;
  try {
    while (i < src.length && isSpace(src[i])) i++;
    if (i >= src.length) return { commands, error: null };
    if (src[i] !== 'M' && src[i] !== 'm') throw new PathSyntaxError('Path data must start with M or m', i);

    while (i < src.length) {
      while (i < src.length && isSpace(src[i])) i++;
      if (i >= src.length) break;
      let cmd = src[i];
      const upper = cmd.toUpperCase();
      if (!Object.prototype.hasOwnProperty.call(ARG_COUNT, upper)) {
        throw new PathSyntaxError(isDigit(cmd) || cmd === '.' || cmd === '-' || cmd === '+'
          ? 'Unexpected number, the previous command takes no more arguments'
          : 'Unknown command "' + cmd + '"', i);
      }
      const cmdIndex = i;
      const startsRelative = cmd === 'm';
      i++;
      const need = ARG_COUNT[upper];
      if (need === 0) {
        commands.push({ cmd, args: [], index: cmdIndex });
        continue;
      }
      let first = true;
      for (;;) {
        i = first ? skipLeading(src, i) : i;
        const args = [];
        const groupStart = i;
        for (let k = 0; k < need; k++) {
          if (k > 0) i = skipSeparators(src, i);
          if (upper === 'A' && (k === 3 || k === 4)) {
            if (src[i] !== '0' && src[i] !== '1') throw new PathSyntaxError('Arc flag must be 0 or 1', i);
            args.push(Number(src[i]));
            i++;
          } else {
            if (i >= src.length) throw new PathSyntaxError('Unexpected end of path data, expected ' + (need - k) + ' more number(s) for "' + cmd + '"', i);
            const n = readNumber(src, i);
            args.push(n.value);
            i = n.end;
          }
        }
        if (upper === 'A' && (args[0] < 0 || args[1] < 0)) {
          // Negative radii are legal; the spec takes the absolute value.
          args[0] = Math.abs(args[0]);
          args[1] = Math.abs(args[1]);
        }
        commands.push({ cmd, args, index: first ? cmdIndex : groupStart });
        first = false;
        // implicit repetition: M becomes L, m becomes l
        if (upper === 'M') cmd = startsRelative ? 'l' : 'L';
        const save = i;
        i = skipSeparators(src, i);
        if (i < src.length && (isDigit(src[i]) || src[i] === '.' || src[i] === '-' || src[i] === '+')) continue;
        if (i < src.length && src[i] === ',') throw new PathSyntaxError('Unexpected comma', i);
        i = save;
        break;
      }
    }
  } catch (e) {
    if (!(e instanceof PathSyntaxError)) throw e;
    error = { message: e.message, reason: e.reason, position: e.position };
  }
  return { commands, error };
}

function skipLeading(src, i) {
  while (i < src.length && isSpace(src[i])) i++;
  if (src[i] === ',') throw new PathSyntaxError('Unexpected comma', i);
  return i;
}

/* ---------- Normalisation to absolute M/L/C/Q/Z ---------- */

const deg2rad = Math.PI / 180;

/** Convert one SVG elliptical arc into cubic Bezier segments (spec appendix F.6). */
function arcToCubics(x1, y1, rx, ry, phiDeg, large, sweep, x2, y2) {
  if (x1 === x2 && y1 === y2) return [];
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (rx === 0 || ry === 0) return [{ type: 'L', x: x2, y: y2 }];
  const phi = phiDeg * deg2rad;
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cosP * dx + sinP * dy;
  const y1p = -sinP * dx + cosP * dy;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = rx2 * ry2 - rx2 * y1p * y1p - ry2 * x1p * x1p;
  const den = rx2 * y1p * y1p + ry2 * x1p * x1p;
  let coef = den === 0 ? 0 : Math.sqrt(Math.max(0, num / den));
  if (!!large === !!sweep) coef = -coef;
  const cxp = coef * (rx * y1p / ry);
  const cyp = coef * (-ry * x1p / rx);
  const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
  const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;
  const angle = (ux, uy, vx, vy) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let delta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9));
  const step = delta / n;
  const k = (4 / 3) * Math.tan(step / 4);
  const out = [];
  let a = theta1;
  const pt = (ang) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return { c, s, x: cx + rx * c * cosP - ry * s * sinP, y: cy + rx * c * sinP + ry * s * cosP };
  };
  let p = pt(a);
  for (let i = 0; i < n; i++) {
    a += step;
    const q = i === n - 1 ? { x: x2, y: y2, c: Math.cos(a), s: Math.sin(a) } : pt(a);
    const d1x = -rx * p.s * cosP - ry * p.c * sinP;
    const d1y = -rx * p.s * sinP + ry * p.c * cosP;
    const d2x = -rx * q.s * cosP - ry * q.c * sinP;
    const d2y = -rx * q.s * sinP + ry * q.c * cosP;
    out.push({
      type: 'C',
      x1: p.x + k * d1x, y1: p.y + k * d1y,
      x2: q.x - k * d2x, y2: q.y - k * d2y,
      x: q.x, y: q.y
    });
    p = q;
  }
  return out;
}

/**
 * Convert parsed commands to absolute segments of type M, L, C, Q, Z.
 * Returns an array of { type, ... } with explicit coordinates.
 */
function toAbsoluteSegments(commands) {
  const segs = [];
  let cx = 0, cy = 0, sx = 0, sy = 0;
  let lastCubic = null; // second control point of previous C/S
  let lastQuad = null;  // control point of previous Q/T
  for (const { cmd, args } of commands) {
    const rel = cmd === cmd.toLowerCase();
    const T = cmd.toUpperCase();
    const ox = rel ? cx : 0;
    const oy = rel ? cy : 0;
    let nextCubic = null, nextQuad = null;
    switch (T) {
      case 'M': {
        cx = args[0] + ox; cy = args[1] + oy; sx = cx; sy = cy;
        segs.push({ type: 'M', x: cx, y: cy });
        break;
      }
      case 'L': cx = args[0] + ox; cy = args[1] + oy; segs.push({ type: 'L', x: cx, y: cy }); break;
      case 'H': cx = args[0] + ox; segs.push({ type: 'L', x: cx, y: cy }); break;
      case 'V': cy = args[0] + oy; segs.push({ type: 'L', x: cx, y: cy }); break;
      case 'C': {
        const s = { type: 'C', x1: args[0] + ox, y1: args[1] + oy, x2: args[2] + ox, y2: args[3] + oy, x: args[4] + ox, y: args[5] + oy };
        segs.push(s); nextCubic = [s.x2, s.y2]; cx = s.x; cy = s.y;
        break;
      }
      case 'S': {
        const r = lastCubic ? [2 * cx - lastCubic[0], 2 * cy - lastCubic[1]] : [cx, cy];
        const s = { type: 'C', x1: r[0], y1: r[1], x2: args[0] + ox, y2: args[1] + oy, x: args[2] + ox, y: args[3] + oy };
        segs.push(s); nextCubic = [s.x2, s.y2]; cx = s.x; cy = s.y;
        break;
      }
      case 'Q': {
        const s = { type: 'Q', x1: args[0] + ox, y1: args[1] + oy, x: args[2] + ox, y: args[3] + oy };
        segs.push(s); nextQuad = [s.x1, s.y1]; cx = s.x; cy = s.y;
        break;
      }
      case 'T': {
        const r = lastQuad ? [2 * cx - lastQuad[0], 2 * cy - lastQuad[1]] : [cx, cy];
        const s = { type: 'Q', x1: r[0], y1: r[1], x: args[0] + ox, y: args[1] + oy };
        segs.push(s); nextQuad = [s.x1, s.y1]; cx = s.x; cy = s.y;
        break;
      }
      case 'A': {
        const ex = args[5] + ox, ey = args[6] + oy;
        const parts = arcToCubics(cx, cy, args[0], args[1], args[2], args[3], args[4], ex, ey);
        parts.forEach(p => segs.push(p));
        cx = ex; cy = ey;
        break;
      }
      case 'Z': segs.push({ type: 'Z' }); cx = sx; cy = sy; break;
    }
    lastCubic = nextCubic;
    lastQuad = nextQuad;
  }
  return segs;
}

/* ---------- Flattening ---------- */

/** Distance from point (px,py) to the segment (ax,ay)-(bx,by). */
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function lerp(a, b, t) { return a + (b - a) * t; }

/**
 * Adaptive flattening of a cubic with de Casteljau subdivision at t = 0.5.
 * Appends interior and end points (not the start point) to `out`.
 */
function flattenCubic(p0, p1, p2, p3, tolerance, out, depth = 0) {
  const d1 = distToSegment(p1[0], p1[1], p0[0], p0[1], p3[0], p3[1]);
  const d2 = distToSegment(p2[0], p2[1], p0[0], p0[1], p3[0], p3[1]);
  if (Math.max(d1, d2) <= tolerance || depth >= MAX_DEPTH) {
    out.push([p3[0], p3[1]]);
    return out;
  }
  const a = [lerp(p0[0], p1[0], 0.5), lerp(p0[1], p1[1], 0.5)];
  const b = [lerp(p1[0], p2[0], 0.5), lerp(p1[1], p2[1], 0.5)];
  const c = [lerp(p2[0], p3[0], 0.5), lerp(p2[1], p3[1], 0.5)];
  const ab = [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5)];
  const bc = [lerp(b[0], c[0], 0.5), lerp(b[1], c[1], 0.5)];
  const m = [lerp(ab[0], bc[0], 0.5), lerp(ab[1], bc[1], 0.5)];
  flattenCubic(p0, a, ab, m, tolerance, out, depth + 1);
  flattenCubic(m, bc, c, p3, tolerance, out, depth + 1);
  return out;
}

function flattenQuad(p0, p1, p2, tolerance, out, depth = 0) {
  const d = distToSegment(p1[0], p1[1], p0[0], p0[1], p2[0], p2[1]);
  if (d <= tolerance || depth >= MAX_DEPTH) {
    out.push([p2[0], p2[1]]);
    return out;
  }
  const a = [lerp(p0[0], p1[0], 0.5), lerp(p0[1], p1[1], 0.5)];
  const b = [lerp(p1[0], p2[0], 0.5), lerp(p1[1], p2[1], 0.5)];
  const m = [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5)];
  flattenQuad(p0, a, m, tolerance, out, depth + 1);
  flattenQuad(m, b, p2, tolerance, out, depth + 1);
  return out;
}

function validateTolerance(tolerance) {
  if (!(typeof tolerance === 'number') || !Number.isFinite(tolerance) || tolerance <= 0) {
    throw new RangeError('tolerance must be a positive finite number');
  }
}

/** Flatten absolute segments into subpaths: [{ points: [[x,y]...], closed }]. */
function flattenSegments(segs, tolerance) {
  validateTolerance(tolerance);
  const subpaths = [];
  let cur = null;
  let cx = 0, cy = 0, sx = 0, sy = 0;
  const begin = (x, y) => {
    cur = { points: [[x, y]], closed: false };
    subpaths.push(cur);
  };
  for (const s of segs) {
    if (s.type === 'M') {
      cx = sx = s.x; cy = sy = s.y;
      begin(cx, cy);
      continue;
    }
    if (s.type === 'Z') {
      if (cur) cur.closed = true;
      cx = sx; cy = sy;
      cur = null;
      continue;
    }
    if (!cur) begin(cx, cy); // drawing after Z starts a new subpath at the start point
    if (s.type === 'L') cur.points.push([s.x, s.y]);
    else if (s.type === 'C') flattenCubic([cx, cy], [s.x1, s.y1], [s.x2, s.y2], [s.x, s.y], tolerance, cur.points);
    else if (s.type === 'Q') flattenQuad([cx, cy], [s.x1, s.y1], [s.x, s.y], tolerance, cur.points);
    cx = s.x; cy = s.y;
  }
  return subpaths;
}

/**
 * Parse and flatten in one step.
 * Returns { subpaths, error, vertexCount, segmentCount, commands }.
 * On a syntax error the valid prefix is still flattened and `error` is set.
 */
function flattenPath(d, tolerance = 0.5) {
  validateTolerance(tolerance);
  const parsed = parsePathData(d);
  const segs = toAbsoluteSegments(parsed.commands);
  const subpaths = flattenSegments(segs, tolerance);
  let vertexCount = 0;
  let segmentCount = 0;
  subpaths.forEach(sp => {
    vertexCount += sp.points.length;
    segmentCount += Math.max(0, sp.points.length - 1) + (sp.closed && sp.points.length > 1 ? 1 : 0);
  });
  return { subpaths, error: parsed.error, vertexCount, segmentCount, commands: parsed.commands };
}

/* ---------- Verification helpers (also used by the unit tests) ---------- */

function cubicPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
  return [w0 * p0[0] + w1 * p1[0] + w2 * p2[0] + w3 * p3[0], w0 * p0[1] + w1 * p1[1] + w2 * p2[1] + w3 * p3[1]];
}

function quadPoint(p0, p1, p2, t) {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
}

function distanceToPolyline(pt, points) {
  if (points.length === 1) return Math.hypot(pt[0] - points[0][0], pt[1] - points[0][1]);
  let best = Infinity;
  for (let i = 0; i + 1 < points.length; i++) {
    const d = distToSegment(pt[0], pt[1], points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

/** Largest distance from `samples` points of the true curve to the polyline. */
function maxDeviation(pointAt, points, samples = 2000) {
  let worst = 0;
  for (let i = 0; i <= samples; i++) {
    const d = distanceToPolyline(pointAt(i / samples), points);
    if (d > worst) worst = d;
  }
  return worst;
}

/* ---------- UI ---------- */

const SAMPLES = [
  { name: 'Heart', d: 'M 200 330 C 40 220, 40 90, 130 70 C 170 62, 195 85, 200 110 C 205 85, 230 62, 270 70 C 360 90, 360 220, 200 330 Z' },
  { name: 'Wave', d: 'M 20 200 q 45 -120 90 0 t 90 0 t 90 0 t 90 0' },
  { name: 'Arcs', d: 'M 60 200 a 90 60 0 1 1 280 0 a 90 60 0 0 1 -280 0 z M 200 140 a 20 20 0 1 0 0.1 0' },
  { name: 'Smooth', d: 'M 30 300 C 80 40, 150 40, 200 200 S 320 360, 370 100' },
  { name: 'Compact', d: 'M10 10h100v.5.5l-50 80zm150 0c50-30 80 40 .5 90' }
];

class SvgPathFlattener {
  constructor(containerId = 'svg-path-flattener') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._build();
    this.setPath(SAMPLES[0].d);
    this.refresh();
  }

  _el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  _field(labelText, control, id, hintId) {
    const wrap = this._el('div', 'spf-field');
    const label = this._el('label', 'spf-label', labelText);
    control.id = id;
    label.htmlFor = id;
    wrap.append(label, control);
    return wrap;
  }

  _build() {
    const root = this._container;
    root.classList.add('spf-root');
    root.textContent = '';
    const id = n => root.id + '-' + n;

    root.append(this._el('h2', 'spf-title', 'SVG Path Flattener'));

    this._pathEl = this._el('textarea', 'spf-input spf-mono');
    this._pathEl.rows = 4;
    this._pathEl.spellcheck = false;
    this._pathEl.setAttribute('autocomplete', 'off');
    root.append(this._field('Path data (d attribute)', this._pathEl, id('path')));

    const sampleRow = this._el('div', 'spf-actions');
    sampleRow.setAttribute('role', 'group');
    sampleRow.setAttribute('aria-label', 'Sample paths');
    SAMPLES.forEach(s => {
      const b = this._el('button', 'spf-btn spf-btn-quiet', s.name);
      b.type = 'button';
      b.addEventListener('click', () => { this.setPath(s.d); this.refresh(); });
      sampleRow.append(b);
    });
    root.append(sampleRow);

    this._tolEl = this._el('input', 'spf-range');
    this._tolEl.type = 'range';
    this._tolEl.min = '0.05';
    this._tolEl.max = '20';
    this._tolEl.step = '0.05';
    this._tolEl.value = '2';
    const tolField = this._field('Flatness tolerance', this._tolEl, id('tol'));
    this._tolOut = this._el('output', 'spf-tol-out', '2.00');
    this._tolOut.htmlFor = id('tol');
    tolField.querySelector('label').append(' ', this._tolOut, ' units');
    root.append(tolField);

    this._vertEl = this._el('input', 'spf-check');
    this._vertEl.type = 'checkbox';
    this._vertEl.checked = true;
    const vWrap = this._el('div', 'spf-check-row');
    const vLabel = this._el('label', 'spf-label', 'Show vertices');
    this._vertEl.id = id('verts');
    vLabel.htmlFor = this._vertEl.id;
    vWrap.append(this._vertEl, vLabel);
    root.append(vWrap);

    this._statusEl = this._el('div', 'spf-status');
    this._statusEl.setAttribute('role', 'status');
    this._statusEl.setAttribute('aria-live', 'polite');
    this._statusTitle = this._el('strong', 'spf-status-title');
    this._statusReason = this._el('span', 'spf-status-reason');
    this._statusEl.append(this._statusTitle, this._statusReason);
    root.append(this._statusEl);

    this._canvas = this._el('canvas', 'spf-canvas');
    this._canvas.width = 640;
    this._canvas.height = 420;
    this._canvas.setAttribute('role', 'img');
    root.append(this._canvas);

    root.append(this._el('h3', 'spf-sub', 'Flattened polyline points'));
    this._outEl = this._el('textarea', 'spf-input spf-mono');
    this._outEl.rows = 5;
    this._outEl.readOnly = true;
    this._outEl.setAttribute('aria-label', 'Flattened polyline points');
    root.append(this._outEl);

    this._pathEl.addEventListener('input', () => this.refresh());
    this._tolEl.addEventListener('input', () => this.refresh());
    this._vertEl.addEventListener('change', () => this.refresh());
  }

  setPath(d) { this._pathEl.value = d; }

  refresh() {
    const tol = Number(this._tolEl.value);
    this._tolOut.textContent = tol.toFixed(2);
    const res = flattenPath(this._pathEl.value, tol);
    const empty = res.vertexCount === 0;
    if (res.error) {
      this._statusEl.className = 'spf-status spf-status-error';
      this._statusTitle.textContent = 'Invalid path';
      const p = res.error.position;
      this._statusReason.textContent = res.error.reason + ' (character ' + (p + 1) + ' near "' + this._pathEl.value.slice(p, p + 12) + '").'
        + (empty ? '' : ' Showing the valid part: ' + res.vertexCount + ' vertices.');
    } else if (empty) {
      this._statusEl.className = 'spf-status spf-status-idle';
      this._statusTitle.textContent = 'No path';
      this._statusReason.textContent = 'Enter path data starting with M.';
    } else {
      this._statusEl.className = 'spf-status spf-status-ok';
      this._statusTitle.textContent = 'Flattened';
      this._statusReason.textContent = res.vertexCount + ' vertices, ' + res.segmentCount + ' line segments at tolerance ' + tol.toFixed(2) + '.';
    }
    this._outEl.value = res.subpaths.map((sp, i) =>
      'subpath ' + (i + 1) + (sp.closed ? ' (closed)' : '') + ': '
      + sp.points.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ')).join('\n');
    this._canvas.setAttribute('aria-label', empty
      ? 'Empty preview'
      : 'Flattened path preview with ' + res.vertexCount + ' vertices and ' + res.segmentCount + ' segments');
    this._draw(res, tol);
    return res;
  }

  _draw(res, tol) {
    const cv = this._canvas;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(this._container) : null;
    const col = (name, fallback) => (cs && cs.getPropertyValue(name).trim()) || fallback;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = col('--spf-panel', '#111a27');
    ctx.fillRect(0, 0, cv.width, cv.height);
    const all = [];
    res.subpaths.forEach(sp => sp.points.forEach(p => all.push(p)));
    if (!all.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    all.forEach(p => {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    });
    const pad = 24;
    const w = Math.max(maxX - minX, 1e-6), h = Math.max(maxY - minY, 1e-6);
    const scale = Math.min((cv.width - 2 * pad) / w, (cv.height - 2 * pad) / h);
    const ox = (cv.width - w * scale) / 2 - minX * scale;
    const oy = (cv.height - h * scale) / 2 - minY * scale;
    const X = p => p[0] * scale + ox;
    const Y = p => p[1] * scale + oy;

    // faint reference: same path flattened at a very fine tolerance
    const ref = flattenPath(this._pathEl.value, Math.min(0.02, tol));
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.strokeStyle = col('--spf-line', '#334155');
    ref.subpaths.forEach(sp => {
      ctx.beginPath();
      sp.points.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))));
      if (sp.closed) ctx.closePath();
      ctx.stroke();
    });

    ctx.lineWidth = 2;
    ctx.strokeStyle = col('--spf-accent', '#38bdf8');
    ctx.lineJoin = 'round';
    res.subpaths.forEach(sp => {
      ctx.beginPath();
      sp.points.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))));
      if (sp.closed) ctx.closePath();
      ctx.stroke();
    });

    if (this._vertEl.checked) {
      ctx.fillStyle = col('--spf-warn', '#fbbf24');
      res.subpaths.forEach(sp => sp.points.forEach(p => {
        ctx.beginPath();
        ctx.arc(X(p), Y(p), 3, 0, Math.PI * 2);
        ctx.fill();
      }));
    }
  }
}

const api = {
  PathSyntaxError, parsePathData, toAbsoluteSegments, arcToCubics, flattenCubic, flattenQuad,
  flattenSegments, flattenPath, cubicPoint, quadPoint, distToSegment, distanceToPolyline,
  maxDeviation, SvgPathFlattener
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') {
  window.SvgPathFlattener = SvgPathFlattener;
  window.SvgPath = api;
}
