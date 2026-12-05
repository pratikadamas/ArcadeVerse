'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../assets/js/mach-cone-wavefront.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' got ' + a + ' expected ' + b);

test('Mach angle is asin(1/M) with sin(mu) * M = 1', () => {
  near(M.machAngleDeg(2), 30, 1e-12);
  near(M.machAngleDeg(1), 90, 1e-12);
  near(M.machAngle(Math.SQRT2), Math.PI / 4, 1e-12);
  for (let m = 1.01; m <= 2.5; m += 0.01) {
    near(Math.sin(M.machAngle(m)) * m, 1, 1e-12);
    near(M.machAngle(m), Math.asin(1 / m), 0);
    near(M.machFromAngle(M.machAngle(m)), m, 1e-9);
  }
  assert.ok(Number.isNaN(M.machAngle(0.99)));
  assert.ok(Number.isNaN(M.machAngle(0.2)));
});

test('Mach angle shrinks monotonically as M grows', () => {
  let prev = Infinity;
  for (let m = 1; m <= 2.5; m += 0.05) {
    const a = M.machAngle(m);
    assert.ok(a < prev + 1e-15);
    prev = a;
  }
});

test('Doppler factor: exact textbook values', () => {
  near(M.dopplerAxial(0.5, true), 2, 1e-12);
  near(M.dopplerAxial(0.5, false), 2 / 3, 1e-12);
  near(M.dopplerFactor(0.7, 0), 1, 0);
  // c = 343 m/s, source 34.3 m/s toward listener: f' = f * c / (c - v)
  near(M.dopplerAxial(34.3 / 343, true), 343 / (343 - 34.3), 1e-12);
  near(M.dopplerAxial(34.3 / 343, false), 343 / (343 + 34.3), 1e-12);
  assert.equal(M.dopplerFactor(1, 1), Infinity);
  // raises on approach, lowers on recession, for every subsonic M
  for (let m = 0.2; m < 1; m += 0.05) {
    assert.ok(M.dopplerAxial(m, true) > 1);
    assert.ok(M.dopplerAxial(m, false) < 1);
  }
});

test('regime classification and clamping', () => {
  assert.equal(M.regime(0.2), 'subsonic');
  assert.equal(M.regime(0.9999), 'subsonic');
  assert.equal(M.regime(1), 'sonic');
  assert.equal(M.regime(1.0001), 'supersonic');
  assert.equal(M.regime(2.5), 'supersonic');
  assert.equal(M.clampMach(0), 0.2);
  assert.equal(M.clampMach(9), 2.5);
  assert.equal(M.clampMach(NaN), 1);
  assert.equal(M.clampMach(1.3), 1.3);
});

test('retarded time satisfies |L - x(te)| = t - te (subsonic, 3000 random cases)', () => {
  const rnd = M.mulberry32(2398);
  for (let i = 0; i < 3000; i++) {
    const m = 0.2 + rnd() * 0.79;
    const t = -5 + rnd() * 20;
    const L = { x: -12 + rnd() * 24, y: -8 + rnd() * 16 };
    const roots = M.retardedTimes({ mach: m, t: t, listener: L });
    assert.equal(roots.length, 1, 'subsonic has exactly one arrival');
    const r = roots[0];
    const dist = Math.hypot(L.x - m * r.te, L.y);
    near(dist, t - r.te, 1e-8, 'residual');
    assert.ok(r.ratio > 0);
    assert.ok(!r.reversed);
  }
});

test('ratio equals the numerical derivative d te / d t_obs', () => {
  const rnd = M.mulberry32(77);
  for (let i = 0; i < 1500; i++) {
    const m = 0.2 + rnd() * 2.3;
    if (Math.abs(m - 1) < 0.03) continue;
    const t = 4 + rnd() * 10;
    const L = { x: -9 + rnd() * 18, y: -6 + rnd() * 12 };
    M.retardedTimes({ mach: m, t: t, listener: L }).forEach((r) => {
      const tobs = (te) => te + Math.hypot(L.x - m * te, L.y);
      const h = 1e-6;
      const slope = (tobs(r.te + h) - tobs(r.te - h)) / (2 * h);
      near(1 / slope, r.ratio, 1e-5 * Math.max(1, Math.abs(r.ratio)));
      near(tobs(r.te), t, 1e-8);
    });
  }
});

