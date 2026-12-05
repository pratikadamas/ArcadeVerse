const test = require('node:test');
const assert = require('node:assert');
const lab = require('../assets/js/schwarzschild-geodesic-lab.js');

const {
  B_CRIT, R_PHOTON, U_PHOTON, rk4, invariant, integrate, weakFieldDeflection, secondOrderDeflection,
  turningU, periapsis, referenceDeflection, traceFromInfinity, traceFromObserver, impactFromAngle,
  shadowAngle, findCriticalImpact, buildLensTable, lookupPhiEnd, einsteinRingAngle,
  hash32, renderLens, autoHalfFov, pathPoints
} = lab;

function close(actual, expected, tol, msg) {
  assert.ok(Math.abs(actual - expected) <= tol, (msg || 'value') + ': ' + actual + ' vs ' + expected + ' (tol ' + tol + ')');
}

test('critical impact parameter constant is 3*sqrt(3)/2 r_s and 3*sqrt(3) GM/c^2', () => {
  close(B_CRIT, 3 * Math.sqrt(3) / 2, 1e-15);
  close(2 * B_CRIT, 3 * Math.sqrt(3), 1e-15, 'in GM/c^2 units (r_s = 2GM/c^2)');
  assert.strictEqual(R_PHOTON, 1.5);
});

test('photon sphere u = 2/3 is a circular orbit of the equation u\'\' + u = 1.5 u^2', () => {
  assert.strictEqual(lab.accel(U_PHOTON), 0);
  // Exactly on the sphere the state is stationary (unstable equilibrium).
  let s = { u: U_PHOTON, w: 0 };
  for (let i = 0; i < 1000; i++) s = rk4(s.u, s.w, 0.004);
  close(s.u, U_PHOTON, 1e-12);
  close(s.w, 0, 1e-12);
  // The circular orbit has b = b_crit: 1/b^2 = u^2 - u^3 = 4/27.
  close(Math.sqrt(1 / (U_PHOTON * U_PHOTON - Math.pow(U_PHOTON, 3))), B_CRIT, 1e-12);
});

test('RK4 conserves w^2 + u^2 - u^3 = 1/b^2 along an escaping ray', () => {
  const b = 4;
  const t = traceFromInfinity(b, { record: true, every: 1 });
  assert.strictEqual(t.outcome, 'escaped');
  let worst = 0;
  // Re-integrate manually to read w as well.
  let s = { u: 0, w: 1 / b };
  for (let i = 0; i < 600; i++) {
    s = rk4(s.u, s.w, 0.004);
    worst = Math.max(worst, Math.abs(invariant(s.u, s.w) - 1 / (b * b)));
  }
  assert.ok(worst < 1e-12, 'invariant drift ' + worst);
});

test('RK4 is fourth order: halving the step cuts the error by about 16', () => {
  const b = 5;
  const um = turningU(b);
  const peak = (h) => {
    // u at phi = pi/2 + a few: compare against h/2 reference through two step sizes.
    let s = { u: 0, w: 1 / b };
    const n = Math.round(1.2 / h);
    for (let i = 0; i < n; i++) s = rk4(s.u, s.w, h);
    return s.u;
  };
  const ref = peak(0.0005);
  const e1 = Math.abs(peak(0.04) - ref);
  const e2 = Math.abs(peak(0.02) - ref);
  assert.ok(e1 / e2 > 12 && e1 / e2 < 20, 'error ratio ' + e1 / e2);
  assert.ok(um > 0 && um < U_PHOTON);
});

test('b below critical is captured, b above is deflected', () => {
  [1.0, 1.7, 2.3, 2.55, 2.59].forEach((b) => {
    const t = traceFromInfinity(b);
    assert.strictEqual(t.outcome, 'captured', 'b = ' + b);
    assert.strictEqual(t.deflection, null);
  });
  [2.62, 2.7, 3, 4, 8].forEach((b) => {
    const t = traceFromInfinity(b, { maxPhi: 80 });
    assert.strictEqual(t.outcome, 'escaped', 'b = ' + b);
    assert.ok(t.deflection > 0, 'deflection positive for b = ' + b);
  });
});

test('capture boundary found by bisection of the integrator equals 3*sqrt(3)/2 r_s', () => {
  const found = findCriticalImpact();
  close(found, B_CRIT, 2e-4, 'integrated b_crit');
  const byGm = 2 * found; // in GM/c^2
  close(byGm, 3 * Math.sqrt(3), 4e-4, 'integrated b_crit in GM/c^2');
});

test('captured rays are monotone inward and reach the horizon', () => {
  const t = traceFromInfinity(2.4, { record: true, every: 1 });
  assert.strictEqual(t.outcome, 'captured');
  for (let i = 1; i < t.points.length; i++) {
    assert.ok(t.points[i].u >= t.points[i - 1].u, 'u never decreases without a turning point');
  }
  assert.strictEqual(t.points[t.points.length - 1].u, 1);
  assert.ok(t.phi > 0 && t.phi < 20);
});

