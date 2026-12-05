/**
 * SAT and GJK-EPA Collision Lab
 * 2D convex polygons: Separating Axis Theorem, GJK with Minkowski difference
 * simplex evolution, EPA penetration solver and a reference/incident face
 * clipping contact manifold. ArcadeVerse - Pure Vanilla JavaScript, no libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   geometry   - vectors, convex polygon validation, transforms, hull
 *   satQuery   - SAT axis list, penetration depth, MTV
 *   gjk / epa  - Minkowski difference support function, simplex, polytope
 *   contactManifold - Sutherland-Hodgman style clipping, up to two points
 *   mount      - canvases, controls, keyboard, aria-live log
 *
 * Conventions
 *   Polygons are arrays of {x, y} in counter-clockwise order (y up in the math,
 *   the canvas simply draws them as given). The collision normal always points
 *   from A toward B, and the MTV is normal * depth: translating B by the MTV
 *   (or A by minus the MTV) separates the shapes.
 *
 * Epsilon policy
 *   EPS (1e-9) is the single geometric tolerance. Shapes whose signed gap is
 *   within EPS of zero are TOUCHING and are reported as colliding with depth 0.
 *   SAT, GJK and EPA all use that same rule, so they agree except for pairs whose
 *   true gap is within about 1e-9 of zero, where floating point decides; the
 *   test suite skips pairs inside a 1e-6 band around touching for that reason.
 */