test('on-axis listeners hear exactly 1/(1-M) ahead and 1/(1+M) behind', () => {
  for (let i = 2; i <= 9; i++) {
    const m = i / 10;
    const t = 6;
    const ahead = M.retardedTimes({ mach: m, t: 50 - 10 * (1 - m), listener: { x: 50, y: 0 } });
    assert.equal(ahead.length, 1);
    near(ahead[0].ratio, 1 / (1 - m), 1e-9);
    const behind = M.retardedTimes({ mach: m, t: t, listener: { x: -50, y: 0 } });
    assert.equal(behind.length, 1);
    near(behind[0].ratio, 1 / (1 + m), 1e-9);
    near(behind[0].pitch, M.dopplerAxial(m, false), 1e-9);
  }
});

test('broadside listener hears the source pitch only at emission angle 90 degrees', () => {
  const m = 0.6;
  // listener directly above the emission point: cos(phi) = 0 at emission
  const L = { x: 0, y: 3 };
  // emission at te = 0 reaches L at t = 3
  const r = M.retardedTimes({ mach: m, t: 3, listener: L })[0];
  near(r.te, 0, 1e-12);
  near(r.ratio, 1, 1e-12);
});

test('sonic source: exact arrival, receding ratio 1/2, nothing ahead', () => {
  const t = 5;
  const behind = M.retardedTimes({ mach: 1, t: t, listener: { x: -3, y: 0 } });
  assert.equal(behind.length, 1);
  near(behind[0].te, (t + -3) / 2, 1e-12);
  near(behind[0].ratio, 0.5, 1e-12);
  const ahead = M.retardedTimes({ mach: 1, t: t, listener: { x: 7, y: 0 } });
  assert.equal(ahead.length, 0);
});

test('supersonic: arrival count equals the inside-cone test (4000 random cases)', () => {
  const rnd = M.mulberry32(4242);
  let inside = 0;
  let outside = 0;
  for (let i = 0; i < 4000; i++) {
    const m = 1.05 + rnd() * 1.45;
    const t = 2 + rnd() * 10;
    const L = { x: -25 + rnd() * 40, y: -10 + rnd() * 20 };
    const tip = { x: M.emitterX(m, t), y: 0 };
    const roots = M.retardedTimes({ mach: m, t: t, listener: L });
    const inCone = M.insideCone(m, tip, L);
    if (inCone) {
      inside++;
      assert.equal(roots.length, 2, 'inside cone gets two arrivals');
      roots.forEach((r) => near(Math.hypot(L.x - m * r.te, L.y), t - r.te, 1e-7));
      assert.equal(roots.filter((r) => r.reversed).length, 1, 'exactly one reversed arrival');
      roots.forEach((r) => assert.ok(Math.sign(r.ratio) === Math.sign(1 - m * r.cosPhi)));
    } else {
      outside++;
      assert.equal(roots.length, 0, 'outside cone hears nothing');
    }
  }
  assert.ok(inside > 300 && outside > 300, 'both branches exercised: ' + inside + '/' + outside);
});

test('Mach lines are tangent to every wavefront: distance from centre equals radius', () => {
  for (let m = 1.02; m <= 2.5; m += 0.07) {
    const t = 9;
    const tip = { x: M.emitterX(m, t), y: 0 };
    const edges = M.machConeEdges(m, tip);
    near(edges.mu, Math.asin(1 / m), 1e-15);
    const fronts = M.wavefronts({ mach: m, t: t, period: 0.4, maxRadius: 20 });
    assert.ok(fronts.length > 30);
    fronts.forEach((f) => {
      // the circle centre sits behind the tip on the axis, so its distance to
      // each cone line is the (negative) signed distance; magnitude == radius
      const c = { x: f.cx, y: f.cy };
      near(-M.distanceToConeLine(edges, c, 'upper'), f.r, 1e-9, 'upper');
      near(-M.distanceToConeLine(edges, c, 'lower'), f.r, 1e-9, 'lower');
      const tp = M.tangentPoints(m, f);
      near(M.distanceToConeLine(edges, tp.upper, 'upper'), 0, 1e-9, 'tangent upper on line');
      near(M.distanceToConeLine(edges, tp.lower, 'lower'), 0, 1e-9, 'tangent lower on line');
      near(Math.hypot(tp.upper.x - f.cx, tp.upper.y - f.cy), f.r, 1e-9, 'tangent on circle');
    });
  }
});

