const test = require('node:test');
const assert = require('node:assert');
const lab = require('../assets/js/gjk-epa-collision-lab.js');

const {
  V, mulberry32, makePolygon, isConvex, regularPolygon, rectangle, transformPolygon, randomConvexPolygon,
  satQuery, gjk, epa, collide, contactManifold, minkowskiDifference, pointInPolygon
} = lab;

// Pairs whose true SAT gap is inside this band are "touching" for the purposes
// of GJK vs SAT agreement: the lab's epsilon policy is 1e-9, the band is wider
// so the comparison never depends on last-bit floating point.
const TOUCH_BAND = 1e-6;

function square(cx, cy, half) {
  return makePolygon([
    { x: cx - half, y: cy - half }, { x: cx + half, y: cy - half },
    { x: cx + half, y: cy + half }, { x: cx - half, y: cy + half }
  ]);
}

function randomPair(rand) {
  const a = transformPolygon(randomConvexPolygon(rand), 0, 0, rand() * Math.PI * 2);
  const b = transformPolygon(randomConvexPolygon(rand), 0, 0, rand() * Math.PI * 2);
  const reach = 70 + rand() * 90;
  const ang = rand() * Math.PI * 2;
  const dist = reach * rand();
  const bt = b.map((p) => ({ x: p.x + Math.cos(ang) * dist, y: p.y + Math.sin(ang) * dist }));
  return [a, bt];
}

function insideWithin(poly, p, tol) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const n = lab.edgeNormal(poly, i);
    if (V.dot(V.sub(p, a), n) > tol) return false;
  }
  return true;
}

test('makePolygon validates convexity and normalises winding', () => {
  const cw = [{ x: 0, y: 0 }, { x: 0, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 0 }];
  const ccw = makePolygon(cw);
  assert.ok(lab.signedArea(ccw) > 0);
  assert.ok(isConvex(ccw));
  assert.throws(() => makePolygon([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 4 }]), RangeError);
  assert.throws(() => makePolygon([{ x: 0, y: 0 }, { x: 1, y: 0 }]), RangeError);
  assert.throws(() => makePolygon([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }]), RangeError);
  assert.throws(() => makePolygon([{ x: 0, y: 0 }, { x: NaN, y: 1 }, { x: 2, y: 5 }]), RangeError);
  const star = [0, 2, 4, 1, 3].map((i) => ({ x: Math.cos((i * 2 * Math.PI) / 5), y: Math.sin((i * 2 * Math.PI) / 5) }));
  assert.throws(() => makePolygon(star), RangeError, 'pentagram winds twice and is not convex');
});

test('exact collision boolean and MTV for known squares', () => {
  const A = square(0, 0, 1);
  const overlap = collide(A, square(1.5, 0, 1));
  assert.strictEqual(overlap.colliding, true);
  assert.strictEqual(satQuery(A, square(1.5, 0, 1)).colliding, true);
  assert.ok(Math.abs(overlap.depth - 0.5) < 1e-9);
  assert.ok(Math.abs(overlap.normal.x - 1) < 1e-9 && Math.abs(overlap.normal.y) < 1e-9);
  assert.ok(Math.abs(overlap.mtv.x - 0.5) < 1e-9 && Math.abs(overlap.mtv.y) < 1e-9);

  const apart = collide(A, square(2.5, 0, 1));
  assert.strictEqual(apart.colliding, false);
  assert.strictEqual(apart.epa, null);
  assert.strictEqual(satQuery(A, square(2.5, 0, 1)).colliding, false);

  const diagonal = collide(A, square(1.2, 1.7, 1));
  assert.strictEqual(diagonal.colliding, true);
  assert.ok(Math.abs(diagonal.depth - 0.3) < 1e-9, 'y overlap 0.3 is the minimum');
  assert.ok(Math.abs(diagonal.normal.y - 1) < 1e-9);
});

test('touching shapes count as colliding with zero depth (epsilon policy)', () => {
  const A = square(0, 0, 1);
  const B = square(2, 0, 1);
  const r = collide(A, B);
  assert.strictEqual(satQuery(A, B).colliding, true);
  assert.strictEqual(r.colliding, true);
  assert.ok(r.depth < 1e-6);
  const corner = collide(A, square(2, 2, 1));
  assert.strictEqual(corner.colliding, true, 'corner to corner contact is touching');
  assert.ok(corner.depth < 1e-6);
  const gap = collide(A, square(2.001, 0, 1));
  assert.strictEqual(gap.colliding, false);
});

test('GJK boolean equals SAT boolean on random convex pairs', () => {
  const rand = mulberry32(2396);
  let overlaps = 0;
  let separated = 0;
  let skipped = 0;
  for (let i = 0; i < 5000; i++) {
    const [A, B] = randomPair(rand);
    const sat = satQuery(A, B);
    if (Math.abs(sat.separation) < TOUCH_BAND) {
      skipped++;
      continue;
    }
    const g = gjk(A, B);
    assert.strictEqual(g.intersect, sat.colliding, 'pair ' + i + ' gap ' + sat.separation);
    if (sat.colliding) overlaps++;
    else separated++;
  }
  assert.ok(overlaps > 1000, 'enough overlapping pairs: ' + overlaps);
  assert.ok(separated > 1000, 'enough separated pairs: ' + separated);
  assert.ok(skipped < 20);
});