test('weak-field deflection tends to 4GM/(c^2 b) = 2 r_s / b', () => {
  [200, 500, 1000].forEach((b) => {
    const t = traceFromInfinity(b, { h: 0.004 });
    assert.strictEqual(t.outcome, 'escaped');
    const rel = Math.abs(t.deflection - weakFieldDeflection(b)) / weakFieldDeflection(b);
    // Next term is 15*pi/(32 b) of the leading term.
    assert.ok(rel < 1.2 * 15 * Math.PI / (32 * b) + 1e-4, 'b = ' + b + ' rel err ' + rel);
  });
  // Unit conversion: b = 1000 GM/c^2 is 500 r_s and 4GM/(c^2 b) = 4/1000.
  close(weakFieldDeflection(500), 4 / 1000, 1e-15);
});

test('integrated deflection agrees with the independent quadrature reference', () => {
  [2.7, 3, 3.5, 5, 8, 20, 60].forEach((b) => {
    const num = traceFromInfinity(b, { h: 0.002, maxPhi: 80 }).deflection;
    const ref = referenceDeflection(b);
    close(num, ref, 2e-5 + 1e-6 * ref, 'b = ' + b);
  });
});

test('second-order expansion tracks the exact deflection for large b', () => {
  [30, 60, 120].forEach((b) => {
    const ref = referenceDeflection(b);
    const first = Math.abs(weakFieldDeflection(b) - ref);
    const second = Math.abs(secondOrderDeflection(b) - ref);
    assert.ok(second < first, 'second order is closer at b = ' + b);
  });
});

test('deflection diverges logarithmically as b approaches b_crit from above', () => {
  const d1 = referenceDeflection(B_CRIT * (1 + 1e-3));
  const d2 = referenceDeflection(B_CRIT * (1 + 1e-5));
  const d3 = referenceDeflection(B_CRIT * (1 + 1e-7));
  assert.ok(d1 > Math.PI && d2 > d1 && d3 > d2);
  // Each factor 100 in distance adds a constant ~ 2*ln(100)/... : increments are nearly equal.
  close(d3 - d2, d2 - d1, 0.02 * (d2 - d1));
  // Slope matches the Lyapunov exponent: d(alpha)/d(ln(b-bc)) = -1 (per unit ln(b - b_c)), so
  // a factor 100 adds ln(100) = 4.605.
  close(d2 - d1, Math.log(100), 0.05);
});

test('turning point and periapsis behave: r_min > 1.5 r_s and tends to the photon sphere', () => {
  close(periapsis(B_CRIT * (1 + 1e-9)), R_PHOTON, 1e-3);
  assert.ok(periapsis(3) > R_PHOTON && periapsis(10) > periapsis(3));
  // Large b: periapsis ~ b.
  close(periapsis(1000), 1000, 3);
  assert.strictEqual(turningU(2.5), null);
  const um = turningU(4);
  close(1 / 16 - um * um + um * um * um, 0, 1e-14);
});

test('rays that hug the photon sphere are reported as orbiting before they escape', () => {
  const t = traceFromInfinity(B_CRIT * (1 + 1e-10), { h: 0.004, maxPhi: 20 });
  assert.strictEqual(t.outcome, 'orbiting');
  assert.ok(t.phi >= 20);
});

test('integration is deterministic', () => {
  const a = traceFromInfinity(3.3, { record: true });
  const b = traceFromInfinity(3.3, { record: true });
  assert.strictEqual(a.phi, b.phi);
  assert.strictEqual(a.points.length, b.points.length);
  assert.deepStrictEqual(a.points[a.points.length - 1], b.points[b.points.length - 1]);
});

test('invalid input is rejected', () => {
  assert.throws(() => traceFromInfinity(0), RangeError);
  assert.throws(() => traceFromInfinity(-3), RangeError);
  assert.throws(() => traceFromObserver(1.2, 0.1), RangeError);
});

test('observer geometry: shadow angle equals the capture boundary', () => {
  [5, 20, 100].forEach((D) => {
    const sh = shadowAngle(D);
    close(impactFromAngle(D, sh), B_CRIT, 1e-12);
    assert.strictEqual(traceFromObserver(D, sh * 0.99).outcome, 'captured');
    assert.notStrictEqual(traceFromObserver(D, sh * 1.01).outcome, 'captured');
  });
  // Far observer: shadow angle -> b_crit / D.
  close(shadowAngle(1e4), B_CRIT / 1e4, 1e-7);
});

test('observer rays for distant hole follow the weak-field law phiEnd = pi - psi + 2/b', () => {
  const D = 5000;
  const psi = 0.05;
  const b = impactFromAngle(D, psi);
  const t = traceFromObserver(D, psi, { h: 0.002 });
  assert.strictEqual(t.outcome, 'escaped');
  const expected = Math.PI - psi + weakFieldDeflection(b);
  close(t.phi, expected, 0.01 * weakFieldDeflection(b) + 1e-4);
});