test('every wavefront lies inside the Mach wedge (the cone is the envelope)', () => {
  for (const m of [1.1, 1.5, 2, 2.5]) {
    const t = 7;
    const tip = { x: M.emitterX(m, t), y: 0 };
    const edges = M.machConeEdges(m, tip);
    M.wavefronts({ mach: m, t: t, period: 0.5, maxRadius: 15 }).forEach((f) => {
      for (let k = 0; k < 360; k++) {
        const a = (k * Math.PI) / 180;
        const p = { x: f.cx + f.r * Math.cos(a), y: f.cy + f.r * Math.sin(a) };
        assert.ok(M.distanceToConeLine(edges, p, 'upper') <= 1e-9);
        assert.ok(M.distanceToConeLine(edges, p, 'lower') <= 1e-9);
      }
    });
  }
});

test('regimes: source is inside, on, or outside every wavefront for M < 1, = 1, > 1', () => {
  const t = 8;
  const check = (m, cmp) => {
    const tip = M.emitterX(m, t);
    M.wavefronts({ mach: m, t: t, period: 0.4, maxRadius: 12 }).forEach((f) => {
      if (f.r < 1e-6) return;
      cmp(Math.abs(tip - f.cx), f.r);
    });
  };
  check(0.6, (d, r) => assert.ok(d < r, 'subsonic: source inside each ring'));
  check(1, (d, r) => near(d, r, 1e-9, 'sonic: source on each ring'));
  check(1.8, (d, r) => assert.ok(d > r, 'supersonic: source outside each ring'));
  assert.equal(M.machConeEdges(0.6, { x: 0, y: 0 }), null);
  const sonic = M.machConeEdges(1, { x: 0, y: 0 });
  near(sonic.mu, Math.PI / 2, 1e-12);
});

test('wavefront list is deterministic, centred on the emission point, radius = t - te', () => {
  const a = M.wavefronts({ mach: 1.4, t: 5.3, period: 0.4, maxRadius: 10 });
  const b = M.wavefronts({ mach: 1.4, t: 5.3, period: 0.4, maxRadius: 10 });
  assert.deepEqual(a, b);
  a.forEach((f) => {
    near(f.r, 5.3 - f.te, 1e-12);
    near(f.cx, 1.4 * f.te, 1e-12);
    near(f.te, f.k * 0.4, 1e-12);
    assert.ok(f.r >= 0 && f.r <= 10);
  });
  for (let i = 1; i < a.length; i++) near(a[i - 1].te - a[i].te, 0.4, 1e-12);
  const shifted = M.wavefronts({ mach: 1.4, t: 5.3, period: 0.4, maxRadius: 10, x0: 3, y0: 1 });
  near(shifted[0].cx - a[0].cx, 3, 1e-12);
  assert.equal(shifted[0].cy, 1);
});

test('describeListener wording covers silent, single and two-arrival cases', () => {
  assert.match(M.describeListener(2, [], 440), /Silent/);
  const one = M.retardedTimes({ mach: 0.5, t: 45, listener: { x: 50, y: 0 } });
  assert.match(M.describeListener(0.5, one, 440), /2\.000x = 880 Hz \(raised\)/);
  const two = M.retardedTimes({ mach: 2, t: 6, listener: { x: 0, y: 1 } });
  assert.equal(two.length, 2);
  assert.match(M.describeListener(2, two, 440), /Two arrivals/);
  assert.match(M.describeListener(2, two, 440), /time-reversed/);
});

test('module exposes mount and is ASCII only', () => {
  assert.equal(typeof M.mount, 'function');
  const fs = require('node:fs');
  const path = require('node:path');
  ['../assets/js/mach-cone-wavefront.js', '../assets/css/mach-cone-wavefront.css', 'test-mach-cone-wavefront.js']
    .forEach((rel) => {
      const buf = fs.readFileSync(path.join(__dirname, rel));
      for (const byte of buf) assert.ok(byte < 128, rel + ' contains non-ASCII byte');
    });
});