test('GJK agrees with a brute-force Minkowski difference containment test', () => {
  const rand = mulberry32(77);
  for (let i = 0; i < 1000; i++) {
    const [A, B] = randomPair(rand);
    const sat = satQuery(A, B);
    if (Math.abs(sat.separation) < TOUCH_BAND) continue;
    const hull = minkowskiDifference(A, B);
    assert.strictEqual(pointInPolygon(hull, { x: 0, y: 0 }), gjk(A, B).intersect);
  }
});

test('EPA depth and normal equal the SAT minimum penetration axis within 1e-6', () => {
  const rand = mulberry32(31337);
  let checked = 0;
  for (let i = 0; i < 4000 && checked < 2000; i++) {
    const [A, B] = randomPair(rand);
    const sat = satQuery(A, B);
    if (sat.separation > -TOUCH_BAND) continue;
    const g = gjk(A, B);
    assert.ok(g.intersect);
    const e = epa(A, B, g.simplex);
    assert.ok(e.converged, 'EPA converged');
    assert.ok(Math.abs(e.depth - sat.depth) < 1e-6, 'depth ' + e.depth + ' vs ' + sat.depth);
    // the EPA normal must be the SAT axis that realises the minimum depth
    const matches = sat.axes.filter((ax) => Math.abs(ax.depth - sat.depth) < 1e-6);
    assert.ok(matches.length >= 1);
    const ok = matches.some((ax) => V.dist(ax.normal, e.normal) < 1e-6);
    assert.ok(ok, 'EPA normal ' + JSON.stringify(e.normal) + ' is not a minimum SAT axis');
    assert.ok(Math.abs(V.len(e.normal) - 1) < 1e-12);
    checked++;
  }
  assert.ok(checked >= 2000, 'checked ' + checked);
});

test('applying the MTV separates the shapes', () => {
  const rand = mulberry32(555);
  let n = 0;
  for (let i = 0; i < 3000; i++) {
    const [A, B] = randomPair(rand);
    const r = collide(A, B);
    if (!r.colliding || r.depth < TOUCH_BAND) continue;
    const moved = B.map((p) => ({ x: p.x + r.mtv.x, y: p.y + r.mtv.y }));
    const after = satQuery(A, moved);
    assert.ok(after.separation >= -1e-6, 'still overlapping by ' + (-after.separation));
    assert.ok(Math.abs(after.separation) < 1e-6 || after.separation > 0);
    // moving A the opposite way is equivalent
    const movedA = A.map((p) => ({ x: p.x - r.mtv.x, y: p.y - r.mtv.y }));
    assert.ok(satQuery(movedA, B).separation >= -1e-6);
    // and it is minimal: a slightly shorter push still overlaps
    const shy = B.map((p) => ({ x: p.x + r.mtv.x * 0.99, y: p.y + r.mtv.y * 0.99 }));
    assert.ok(satQuery(A, shy).colliding || r.depth < 1e-3);
    n++;
  }
  assert.ok(n > 1000, 'checked ' + n);
});

test('swapping A and B flips the normal and keeps the depth', () => {
  const rand = mulberry32(99);
  let n = 0;
  for (let i = 0; i < 2000; i++) {
    const [A, B] = randomPair(rand);
    const sat = satQuery(A, B);
    if (sat.separation > -TOUCH_BAND) continue;
    const second = Math.min(...sat.axes.filter((ax) => Math.abs(ax.depth - sat.depth) > 1e-9).map((ax) => ax.depth));
    if (second - sat.depth < 1e-6) continue; // tied axes: normal is not unique
    const ab = collide(A, B);
    const ba = collide(B, A);
    assert.ok(Math.abs(ab.depth - ba.depth) < 1e-6);
    assert.ok(V.dist(ab.normal, V.neg(ba.normal)) < 1e-6);
    n++;
  }
  assert.ok(n > 500, 'checked ' + n);
});

test('identical shapes collide with depth equal to the narrowest width', () => {
  const A = square(5, 5, 1);
  const r = collide(A, A.map((p) => ({ x: p.x, y: p.y })));
  assert.strictEqual(r.colliding, true);
  assert.ok(Math.abs(r.depth - 2) < 1e-9);
  assert.ok(Math.abs(V.len(r.normal) - 1) < 1e-12);
  const tri = regularPolygon(3, 10, 0.3);
  const t = collide(tri, tri);
  assert.strictEqual(t.colliding, true);
  assert.ok(Math.abs(t.depth - satQuery(tri, tri).depth) < 1e-6);
  assert.ok(r.contacts.length >= 1);
});