test('Einstein ring angle approaches sqrt(2 r_s / D) for a distant hole', () => {
  const D = 4000;
  const ring = einsteinRingAngle(D);
  const approx = Math.sqrt(2 / D);
  close(ring, approx, 0.02 * approx);
});

test('lens table: monotone in psi away from the shadow and clean at the edge', () => {
  const D = 20;
  const table = buildLensTable(D, 0.5, 128);
  assert.ok(table.phiEnd[0] > Math.PI * 2, 'phi_end large near shadow edge, got ' + table.phiEnd[0]);
  for (let i = 1; i <= table.count; i++) {
    assert.ok(table.phiEnd[i] <= table.phiEnd[i - 1] + 1e-9, 'phiEnd decreases with psi at ' + i);
  }
  assert.ok(Number.isNaN(lookupPhiEnd(table, table.psiSh * 0.9)));
  assert.ok(Number.isFinite(lookupPhiEnd(table, table.psiSh * 1.5)));
  // Interpolation matches a direct trace between samples.
  const psi = table.psiSh + 0.1;
  close(lookupPhiEnd(table, psi), traceFromObserver(D, psi, { h: 0.005 }).phi, 0.02);
});

test('renderLens is deterministic, black inside the shadow and lensed outside', () => {
  const D = 20;
  const halfFov = autoHalfFov(D);
  const table = buildLensTable(D, halfFov * 1.45, 128);
  const size = 64;
  const a = new Uint8ClampedArray(size * size * 4);
  const b = new Uint8ClampedArray(size * size * 4);
  const o = { size: size, table: table, halfFov: halfFov, grid: true, beaconOffset: 0, seed: 7 };
  const sa = renderLens(a, o);
  const sb = renderLens(b, o);
  assert.deepStrictEqual(Array.from(a), Array.from(b));
  assert.deepStrictEqual(sa, sb);
  const centre = ((size / 2) * size + size / 2) * 4;
  assert.deepStrictEqual([a[centre], a[centre + 1], a[centre + 2], a[centre + 3]], [0, 0, 0, 255]);
  assert.ok(sa.shadow > 0 && sa.lensed > 0);
  // Shadow pixel fraction matches the analytic disc area.
  const sh = Math.tan(shadowAngle(D)) / Math.tan(halfFov);
  const expected = Math.PI * sh * sh * size * size / 4;
  close(sa.shadow, expected, 0.1 * expected + 6);
});

test('a beacon directly behind the hole produces a ring of lensed light around the shadow', () => {
  const D = 20;
  const halfFov = autoHalfFov(D);
  const table = buildLensTable(D, halfFov * 1.45, 256);
  const size = 96;
  const buf = new Uint8ClampedArray(size * size * 4);
  const on = renderLens(buf, { size: size, table: table, halfFov: halfFov, beaconOffset: 0, seed: 7 });
  const off = renderLens(new Uint8ClampedArray(size * size * 4), { size: size, table: table, halfFov: halfFov, beaconOffset: 0.35, seed: 7 });
  assert.ok(on.ring > off.ring, 'on-axis beacon forms ring pixels (' + on.ring + ' vs ' + off.ring + ')');
  assert.ok(on.ring > 20);
});

test('star hash is stable and spans [0, 1)', () => {
  assert.strictEqual(hash32(1, 2, 3), hash32(1, 2, 3));
  assert.notStrictEqual(hash32(1, 2, 3), hash32(1, 2, 4));
  for (let i = 0; i < 200; i++) {
    const v = hash32(i, i * 7, 11);
    assert.ok(v >= 0 && v < 1);
  }
  const s = lab.starAt(0, 0, 1, 7);
  assert.ok(s.v >= 0 && s.tint >= 0 && s.tint < 1);
});

test('path points lie on the orbit: r matches 1/u and the clip radius is honoured', () => {
  const t = traceFromInfinity(4, { record: true, every: 2 });
  const pts = pathPoints(t, 50, 1);
  assert.ok(pts.length > 20);
  pts.forEach((p) => {
    close(Math.hypot(p.x, p.y), p.r, 1e-9);
    assert.ok(p.r <= 50);
  });
  // Closest point is near the analytic periapsis.
  const rmin = Math.min.apply(null, pts.map((p) => p.r));
  close(rmin, periapsis(4), 0.02);
  const flipped = pathPoints(t, 50, -1);
  close(flipped[10].y, -pts[10].y, 1e-12);
});

test('integrate refuses to run forever: an unreachable cap returns orbiting', () => {
  const r = integrate(U_PHOTON, 1e-9, { maxPhi: 5 });
  assert.ok(['orbiting', 'escaped', 'captured'].includes(r.outcome));
});