(function (global) {
  'use strict';

  const EPS = 1e-9;
  const GJK_MAX_ITER = 64;
  const EPA_MAX_ITER = 64;
  const EPA_TOL = 1e-10;
  const MIN_EDGE = 1e-7;

  // ------------------------------------------------------------- vectors

  const V = {
    add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y }),
    sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y }),
    scale: (a, s) => ({ x: a.x * s, y: a.y * s }),
    neg: (a) => ({ x: -a.x, y: -a.y }),
    dot: (a, b) => a.x * b.x + a.y * b.y,
    cross: (a, b) => a.x * b.y - a.y * b.x,
    len2: (a) => a.x * a.x + a.y * a.y,
    len: (a) => Math.sqrt(a.x * a.x + a.y * a.y),
    perp: (a) => ({ x: -a.y, y: a.x }),
    norm: (a) => {
      const l = Math.sqrt(a.x * a.x + a.y * a.y);
      return l > 0 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
    },
    dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  };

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

  // ------------------------------------------------------------ polygons

  function signedArea(poly) {
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      s += a.x * b.y - b.x * a.y;
    }
    return s / 2;
  }

  function centroid(poly) {
    const a2 = signedArea(poly) * 2;
    if (Math.abs(a2) < EPS) {
      const m = poly.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
      return { x: m.x / poly.length, y: m.y / poly.length };
    }
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const f = a.x * b.y - b.x * a.y;
      cx += (a.x + b.x) * f;
      cy += (a.y + b.y) * f;
    }
    return { x: cx / (3 * a2), y: cy / (3 * a2) };
  }

  /**
   * Convexity check for a counter-clockwise polygon: no reflex turns, no
   * zero-length edges, positive area and exactly one full revolution of
   * turning (which rejects star shapes such as a pentagram).
   */
  function isConvex(poly) {
    const n = poly.length;
    if (n < 3) return false;
    if (signedArea(poly) <= EPS) return false;
    let turning = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const c = poly[(i + 2) % n];
      const e1 = V.sub(b, a);
      const e2 = V.sub(c, b);
      const l1 = V.len(e1);
      const l2 = V.len(e2);
      if (l1 < MIN_EDGE || l2 < MIN_EDGE) return false;
      const cr = V.cross(e1, e2) / (l1 * l2);
      if (cr < -1e-9) return false;
      turning += Math.atan2(V.cross(e1, e2), V.dot(e1, e2));
    }
    return Math.abs(turning - 2 * Math.PI) < 1e-6;
  }

  /** Validates input, reverses clockwise input, throws on non-convex shapes. */
  function makePolygon(points) {
    if (!Array.isArray(points) || points.length < 3) throw new RangeError('a polygon needs at least 3 vertices');
    let poly = points.map((p) => {
      const x = Number(p.x);
      const y = Number(p.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError('vertex coordinates must be finite');
      return { x: x, y: y };
    });
    if (signedArea(poly) < 0) poly = poly.slice().reverse();
    if (!isConvex(poly)) throw new RangeError('polygon is not convex');
    return poly;
  }

  function regularPolygon(n, radius, rotation) {
    const pts = [];
    const r0 = rotation || 0;
    for (let i = 0; i < n; i++) {
      const t = r0 + (i * 2 * Math.PI) / n;
      pts.push({ x: radius * Math.cos(t), y: radius * Math.sin(t) });
    }
    return makePolygon(pts);
  }

  function rectangle(w, h) {
    return makePolygon([
      { x: -w / 2, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }, { x: -w / 2, y: h / 2 }
    ]);
  }

  function transformPolygon(local, x, y, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return local.map((p) => ({ x: x + c * p.x - s * p.y, y: y + s * p.x + c * p.y }));
  }

  /** Outward unit normal of edge i (counter-clockwise polygon). */
  function edgeNormal(poly, i) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    return V.norm({ x: b.y - a.y, y: -(b.x - a.x) });
  }

  function supportPoint(poly, dir) {
    let best = poly[0];
    let bv = V.dot(poly[0], dir);
    for (let i = 1; i < poly.length; i++) {
      const v = V.dot(poly[i], dir);
      if (v > bv) {
        bv = v;
        best = poly[i];
      }
    }
    return best;
  }

  /** Random convex polygon centred on its centroid, 3..8 vertices unless n is given. */
  function randomConvexPolygon(rand, n, size) {
    const count = n || 3 + Math.floor(rand() * 6);
    const base = size || 30 + rand() * 40;
    for (let attempt = 0; attempt < 50; attempt++) {
      const start = rand() * Math.PI * 2;
      const step = (Math.PI * 2) / count;
      const rx = base * (0.6 + rand() * 0.8);
      const ry = base * (0.6 + rand() * 0.8);
      const pts = [];
      for (let i = 0; i < count; i++) {
        const t = start + i * step + (rand() - 0.5) * 0.7 * step;
        pts.push({ x: rx * Math.cos(t), y: ry * Math.sin(t) });
      }
      let poly;
      try {
        poly = makePolygon(pts);
      } catch (e) {
        continue;
      }
      const c = centroid(poly);
      return poly.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
    }
    return regularPolygon(count, base, 0);
  }

  /** Monotone-chain convex hull, counter-clockwise, collinear points dropped. */
  function convexHull(points) {
    const pts = points.slice().sort((a, b) => (a.x - b.x) || (a.y - b.y));
    const uniq = [];
    for (const p of pts) {
      const q = uniq[uniq.length - 1];
      if (!q || Math.abs(p.x - q.x) > 1e-12 || Math.abs(p.y - q.y) > 1e-12) uniq.push(p);
    }
    if (uniq.length < 3) return uniq.map((p) => ({ x: p.x, y: p.y }));
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (const p of uniq) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
      lower.push(p);
    }
    const upper = [];
    for (let i = uniq.length - 1; i >= 0; i--) {
      const p = uniq[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
      upper.push(p);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper).map((p) => ({ x: p.x, y: p.y }));
  }

  /** Full Minkowski difference A - B as a convex polygon (for drawing and tests). */
  function minkowskiDifference(A, B) {
    const pts = [];
    for (const a of A) for (const b of B) pts.push({ x: a.x - b.x, y: a.y - b.y });
    return convexHull(pts);
  }

  // ----------------------------------------------------------------- SAT

  /**
   * Separating Axis Theorem. The axis list holds every outward edge normal of
   * A and B. For each axis the signed gap is how far the two projected
   * intervals are apart (negative = overlap), taken in the better of the two
   * directions. separation is the largest gap; it is the exact negated MTV
   * length when the shapes overlap.
   */
  function satQuery(A, B) {
    const axes = [];
    let best = -Infinity;
    let bestNormal = { x: 1, y: 0 };
    const scan = (poly, owner) => {
      for (let i = 0; i < poly.length; i++) {
        const n = edgeNormal(poly, i);
        let maxA = -Infinity;
        let minA = Infinity;
        let maxB = -Infinity;
        let minB = Infinity;
        for (const p of A) {
          const d = V.dot(p, n);
          if (d > maxA) maxA = d;
          if (d < minA) minA = d;
        }
        for (const p of B) {
          const d = V.dot(p, n);
          if (d > maxB) maxB = d;
          if (d < minB) minB = d;
        }
        const gapPos = minB - maxA; // B ahead of A along +n
        const gapNeg = minA - maxB; // B ahead of A along -n
        const toB = gapPos >= gapNeg ? n : V.neg(n);
        const gap = Math.max(gapPos, gapNeg);
        axes.push({ owner: owner, index: i, axis: n, normal: toB, gap: gap, depth: -gap });
        if (gap > best) {
          best = gap;
          bestNormal = toB;
        }
      }
    };
    scan(A, 'A');
    scan(B, 'B');
    const colliding = best <= EPS;
    return {
      colliding: colliding,
      separation: best,
      normal: bestNormal,
      depth: colliding ? Math.max(0, -best) : 0,
      axes: axes
    };
  }

  // ------------------------------------------------------------ GJK / EPA

  /** Support point of A - B in direction d, remembering the witness points. */
  function minkowskiSupport(A, B, d) {
    const a = supportPoint(A, d);
    const b = supportPoint(B, V.neg(d));
    return { x: a.x - b.x, y: a.y - b.y, a: a, b: b };
  }

  function pt(p) {
    return { x: p.x, y: p.y, a: p.a, b: p.b };
  }

  function segmentDistanceToOrigin(a, b) {
    const ab = V.sub(b, a);
    const l2 = V.len2(ab);
    if (l2 < 1e-24) return V.len(a);
    const t = Math.max(0, Math.min(1, -V.dot(a, ab) / l2));
    return V.len({ x: a.x + ab.x * t, y: a.y + ab.y * t });
  }

  /**
   * Line case. simplex = [a, b] with a the newest point.
   * Returns { contains, simplex, dir, note }.
   */
  function evolveLine(simplex) {
    const a = simplex[0];
    const b = simplex[1];
    const ab = V.sub(b, a);
    const ao = V.neg(a);
    const l2 = V.len2(ab);
    if (l2 < 1e-24) return { contains: false, simplex: [a], dir: ao, note: 'degenerate segment, keep point' };
    const t = V.dot(ao, ab) / l2;
    const off = Math.abs(V.cross(ab, ao)) / Math.sqrt(l2);
    if (off <= EPS && t >= -EPS && t <= 1 + EPS) {
      return { contains: true, simplex: [a, b], dir: ao, note: 'origin lies on the segment (touching)' };
    }
    if (t < 0) return { contains: false, simplex: [a], dir: ao, note: 'line case: origin beyond newest point, keep it' };
    if (t > 1) return { contains: false, simplex: [b], dir: V.neg(b), note: 'line case: origin beyond older point, keep it' };
    let d = V.perp(ab);
    if (V.dot(d, ao) < 0) d = V.neg(d);
    return { contains: false, simplex: [a, b], dir: d, note: 'line case: search perpendicular toward origin' };
  }

  /**
   * Triangle case. simplex = [a, b, c] with a the newest point. Only the two
   * edges touching a can face the origin, because a was found past edge bc.
   */
  function evolveTriangle(simplex) {
    const a = simplex[0];
    const b = simplex[1];
    const c = simplex[2];
    const ab = V.sub(b, a);
    const ac = V.sub(c, a);
    const ao = V.neg(a);
    const area2 = V.cross(ab, ac);
    if (Math.abs(area2) < 1e-14 * Math.max(1, V.len2(ab), V.len2(ac))) {
      const far = V.len2(ab) >= V.len2(ac) ? b : c;
      const r = evolveLine([a, far]);
      r.note = 'degenerate triangle reduced to a segment; ' + r.note;
      return r;
    }
    let abp = V.perp(ab);
    if (V.dot(abp, ac) > 0) abp = V.neg(abp);
    abp = V.norm(abp);
    let acp = V.perp(ac);
    if (V.dot(acp, ab) > 0) acp = V.neg(acp);
    acp = V.norm(acp);
    if (V.dot(abp, ao) > EPS) {
      const r = evolveLine([a, b]);
      r.note = 'triangle case: origin outside edge ab; ' + r.note;
      return r;
    }
    if (V.dot(acp, ao) > EPS) {
      const r = evolveLine([a, c]);
      r.note = 'triangle case: origin outside edge ac; ' + r.note;
      return r;
    }
    return { contains: true, simplex: [a, b, c], dir: ao, note: 'triangle case: origin inside the simplex' };
  }

  /**
   * GJK boolean test with a recorded step list. Each step stores the simplex
   * (newest vertex first), the search direction and a human readable note.
   */
  function gjk(A, B) {
    const steps = [];
    let dir = V.sub(centroid(A), centroid(B));
    if (V.len2(dir) < EPS * EPS) dir = { x: 1, y: 0 };
    dir = V.norm(dir);
    let simplex = [minkowskiSupport(A, B, dir)];
    steps.push({ simplex: simplex.map(pt), direction: dir, added: pt(simplex[0]), note: 'start: first support point of A - B' });
    dir = V.neg(simplex[0]);
    if (V.len2(dir) < EPS * EPS) {
      steps[0].note += '; it is the origin (touching)';
      return { intersect: true, touching: true, simplex: simplex, steps: steps, iterations: 0 };
    }
    for (let iter = 1; iter <= GJK_MAX_ITER; iter++) {
      const dn = V.norm(dir);
      const p = minkowskiSupport(A, B, dn);
      if (V.dot(p, dn) < -EPS) {
        steps.push({ simplex: simplex.map(pt), direction: dn, added: pt(p), note: 'new support point did not pass the origin: shapes are separated' });
        return { intersect: false, touching: false, simplex: simplex, steps: steps, iterations: iter };
      }
      if (simplex.some((q) => V.dist(q, p) < EPS)) {
        let dmin = Infinity;
        if (simplex.length === 1) dmin = V.len(simplex[0]);
        else dmin = segmentDistanceToOrigin(simplex[0], simplex[1]);
        const hit = dmin <= EPS;
        steps.push({ simplex: simplex.map(pt), direction: dn, added: pt(p), note: 'no progress: ' + (hit ? 'origin on simplex boundary (touching)' : 'origin is outside') });
        return { intersect: hit, touching: hit, simplex: simplex, steps: steps, iterations: iter };
      }
      simplex = [p].concat(simplex);
      const res = simplex.length === 2 ? evolveLine(simplex) : evolveTriangle(simplex);
      simplex = res.simplex;
      steps.push({ simplex: simplex.map(pt), direction: dn, added: pt(p), note: res.note });
      if (res.contains) {
        return { intersect: true, touching: simplex.length < 3, simplex: simplex, steps: steps, iterations: iter };
      }
      dir = res.dir;
    }
    const last = simplex.length === 1 ? V.len(simplex[0]) : segmentDistanceToOrigin(simplex[0], simplex[1]);
    steps.push({ simplex: simplex.map(pt), direction: V.norm(dir), added: null, note: 'iteration cap reached' });
    return { intersect: last <= EPS, touching: last <= EPS, simplex: simplex, steps: steps, iterations: GJK_MAX_ITER };
  }

  /** Grow a degenerate GJK simplex (point or segment) into a counter-clockwise triangle. */
  function ensureTriangle(A, B, simplex) {
    const pts = simplex.map(pt);
    const dirs = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }, V.norm({ x: 1, y: 1 }), V.norm({ x: -1, y: 1 })];
    if (pts.length === 1) {
      for (const d of dirs) {
        const q = minkowskiSupport(A, B, d);
        if (V.dist(q, pts[0]) > 1e-9) {
          pts.push(q);
          break;
        }
      }
    }
    if (pts.length === 2) {
      const perp = V.norm(V.perp(V.sub(pts[1], pts[0])));
      const q1 = minkowskiSupport(A, B, perp);
      const q2 = minkowskiSupport(A, B, V.neg(perp));
      const area = (q) => Math.abs(V.cross(V.sub(pts[1], pts[0]), V.sub(q, pts[0])));
      pts.push(area(q1) >= area(q2) ? q1 : q2);
    }
    if (V.cross(V.sub(pts[1], pts[0]), V.sub(pts[2], pts[0])) < 0) {
      const t = pts[1];
      pts[1] = pts[2];
      pts[2] = t;
    }
    return pts;
  }

  /**
   * Expanding Polytope Algorithm. Starts from the GJK simplex that contains
   * the origin and repeatedly pushes the polytope edge closest to the origin
   * out to the boundary of A - B until that edge is a true boundary edge.
   * Returns the penetration normal (from A toward B) and depth.
   */
  function epa(A, B, simplex) {
    let poly = ensureTriangle(A, B, simplex);
    const steps = [];
    let iterations = 0;
    let best = { normal: { x: 1, y: 0 }, depth: 0 };
    let converged = false;
    for (let iter = 0; iter < EPA_MAX_ITER; iter++) {
      iterations = iter + 1;
      let bi = -1;
      let bd = Infinity;
      let bn = null;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const e = V.sub(b, a);
        if (V.len(e) < 1e-12) continue;
        const n = V.norm({ x: e.y, y: -e.x });
        const d = V.dot(n, a);
        if (d < bd) {
          bd = d;
          bi = i;
          bn = n;
        }
      }
      if (bi < 0) break;
      const p = minkowskiSupport(A, B, bn);
      const dp = V.dot(p, bn);
      const step = { polytope: poly.map(pt), edge: bi, normal: bn, distance: bd, added: pt(p), note: '' };
      best = { normal: bn, depth: Math.max(0, bd) };
      if (dp - bd < EPA_TOL || poly.some((q) => V.dist(q, p) < 1e-12)) {
        step.note = 'support point lies on the closest edge: it is a boundary edge of A - B';
        steps.push(step);
        converged = true;
        break;
      }
      step.note = 'edge ' + bi + ' at distance ' + bd.toFixed(4) + ' is not on the boundary; insert support point';
      steps.push(step);
      poly = poly.slice(0, bi + 1).concat([p], poly.slice(bi + 1));
    }
    return { normal: best.normal, depth: best.depth, polytope: poly, steps: steps, iterations: iterations, converged: converged };
  }

  // ---------------------------------------------------- contact manifold

  function clipChainHalfPlane(points, n, offset) {
    const out = [];
    const d0 = V.dot(points[0], n) - offset;
    const d1 = V.dot(points[1], n) - offset;
    if (d0 <= EPS) out.push(points[0]);
    if (d1 <= EPS) out.push(points[1]);
    if ((d0 < -EPS && d1 > EPS) || (d0 > EPS && d1 < -EPS)) {
      const t = d0 / (d0 - d1);
      out.push({ x: points[0].x + (points[1].x - points[0].x) * t, y: points[0].y + (points[1].y - points[0].y) * t });
    }
    return out;
  }

  function clipPolygonHalfPlane(points, n, offset) {
    const out = [];
    for (let i = 0; i < points.length; i++) {
      const s = points[i];
      const e = points[(i + 1) % points.length];
      const ds = V.dot(s, n) - offset;
      const de = V.dot(e, n) - offset;
      if (ds <= EPS) {
        out.push(s);
        if (de > EPS) out.push(lerpAt(s, e, ds, de));
      } else if (de <= EPS) {
        out.push(lerpAt(s, e, ds, de));
      }
    }
    return out;
  }

  function lerpAt(s, e, ds, de) {
    const t = ds / (ds - de);
    return { x: s.x + (e.x - s.x) * t, y: s.y + (e.y - s.y) * t };
  }

  /** Intersection polygon of two convex polygons (Sutherland-Hodgman). */
  function intersectPolygons(P, Q) {
    let out = P.map((p) => ({ x: p.x, y: p.y }));
    for (let i = 0; i < Q.length && out.length; i++) {
      const n = edgeNormal(Q, i);
      out = clipPolygonHalfPlane(out, n, V.dot(Q[i], n));
    }
    return out;
  }

  function dedupe(points) {
    const out = [];
    for (const p of points) {
      if (!out.some((q) => V.dist(p, q) < 1e-9)) out.push(p);
    }
    return out;
  }

  /**
   * Reference/incident clip. The reference polygon owns the face most aligned
   * with the collision normal; the incident edge of the other polygon (the
   * deepest vertex's two edges, most anti-parallel first) is clipped against
   * every edge plane of the reference polygon. The clipped segment end points
   * lie on the incident boundary and inside the reference polygon, which gives
   * up to two contact points. Falls back to the overlap polygon's deepest
   * vertices if clipping yields nothing.
   */
  function clipIncident(R, I, nr) {
    let ri = 0;
    let rbest = -Infinity;
    for (let i = 0; i < R.length; i++) {
      const d = V.dot(edgeNormal(R, i), nr);
      if (d > rbest) {
        rbest = d;
        ri = i;
      }
    }
    const refN = edgeNormal(R, ri);
    const refOff = V.dot(R[ri], refN);
    const cands = [];
    for (let j = 0; j < I.length; j++) cands.push({ j: j, d: V.dot(edgeNormal(I, j), nr) });
    cands.sort((p, q) => p.d - q.d);
    const deep = supportPoint(I, V.neg(nr));
    const adjacent = cands.filter((c) => I[c.j] === deep || I[(c.j + 1) % I.length] === deep);
    const order = adjacent.concat(cands.filter((c) => adjacent.indexOf(c) < 0));
    for (const c of order) {
      let seg = [I[c.j], I[(c.j + 1) % I.length]];
      for (let k = 0; k < R.length && seg.length === 2; k++) {
        const n = edgeNormal(R, k);
        seg = clipChainHalfPlane(seg, n, V.dot(R[k], n));
      }
      seg = dedupe(seg);
      if (seg.length) {
        return {
          points: seg.map((p) => ({ x: p.x, y: p.y, depth: Math.max(0, refOff - V.dot(p, refN)) })),
          referenceEdge: ri,
          incidentEdge: c.j
        };
      }
    }
    return null;
  }

  function contactManifold(A, B, normal) {
    const nrA = normal;
    const nrB = V.neg(normal);
    let alignA = -Infinity;
    for (let i = 0; i < A.length; i++) alignA = Math.max(alignA, V.dot(edgeNormal(A, i), nrA));
    let alignB = -Infinity;
    for (let i = 0; i < B.length; i++) alignB = Math.max(alignB, V.dot(edgeNormal(B, i), nrB));
    const aFirst = alignA >= alignB;
    const tries = aFirst
      ? [['A', A, B, nrA], ['B', B, A, nrB]]
      : [['B', B, A, nrB], ['A', A, B, nrA]];
    for (const t of tries) {
      const r = clipIncident(t[1], t[2], t[3]);
      if (r) {
        return { points: r.points.slice(0, 2), reference: t[0], referenceEdge: r.referenceEdge, incidentEdge: r.incidentEdge, fallback: false };
      }
    }
    const overlap = dedupe(intersectPolygons(A, B));
    if (!overlap.length) return { points: [], reference: aFirst ? 'A' : 'B', referenceEdge: -1, incidentEdge: -1, fallback: true };
    let lo = Infinity;
    for (const p of overlap) lo = Math.min(lo, V.dot(p, normal));
    const pick = overlap.filter((p) => V.dot(p, normal) <= lo + 1e-6).slice(0, 2);
    return { points: pick.map((p) => ({ x: p.x, y: p.y, depth: 0 })), reference: aFirst ? 'A' : 'B', referenceEdge: -1, incidentEdge: -1, fallback: true };
  }

  /** Whole pipeline: GJK boolean, then EPA and the manifold when colliding. */
  function collide(A, B) {
    const sat = satQuery(A, B);
    const g = gjk(A, B);
    if (!g.intersect) {
      return { colliding: false, sat: sat, gjk: g, epa: null, normal: null, depth: 0, mtv: { x: 0, y: 0 }, contacts: [], manifold: null };
    }
    const e = epa(A, B, g.simplex);
    const manifold = contactManifold(A, B, e.normal);
    return {
      colliding: true,
      sat: sat,
      gjk: g,
      epa: e,
      normal: e.normal,
      depth: e.depth,
      mtv: V.scale(e.normal, e.depth),
      contacts: manifold.points,
      manifold: manifold
    };
  }

  function pointInPolygon(poly, p) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (V.cross(V.sub(b, a), V.sub(p, a)) < 0) return false;
    }
    return true;
  }

  // ------------------------------------------------------------------ UI

  const W = 640;
  const H = 420;
  const COLORS = {
    bg: '#0b1220', grid: '#16213a', a: '#38bdf8', b: '#fb923c', text: '#e2e8f0', muted: '#a8b3c7',
    simplex: '#facc15', epa: '#c4b5fd', mtv: '#34d399', contact: '#f472b6', mink: '#94a3b8', select: '#f8fafc'
  };

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function fmt(v) {
    return (Math.round(v * 100) / 100).toFixed(2);
  }

  const PRESETS = {
    hexTri: {
      label: 'Hexagon and triangle',
      make: () => [regularPolygon(6, 85, 0), regularPolygon(3, 80, Math.PI / 6)]
    },
    boxes: {
      label: 'Two rotated boxes',
      make: () => [rectangle(150, 90), rectangle(110, 110)]
    },
    penRect: {
      label: 'Pentagon and long bar',
      make: () => [regularPolygon(5, 80, -Math.PI / 2), rectangle(190, 46)]
    },
    nested: {
      label: 'Nested shapes',
      make: () => [regularPolygon(8, 120, 0), regularPolygon(4, 40, Math.PI / 4)]
    }
  };

  function mount(container, options) {
    const opts = options || {};
    const reduce = typeof opts.reducedMotion === 'boolean'
      ? opts.reducedMotion
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const rand = mulberry32(opts.seed || 2396);

    const state = {
      shapes: [],
      selected: 0,
      show: { mink: true, simplex: true, epa: true, mtv: true, contacts: true },
      step: 0,
      stepAuto: true,
      result: null,
      worldA: null,
      worldB: null,
      queryCount: 0,
      drag: null,
      preset: 'hexTri'
    };

    container.classList.add('gjk-lab');
    container.textContent = '';

    const title = el('h2', { class: 'gjk-title' }, 'SAT and GJK-EPA Collision Lab');
    const intro = el('p', { class: 'gjk-intro' },
      'Drag the two convex shapes together. The right view plots the Minkowski difference A - B: the shapes collide exactly when it contains the origin. ' +
      'GJK builds a simplex around the origin, EPA expands it to find the penetration normal and depth (the MTV), and face clipping gives the contact points.');

    const form = el('form', { class: 'gjk-controls', 'aria-label': 'Collision lab controls' });
    const mkBtn = (txt, id) => el('button', { type: 'button', class: 'gjk-btn', id: id }, txt);

    const presetWrap = el('label', { class: 'gjk-field', for: 'gjk-preset' });
    presetWrap.appendChild(el('span', null, 'Preset'));
    const presetSel = el('select', { id: 'gjk-preset' });
    Object.keys(PRESETS).forEach((k) => presetSel.appendChild(el('option', { value: k }, PRESETS[k].label)));
    presetWrap.appendChild(presetSel);

    const bRandom = mkBtn('Random shapes', 'gjk-random');
    const bResolve = mkBtn('Apply MTV', 'gjk-resolve');
    const bLog = mkBtn('Log steps', 'gjk-log-steps');
    const bReset = mkBtn('Reset', 'gjk-reset');

    const selWrap = el('fieldset', { class: 'gjk-fieldset' });
    selWrap.appendChild(el('legend', null, 'Selected shape'));
    const radios = ['A', 'B'].map((n, i) => {
      const lab = el('label', { class: 'gjk-check', for: 'gjk-sel-' + n });
      const r = el('input', { type: 'radio', name: 'gjk-sel', id: 'gjk-sel-' + n, value: String(i) });
      lab.appendChild(r);
      lab.appendChild(el('span', null, 'Shape ' + n));
      selWrap.appendChild(lab);
      return r;
    });

    const rotWrap = el('label', { class: 'gjk-field gjk-range', for: 'gjk-rotate' });
    rotWrap.appendChild(el('span', null, 'Rotate selected (deg)'));
    const rot = el('input', { id: 'gjk-rotate', type: 'range', min: '-180', max: '180', step: '1', value: '0' });
    rotWrap.appendChild(rot);

    const stepWrap = el('label', { class: 'gjk-field gjk-range', for: 'gjk-step' });
    const stepText = el('span', null, 'GJK step');
    stepWrap.appendChild(stepText);
    const stepRange = el('input', { id: 'gjk-step', type: 'range', min: '0', max: '0', step: '1', value: '0' });
    stepWrap.appendChild(stepRange);

    const ovr = el('fieldset', { class: 'gjk-fieldset' });
    ovr.appendChild(el('legend', null, 'Overlays'));
    const OVR = [
      ['mink', 'Minkowski difference'], ['simplex', 'Simplex steps'], ['epa', 'EPA polytope'],
      ['mtv', 'MTV arrow'], ['contacts', 'Contact points']
    ];
    const ovrBoxes = {};
    OVR.forEach((o) => {
      const lab = el('label', { class: 'gjk-check', for: 'gjk-ovr-' + o[0] });
      const c = el('input', { type: 'checkbox', id: 'gjk-ovr-' + o[0] });
      c.checked = true;
      lab.appendChild(c);
      lab.appendChild(el('span', null, o[1]));
      ovr.appendChild(lab);
      ovrBoxes[o[0]] = c;
    });

    [presetWrap, bRandom, bResolve, bLog, bReset, selWrap, rotWrap, stepWrap, ovr].forEach((c) => form.appendChild(c));

    const help = el('p', { class: 'gjk-help', id: 'gjk-help' },
      'Canvas keys: Tab and Shift+Tab switch shape, arrow keys move it (Shift for 1 unit steps), Q and E rotate it, ' +
      'Enter logs the GJK and EPA steps, M applies the MTV, R resets. Pointer: drag a shape to move it.');

    const views = el('div', { class: 'gjk-views' });
    const fig1 = el('figure', { class: 'gjk-fig' });
    const world = el('canvas', {
      class: 'gjk-canvas', id: 'gjk-world', tabindex: '0', role: 'application',
      'aria-label': 'Collision world with two convex shapes A and B',
      'aria-describedby': 'gjk-help'
    });
    fig1.appendChild(world);
    fig1.appendChild(el('figcaption', null, 'World view'));
    const fig2 = el('figure', { class: 'gjk-fig' });
    const mink = el('canvas', { class: 'gjk-canvas gjk-canvas-mink', id: 'gjk-mink', role: 'img', 'aria-label': 'Minkowski difference of A and B with origin' });
    fig2.appendChild(mink);
    fig2.appendChild(el('figcaption', null, 'Minkowski difference A - B'));
    views.appendChild(fig1);
    views.appendChild(fig2);

    const stats = el('div', { class: 'gjk-stats' });
    const statA = el('div', { class: 'gjk-stat' });
    const statB = el('div', { class: 'gjk-stat' });
    stats.appendChild(statA);
    stats.appendChild(statB);

    const logTitle = el('h3', { class: 'gjk-log-title' }, 'Step log');
    const log = el('ol', { class: 'gjk-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'GJK and EPA step log' });

    [title, intro, form, help, views, stats, logTitle, log].forEach((c) => container.appendChild(c));

    const dpr = Math.min(2, global.devicePixelRatio || 1);
    [world, mink].forEach((c) => {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    });
    const wctx = world.getContext('2d');
    const mctx = mink.getContext('2d');
    wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // ---- logging
    function say(msg) {
      const li = el('li', null, msg);
      log.appendChild(li);
      while (log.children.length > 140) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    }

    function vec(v) {
      return '(' + fmt(v.x) + ', ' + fmt(v.y) + ')';
    }

    function summary() {
      const r = state.result;
      if (!r.colliding) {
        return 'A and B are separated (SAT gap ' + fmt(r.sat.separation) + ', GJK ' + r.gjk.iterations + ' iterations).';
      }
      return 'A and B collide: depth ' + fmt(r.depth) + ', normal ' + vec(r.normal) + ', ' + r.contacts.length +
        ' contact point' + (r.contacts.length === 1 ? '' : 's') + '.';
    }

    function logFull(label) {
      const r = state.result;
      const q = ++state.queryCount;
      say('Query ' + q + (label ? ' (' + label + ')' : '') + ': ' + summary());
      r.gjk.steps.forEach((s, i) => {
        say('  GJK step ' + i + ': ' + s.note + ' [simplex size ' + s.simplex.length + ']');
      });
      if (r.epa) {
        r.epa.steps.forEach((s, i) => {
          say('  EPA step ' + i + ': ' + s.note);
        });
        say('  Manifold: reference shape ' + r.manifold.reference + ', ' + r.contacts.length + ' point(s)' +
          (r.contacts.length ? ' at ' + r.contacts.map(vec).join(' and ') : '') + (r.manifold.fallback ? ' (overlap polygon fallback)' : '') + '.');
      }
    }

    // ---- model
    function loadPreset(key) {
      state.preset = key;
      const locals = PRESETS[key].make();
      state.shapes = [
        { name: 'A', local: locals[0], x: 230, y: 210, angle: key === 'boxes' ? 0.25 : 0, color: COLORS.a },
        { name: 'B', local: locals[1], x: 430, y: 210, angle: key === 'boxes' ? -0.4 : 0.2, color: COLORS.b }
      ];
      if (key === 'nested') {
        state.shapes[0].x = 320;
        state.shapes[1].x = 330;
      }
      state.selected = 1;
      state.stepAuto = true;
    }

    function randomize() {
      const a = randomConvexPolygon(rand, 0, 55);
      const b = randomConvexPolygon(rand, 0, 55);
      state.shapes = [
        { name: 'A', local: a, x: 210 + rand() * 40, y: 160 + rand() * 100, angle: rand() * Math.PI * 2, color: COLORS.a },
        { name: 'B', local: b, x: 380 + rand() * 40, y: 160 + rand() * 100, angle: rand() * Math.PI * 2, color: COLORS.b }
      ];
      state.selected = 1;
      state.stepAuto = true;
    }

    function recompute() {
      const s = state.shapes;
      state.worldA = transformPolygon(s[0].local, s[0].x, s[0].y, s[0].angle);
      state.worldB = transformPolygon(s[1].local, s[1].x, s[1].y, s[1].angle);
      state.result = collide(state.worldA, state.worldB);
      const n = state.result.gjk.steps.length;
      stepRange.max = String(n - 1);
      if (state.stepAuto || state.step > n - 1) state.step = n - 1;
      stepRange.value = String(state.step);
      stepText.textContent = 'GJK step ' + state.step + ' of ' + (n - 1);
      radios.forEach((r, i) => {
        r.checked = i === state.selected;
      });
      let deg = Math.round((s[state.selected].angle * 180) / Math.PI);
      deg = ((((deg + 180) % 360) + 360) % 360) - 180;
      rot.value = String(deg);
    }

    // ---- drawing helpers
    function fontPx(canvas, base) {
      const cw = canvas.clientWidth || W;
      return Math.max(base, base * (W / cw));
    }

    function pathPoly(ctx, poly, map) {
      ctx.beginPath();
      poly.forEach((p, i) => {
        const q = map ? map(p) : p;
        if (i === 0) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      });
      ctx.closePath();
    }

    function arrow(ctx, from, to, color, width, head) {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      ctx.beginPath();
      ctx.moveTo(to.x, to.y);
      ctx.lineTo(to.x - Math.cos(ang - 0.4) * head, to.y - Math.sin(ang - 0.4) * head);
      ctx.lineTo(to.x - Math.cos(ang + 0.4) * head, to.y - Math.sin(ang + 0.4) * head);
      ctx.closePath();
      ctx.fill();
    }

    function label(ctx, text, x, y, color, px) {
      ctx.font = '600 ' + Math.round(px) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    }

    function drawWorld() {
      const ctx = wctx;
      const px = fontPx(world, 13);
      const lw = Math.max(2, px / 6);
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = 0; y <= H; y += 40) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();

      const r = state.result;
      const polys = [state.worldA, state.worldB];
      polys.forEach((poly, i) => {
        const sh = state.shapes[i];
        pathPoly(ctx, poly);
        ctx.globalAlpha = r.colliding ? 0.45 : 0.28;
        ctx.fillStyle = sh.color;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = i === state.selected ? lw * 1.8 : lw;
        ctx.strokeStyle = i === state.selected ? COLORS.select : sh.color;
        ctx.stroke();
        const c = centroid(poly);
        label(ctx, sh.name, c.x, c.y, COLORS.text, px * 1.2);
      });

      if (state.show.mtv && r.colliding) {
        const moved = state.worldB.map((p) => ({ x: p.x + r.mtv.x, y: p.y + r.mtv.y }));
        ctx.setLineDash([6, 5]);
        pathPoly(ctx, moved);
        ctx.lineWidth = lw;
        ctx.strokeStyle = COLORS.mtv;
        ctx.stroke();
        ctx.setLineDash([]);
        const cb = centroid(state.worldB);
        const tip = { x: cb.x + r.mtv.x, y: cb.y + r.mtv.y };
        const shown = V.len(r.mtv) < 14 ? { x: cb.x + r.normal.x * 14, y: cb.y + r.normal.y * 14 } : tip;
        arrow(ctx, cb, shown, COLORS.mtv, lw * 1.2, px * 0.9);
        label(ctx, 'MTV ' + fmt(r.depth), shown.x + r.normal.x * px * 1.6, shown.y + r.normal.y * px * 1.6 - px * 0.5, COLORS.mtv, px);
      }

      if (state.show.simplex) {
        const st = r.gjk.steps[Math.min(state.step, r.gjk.steps.length - 1)];
        st.simplex.forEach((s) => {
          if (!s.a || !s.b) return;
          ctx.fillStyle = COLORS.simplex;
          [s.a, s.b].forEach((q) => {
            ctx.beginPath();
            ctx.arc(q.x, q.y, lw * 1.6, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.strokeStyle = COLORS.simplex;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(s.a.x, s.a.y);
          ctx.lineTo(s.b.x, s.b.y);
          ctx.stroke();
          ctx.setLineDash([]);
        });
      }

      if (state.show.contacts && r.colliding) {
        r.contacts.forEach((c, i) => {
          ctx.beginPath();
          ctx.arc(c.x, c.y, lw * 2.4, 0, Math.PI * 2);
          ctx.fillStyle = COLORS.contact;
          ctx.fill();
          ctx.lineWidth = lw * 0.8;
          ctx.strokeStyle = '#0b1220';
          ctx.stroke();
          label(ctx, 'C' + (i + 1), c.x + px * 1.1, c.y - px * 1.1, COLORS.contact, px);
        });
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '600 ' + Math.round(px) + 'px system-ui, sans-serif';
      ctx.fillStyle = r.colliding ? COLORS.contact : COLORS.mtv;
      ctx.fillText(r.colliding ? 'COLLIDING' : 'SEPARATED', 10, 8);
    }

    function drawMink() {
      const ctx = mctx;
      const px = fontPx(mink, 13);
      const lw = Math.max(2, px / 6);
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, W, H);
      const r = state.result;
      const hull = minkowskiDifference(state.worldA, state.worldB);
      let minX = 0;
      let maxX = 0;
      let minY = 0;
      let maxY = 0;
      hull.forEach((p) => {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      });
      const margin = 44;
      const sc = Math.min((W - margin * 2) / Math.max(1, maxX - minX), (H - margin * 2) / Math.max(1, maxY - minY), 3);
      const ox = W / 2 - ((minX + maxX) / 2) * sc;
      const oy = H / 2 - ((minY + maxY) / 2) * sc;
      const map = (p) => ({ x: ox + p.x * sc, y: oy + p.y * sc });
      const O = map({ x: 0, y: 0 });

      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, O.y);
      ctx.lineTo(W, O.y);
      ctx.moveTo(O.x, 0);
      ctx.lineTo(O.x, H);
      ctx.stroke();

      if (state.show.mink) {
        pathPoly(ctx, hull, map);
        ctx.globalAlpha = r.colliding ? 0.3 : 0.15;
        ctx.fillStyle = COLORS.mink;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = lw;
        ctx.strokeStyle = COLORS.mink;
        ctx.stroke();
      }

      if (state.show.epa && r.epa) {
        const pt0 = r.epa.polytope;
        pathPoly(ctx, pt0, map);
        ctx.setLineDash([7, 5]);
        ctx.lineWidth = lw;
        ctx.strokeStyle = COLORS.epa;
        ctx.stroke();
        ctx.setLineDash([]);
        pt0.forEach((p) => {
          const q = map(p);
          ctx.fillStyle = COLORS.epa;
          ctx.fillRect(q.x - lw, q.y - lw, lw * 2, lw * 2);
        });
      }

      if (state.show.simplex) {
        const st = r.gjk.steps[Math.min(state.step, r.gjk.steps.length - 1)];
        const sp = st.simplex.map(map);
        ctx.strokeStyle = COLORS.simplex;
        ctx.lineWidth = lw * 1.4;
        if (sp.length >= 2) {
          ctx.beginPath();
          sp.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
          if (sp.length === 3) ctx.closePath();
          ctx.stroke();
          if (sp.length === 3) {
            ctx.globalAlpha = 0.18;
            ctx.fillStyle = COLORS.simplex;
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
        sp.forEach((q, i) => {
          ctx.beginPath();
          ctx.arc(q.x, q.y, lw * 1.8, 0, Math.PI * 2);
          ctx.fillStyle = COLORS.simplex;
          ctx.fill();
          label(ctx, String(i), q.x + px, q.y - px, COLORS.simplex, px);
        });
        if (st.direction) {
          const from = sp.length ? sp[0] : O;
          const d = V.norm(st.direction);
          arrow(ctx, from, { x: from.x + d.x * 38, y: from.y + d.y * 38 }, COLORS.simplex, lw * 0.8, px * 0.7);
        }
      }

      if (state.show.mtv && r.colliding) {
        const tip = map(r.mtv);
        if (V.dist(tip, O) > 3) arrow(ctx, O, tip, COLORS.mtv, lw * 1.4, px * 0.9);
        label(ctx, 'depth ' + fmt(r.depth), tip.x, tip.y + px * 1.6, COLORS.mtv, px);
      }

      ctx.beginPath();
      ctx.arc(O.x, O.y, lw * 1.8, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.text;
      ctx.fill();
      label(ctx, 'O', O.x - px, O.y + px, COLORS.text, px);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '600 ' + Math.round(px) + 'px system-ui, sans-serif';
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(r.colliding ? 'origin inside A - B' : 'origin outside A - B', 10, 8);
    }

    function fillStat(box, head, lines) {
      box.textContent = '';
      box.appendChild(el('strong', null, head));
      lines.forEach((l) => box.appendChild(el('div', null, l)));
    }

    function refreshStats() {
      const r = state.result;
      fillStat(statA, 'SAT and GJK', [
        'SAT axes tested: ' + r.sat.axes.length + ', best gap ' + fmt(r.sat.separation),
        'SAT says: ' + (r.sat.colliding ? 'overlap' : 'separated') + ', GJK says: ' + (r.gjk.intersect ? 'overlap' : 'separated'),
        'GJK iterations: ' + r.gjk.iterations + ', simplex size ' + r.gjk.simplex.length
      ]);
      fillStat(statB, 'EPA and manifold', r.colliding ? [
        'depth ' + fmt(r.depth) + ', normal ' + vec(r.normal),
        'MTV ' + vec(r.mtv) + ', EPA iterations ' + r.epa.iterations,
        'contacts: ' + r.contacts.length + ' (reference shape ' + r.manifold.reference + ')'
      ] : ['No penetration to resolve.', 'Move a shape into the other to see EPA.']);
      mink.setAttribute('aria-label', 'Minkowski difference of A and B, origin ' + (r.colliding ? 'inside' : 'outside') + ' the shape');
    }

    function render() {
      recompute();
      drawWorld();
      drawMink();
      refreshStats();
    }

    // ---- input
    function toCanvas(e) {
      const rect = world.getBoundingClientRect();
      return { x: ((e.clientX - rect.left) * W) / (rect.width || W), y: ((e.clientY - rect.top) * H) / (rect.height || H) };
    }

    function clampShape(sh) {
      sh.x = Math.max(20, Math.min(W - 20, sh.x));
      sh.y = Math.max(20, Math.min(H - 20, sh.y));
    }

    function select(i) {
      state.selected = ((i % 2) + 2) % 2;
      render();
      say('Selected shape ' + state.shapes[state.selected].name + '.');
    }

    world.addEventListener('pointerdown', (e) => {
      const p = toCanvas(e);
      let hit = -1;
      for (let i = 1; i >= 0; i--) {
        if (pointInPolygon(i === 0 ? state.worldA : state.worldB, p)) {
          hit = i;
          break;
        }
      }
      world.focus();
      if (hit < 0) return;
      state.selected = hit;
      const sh = state.shapes[hit];
      state.drag = { id: e.pointerId, dx: sh.x - p.x, dy: sh.y - p.y };
      try {
        world.setPointerCapture(e.pointerId);
      } catch (err) {
        /* capture is optional */
      }
      render();
      e.preventDefault();
    });
    world.addEventListener('pointermove', (e) => {
      if (!state.drag || state.drag.id !== e.pointerId) return;
      const p = toCanvas(e);
      const sh = state.shapes[state.selected];
      sh.x = p.x + state.drag.dx;
      sh.y = p.y + state.drag.dy;
      clampShape(sh);
      state.stepAuto = true;
      render();
    });
    const endDrag = (e) => {
      if (!state.drag || state.drag.id !== e.pointerId) return;
      state.drag = null;
      logFull('drag ended');
    };
    world.addEventListener('pointerup', endDrag);
    world.addEventListener('pointercancel', endDrag);

    function nudge(dx, dy, da) {
      const sh = state.shapes[state.selected];
      sh.x += dx;
      sh.y += dy;
      sh.angle += da;
      clampShape(sh);
      state.stepAuto = true;
      render();
      say('Shape ' + sh.name + ' at (' + fmt(sh.x) + ', ' + fmt(sh.y) + '), ' + fmt((sh.angle * 180) / Math.PI) + ' deg. ' + summary());
    }

    world.addEventListener('keydown', (e) => {
      const k = e.key;
      const fine = e.shiftKey && k.indexOf('Arrow') === 0;
      const stepPx = fine ? 1 : 6;
      const stepRot = e.shiftKey ? Math.PI / 180 : (5 * Math.PI) / 180;
      if (k === 'Tab') {
        if (!e.shiftKey && state.selected === 0) select(1);
        else if (e.shiftKey && state.selected === 1) select(0);
        else return;
      } else if (k === 'ArrowLeft') nudge(-stepPx, 0, 0);
      else if (k === 'ArrowRight') nudge(stepPx, 0, 0);
      else if (k === 'ArrowUp') nudge(0, -stepPx, 0);
      else if (k === 'ArrowDown') nudge(0, stepPx, 0);
      else if (k === 'q' || k === 'Q') nudge(0, 0, -stepRot);
      else if (k === 'e' || k === 'E') nudge(0, 0, stepRot);
      else if (k === 'Enter') logFull('keyboard');
      else if (k === 'm' || k === 'M') resolve();
      else if (k === 'r' || k === 'R') reset();
      else return;
      e.preventDefault();
    });

    let anim = 0;
    function resolve() {
      const r = state.result;
      if (!r.colliding) {
        say('Nothing to resolve: ' + summary());
        return;
      }
      const sh = state.shapes[1];
      const slop = 0.5;
      const tx = r.normal.x * (r.depth + slop);
      const ty = r.normal.y * (r.depth + slop);
      const x0 = sh.x;
      const y0 = sh.y;
      const finish = () => {
        sh.x = x0 + tx;
        sh.y = y0 + ty;
        state.stepAuto = true;
        render();
        logFull('MTV applied');
      };
      if (reduce) {
        finish();
        return;
      }
      const t0 = global.performance.now();
      cancelAnimationFrame(anim);
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / 260);
        sh.x = x0 + tx * t;
        sh.y = y0 + ty * t;
        if (t < 1) {
          recompute();
          drawWorld();
          drawMink();
          anim = requestAnimationFrame(tick);
        } else {
          finish();
        }
      };
      anim = requestAnimationFrame(tick);
    }

    function reset() {
      cancelAnimationFrame(anim);
      presetSel.value = state.preset;
      loadPreset(state.preset);
      render();
      logFull('reset');
    }

    presetSel.addEventListener('change', () => {
      loadPreset(presetSel.value);
      render();
      logFull('preset ' + PRESETS[state.preset].label);
    });
    bRandom.addEventListener('click', () => {
      randomize();
      render();
      logFull('random shapes');
    });
    bResolve.addEventListener('click', resolve);
    bLog.addEventListener('click', () => logFull('manual'));
    bReset.addEventListener('click', reset);
    radios.forEach((rd, i) => rd.addEventListener('change', () => {
      state.selected = i;
      render();
    }));
    rot.addEventListener('input', () => {
      const sh = state.shapes[state.selected];
      sh.angle = (Number(rot.value) * Math.PI) / 180;
      state.stepAuto = true;
      render();
    });
    rot.addEventListener('change', () => logFull('rotate'));
    stepRange.addEventListener('input', () => {
      state.step = Number(stepRange.value);
      state.stepAuto = false;
      const st = state.result.gjk.steps[state.step];
      stepText.textContent = 'GJK step ' + state.step + ' of ' + (state.result.gjk.steps.length - 1);
      drawWorld();
      drawMink();
      say('GJK step ' + state.step + ': ' + st.note + ' (simplex size ' + st.simplex.length + ').');
    });
    OVR.forEach((o) => ovrBoxes[o[0]].addEventListener('change', () => {
      state.show[o[0]] = ovrBoxes[o[0]].checked;
      drawWorld();
      drawMink();
      say(o[1] + ' overlay ' + (state.show[o[0]] ? 'shown' : 'hidden') + '.');
    }));
    form.addEventListener('submit', (e) => e.preventDefault());

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        drawWorld();
        drawMink();
      }, 80);
    };
    global.addEventListener('resize', onResize);

    loadPreset('hexTri');
    state.shapes[1].x = 470;
    render();
    say('Ready. ' + summary() + ' Focus the world canvas and use the arrow keys, Q and E, or drag a shape.');

    return {
      state: state,
      render: render,
      reset: reset,
      resolve: resolve,
      select: select,
      logSteps: logFull,
      destroy: function () {
        global.removeEventListener('resize', onResize);
        cancelAnimationFrame(anim);
      }
    };
  }

  const API = {
    EPS, V, mulberry32, signedArea, centroid, isConvex, makePolygon, regularPolygon, rectangle,
    transformPolygon, edgeNormal, supportPoint, randomConvexPolygon, convexHull, minkowskiDifference,
    satQuery, minkowskiSupport, gjk, epa, contactManifold, intersectPolygons, collide, pointInPolygon, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.GJKEPACollisionLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