test('nested shapes report the exit distance of the inner shape', () => {
  const outer = square(0, 0, 10);
  const inner = square(2, 0, 1);
  const r = collide(outer, inner);
  assert.strictEqual(r.colliding, true);
  // inner must travel +x until its left edge (x = 1) passes the outer right edge (x = 10): 9
  assert.ok(Math.abs(r.depth - 9) < 1e-9, 'depth ' + r.depth);
  assert.ok(Math.abs(r.normal.x - 1) < 1e-9);
  const swapped = collide(inner, outer);
  assert.ok(Math.abs(swapped.depth - 9) < 1e-9);
  assert.ok(Math.abs(swapped.normal.x + 1) < 1e-9);
  const rand = mulberry32(8);
  for (let i = 0; i < 300; i++) {
    const big = randomConvexPolygon(rand, 0, 80);
    const small = randomConvexPolygon(rand, 3, 8).map((p) => ({ x: p.x * 0.2, y: p.y * 0.2 }));
    const res = collide(big, small);
    assert.strictEqual(res.colliding, true);
    assert.ok(Math.abs(res.depth - satQuery(big, small).depth) < 1e-6);
  }
});

test('contact points lie on both shapes within tolerance (at most two)', () => {
  const rand = mulberry32(4242);
  let n = 0;
  let two = 0;
  let fallbacks = 0;
  for (let i = 0; i < 4000; i++) {
    const [A, B] = randomPair(rand);
    const r = collide(A, B);
    if (!r.colliding || r.depth < TOUCH_BAND) continue;
    assert.ok(r.contacts.length >= 1 && r.contacts.length <= 2, 'contacts: ' + r.contacts.length);
    for (const c of r.contacts) {
      assert.ok(insideWithin(A, c, 1e-6), 'contact outside A');
      assert.ok(insideWithin(B, c, 1e-6), 'contact outside B');
      assert.ok(c.depth >= 0);
    }
    if (r.contacts.length === 2) two++;
    if (r.manifold.fallback) fallbacks++;
    n++;
  }
  assert.ok(n > 1500, 'checked ' + n);
  assert.ok(two > 100, 'face-face manifolds with two points occur: ' + two);
  assert.ok(fallbacks < n * 0.1, 'overlap-polygon fallback stays rare: ' + fallbacks + ' of ' + n);
});

test('box on box gives the expected two-point manifold', () => {
  const A = square(0, 0, 2);
  const B = square(1, 3.5, 2);
  const e = collide(A, B);
  assert.strictEqual(e.colliding, true);
  assert.ok(Math.abs(e.depth - 0.5) < 1e-9);
  assert.ok(Math.abs(e.normal.y - 1) < 1e-9);
  assert.strictEqual(e.contacts.length, 2);
  const xs = e.contacts.map((c) => c.x).sort((a, b) => a - b);
  assert.ok(Math.abs(xs[0] + 1) < 1e-9 && Math.abs(xs[1] - 2) < 1e-9, JSON.stringify(xs));
  for (const c of e.contacts) assert.ok(Math.abs(c.y - 1.5) < 1e-9);
  const direct = contactManifold(A, B, { x: 0, y: 1 });
  assert.strictEqual(direct.points.length, 2);
});

test('GJK records simplex steps that grow to a triangle around the origin', () => {
  const g = gjk(square(0, 0, 1), square(0.5, 0.25, 1));
  assert.strictEqual(g.intersect, true);
  assert.strictEqual(g.simplex.length, 3);
  assert.ok(g.steps.length >= 2);
  assert.ok(g.steps.every((s) => s.simplex.length >= 1 && s.simplex.length <= 3 && typeof s.note === 'string'));
  const tri = g.simplex;
  const s1 = V.cross(V.sub(tri[1], tri[0]), V.neg(tri[0]));
  const s2 = V.cross(V.sub(tri[2], tri[1]), V.neg(tri[1]));
  const s3 = V.cross(V.sub(tri[0], tri[2]), V.neg(tri[2]));
  assert.ok((s1 >= -1e-9 && s2 >= -1e-9 && s3 >= -1e-9) || (s1 <= 1e-9 && s2 <= 1e-9 && s3 <= 1e-9), 'origin inside simplex');
  const far = gjk(square(0, 0, 1), square(10, 0, 1));
  assert.strictEqual(far.intersect, false);
});

test('rotation invariance: depth is unchanged when both shapes rotate together', () => {
  const rand = mulberry32(12);
  for (let i = 0; i < 300; i++) {
    const [A, B] = randomPair(rand);
    const r1 = collide(A, B);
    if (!r1.colliding || r1.depth < TOUCH_BAND) continue;
    const t = rand() * Math.PI * 2;
    const rot = (poly) => transformPolygon(poly, 0, 0, t);
    const r2 = collide(rot(A), rot(B));
    assert.strictEqual(r2.colliding, true);
    assert.ok(Math.abs(r1.depth - r2.depth) < 1e-6);
  }
});

test('source files stay ASCII and the module exposes mount', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.join(__dirname, '..');
  for (const f of ['assets/js/gjk-epa-collision-lab.js', 'assets/css/gjk-epa-collision-lab.css', 'scripts/test-gjk-epa-collision-lab.js']) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    for (let i = 0; i < text.length; i++) assert.ok(text.charCodeAt(i) < 128, f + ' has a non-ASCII character at ' + i);
  }
  assert.strictEqual(typeof lab.mount, 'function');
  assert.ok(typeof rectangle(2, 1) === 'object');
});
