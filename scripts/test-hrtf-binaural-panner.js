'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../assets/js/hrtf-binaural-panner.js');

const { woodworthItd, lateralAngle, earAngles, headShadowAlpha, headShadowCoeffs, biquadPeaking, biquadHighShelf,
  pinnaNotches, rearShelfDb, response, earResponseDb, renderBinaural, BinauralPanner, FractionalDelay, wrapAz } = H;

const A_OVER_C = H.HEAD_RADIUS / H.SOUND_SPEED;
const SR = 48000;

function noise(n, seed) {
  let s = seed >>> 0;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; x[i] = (s / 4294967296) * 2 - 1; }
  return x;
}

/** Lag (samples, positive = b later than a) maximising cross-correlation, with parabolic refinement. */
function lagOf(a, b, maxLag) {
  let best = 0, bestV = -Infinity;
  const corr = (l) => { let s = 0; for (let i = maxLag; i < a.length - maxLag; i++) s += a[i] * b[i + l]; return s; };
  for (let l = -maxLag; l <= maxLag; l++) { const v = corr(l); if (v > bestV) { bestV = v; best = l; } }
  const y0 = corr(best - 1), y1 = bestV, y2 = corr(best + 1);
  return best + (0.5 * (y0 - y2)) / (y0 - 2 * y1 + y2);
}

describe('Woodworth ITD', () => {
  it('is exactly zero at 0 degrees azimuth (and 180, directly behind)', () => {
    assert.equal(woodworthItd(0, 0), 0);
    assert.ok(Math.abs(woodworthItd(180, 0)) < 1e-12);
  });

  it('the left and right delays are both zero at 0 degrees in the panner', () => {
    const p = new BinauralPanner(SR);
    p.setPosition(0, 0);
    assert.equal(p.delayL, H.BASE_DELAY);
    assert.equal(p.delayR, H.BASE_DELAY);
  });

  it('is odd symmetric: itd(-az) = -itd(az)', () => {
    for (const az of [5, 20, 45, 77, 90, 120, 170]) {
      for (const el of [0, 30, -45]) assert.ok(Math.abs(woodworthItd(az, el) + woodworthItd(-az, el)) < 1e-15);
    }
  });

  it('matches (a/c)(theta + sin theta) at known angles', () => {
    for (const deg of [10, 30, 60, 90]) {
      const t = (deg * Math.PI) / 180;
      assert.ok(Math.abs(woodworthItd(deg, 0) - A_OVER_C * (t + Math.sin(t))) < 1e-15);
    }
    assert.ok(Math.abs(woodworthItd(90, 0) * 1e6 - 655.8) < 0.2);
  });

  it('front and back mirror positions share the same ITD (cone of confusion)', () => {
    for (const az of [15, 40, 80]) assert.ok(Math.abs(woodworthItd(az, 0) - woodworthItd(180 - az, 0)) < 1e-12);
  });

  it('grows monotonically from 0 to 90 degrees and shrinks with elevation', () => {
    let prev = -1;
    for (let az = 0; az <= 90; az += 5) { const v = woodworthItd(az, 0); assert.ok(v > prev); prev = v; }
    assert.ok(woodworthItd(60, 50) < woodworthItd(60, 0));
    assert.ok(Math.abs(woodworthItd(60, 90)) < 1e-12);
  });

  it('wrapAz folds angles into (-180, 180]', () => {
    assert.equal(wrapAz(190), -170);
    assert.equal(wrapAz(-190), 170);
    assert.equal(wrapAz(180), 180);
    assert.equal(wrapAz(540), 180);
  });

  it('rendered impulse delay (filters off) equals the ITD in samples', () => {
    const x = noise(8192, 3);
    for (const az of [30, 60, 90, -45]) {
      const r = renderBinaural(x, az, 0, SR, { filters: false });
      const lag = lagOf(r.right, r.left, 60); // left later than right when az > 0
      assert.ok(Math.abs(lag - woodworthItd(az, 0) * SR) < 0.15, 'az ' + az + ' lag ' + lag + ' want ' + woodworthItd(az, 0) * SR);
    }
  });

  it('fractional delay line reproduces a sine with the requested delay', () => {
    const d = new FractionalDelay(), f = 0.02, delay = 17.37;
    let err = 0;
    for (let i = 0; i < 400; i++) {
      const y = d.process(Math.sin(2 * Math.PI * f * i), delay);
      if (i > 40) err = Math.max(err, Math.abs(y - Math.sin(2 * Math.PI * f * (i - delay))));
    }
    assert.ok(err < 1e-4, 'error ' + err);
  });
});

describe('head shadow ILD', () => {
  it('has unity gain at DC and gain alpha at high frequency for every angle', () => {
    for (const th of [0, 45, 90, 135, 180]) {
      const c = headShadowCoeffs(th, SR);
      assert.ok(Math.abs(response([c], 1e-3, SR) - 1) < 1e-3);
      assert.ok(Math.abs(response([c], SR / 2, SR) - Math.abs((c.b[0] - c.b[1]) / (c.a[0] - c.a[1]))) < 1e-9);
      assert.ok(Math.abs(response([c], SR / 2 * 0.999, SR) - headShadowAlpha(th)) / headShadowAlpha(th) < 0.2);
    }
  });

  it('alpha is 2 facing the ear and 0.1 at 150 degrees', () => {
    assert.ok(Math.abs(headShadowAlpha(0) - 2) < 1e-12);
    assert.ok(Math.abs(headShadowAlpha(150) - 0.1) < 1e-12);
  });

  it('is symmetric between ears: left(az) equals right(-az)', () => {
    for (const az of [10, 50, 90, 130]) {
      for (const f of [500, 3000, 9000]) {
        assert.ok(Math.abs(earResponseDb(az, 0, 'left', f, SR) - earResponseDb(-az, 0, 'right', f, SR)) < 1e-9);
      }
    }
  });

  it('both ears are identical straight ahead', () => {
    for (const f of [200, 2000, 8000]) {
      assert.ok(Math.abs(earResponseDb(0, 0, 'left', f, SR) - earResponseDb(0, 0, 'right', f, SR)) < 1e-9);
    }
  });

  it('the near ear is louder than the far ear at high frequency and the gap grows with azimuth up to 70 degrees', () => {
    let prev = 0;
    for (const az of [15, 30, 45, 60, 70]) {
      const gap = earResponseDb(az, 0, 'right', 6000, SR) - earResponseDb(az, 0, 'left', 6000, SR);
      assert.ok(gap > prev, 'az ' + az + ' gap ' + gap);
      prev = gap;
    }
    assert.ok(prev > 12);
    // The Brown-Duda alpha(theta) turns back up beyond 150 degrees off axis, so the very last degrees flatten.
    assert.ok(earResponseDb(90, 0, 'right', 6000, SR) - earResponseDb(90, 0, 'left', 6000, SR) > 12);
  });

  it('low frequencies differ by much less than high frequencies (head is small at 200 Hz)', () => {
    const lo = earResponseDb(90, 0, 'right', 200, SR) - earResponseDb(90, 0, 'left', 200, SR);
    const hi = earResponseDb(90, 0, 'right', 8000, SR) - earResponseDb(90, 0, 'left', 8000, SR);
    assert.ok(lo < 3 && hi > 10 * lo);
  });

  it('rendered noise has more high-band energy in the near ear', () => {
    const x = noise(16384, 7);
    const r = renderBinaural(x, 90, 0, SR);
    const hp = (y) => { let p = 0, e = 0; for (let i = 0; i < y.length; i++) { const d = y[i] - p; p = y[i]; e += d * d; } return e; };
    assert.ok(hp(r.right) > 4 * hp(r.left));
  });
});

describe('pinna notches and rear shelf', () => {
  it('first notch frequency rises with elevation and is clamped', () => {
    let prev = 0;
    for (let el = -90; el <= 90; el += 15) { const f = pinnaNotches(el, SR)[0].f; assert.ok(f >= prev); prev = f; }
    assert.equal(pinnaNotches(0, SR)[0].f, 8000);
    assert.equal(pinnaNotches(-90, SR)[0].f, 4000);
    assert.equal(pinnaNotches(90, SR)[0].f, 12000);
  });

  it('the peaking design reaches its gain at the centre frequency', () => {
    for (const [f, g, q] of [[5000, -14, 4], [9000, -9, 3], [8000, 6, 2]]) {
      const c = biquadPeaking(f, g, q, SR);
      assert.ok(Math.abs(20 * Math.log10(response([c], f, SR)) - g) < 1e-6);
      assert.ok(Math.abs(response([c], 50, SR) - 1) < 0.01);
    }
  });

  it('the ear response shows a dip at the notch frequency that moves with elevation', () => {
    for (const el of [-30, 0, 30]) {
      const f = pinnaNotches(el, SR)[0].f;
      const at = earResponseDb(0, el, 'left', f, SR);
      assert.ok(at < earResponseDb(0, el, 'left', f * 0.6, SR) - 6, 'el ' + el);
    }
    assert.ok(earResponseDb(0, -30, 'left', pinnaNotches(-30, SR)[0].f, SR) < earResponseDb(0, 30, 'left', pinnaNotches(-30, SR)[0].f, SR) - 3);
  });

  it('rear sources lose high frequencies, front sources do not', () => {
    assert.equal(rearShelfDb(0, 0), -0);
    assert.ok(Math.abs(rearShelfDb(180, 0) + 5) < 1e-12);
    const sh = biquadHighShelf(3000, -5, SR);
    assert.ok(Math.abs(20 * Math.log10(response([sh], 15000, SR)) + 5) < 0.5);
    assert.ok(Math.abs(response([sh], 100, SR) - 1) < 0.01);
    assert.ok(earResponseDb(180, 0, 'left', 10000, SR) < earResponseDb(0, 0, 'left', 10000, SR) - 3);
  });
});

describe('geometry helpers and panner', () => {
  it('lateral angle and ear angles agree at the cardinal directions', () => {
    assert.ok(Math.abs(lateralAngle(90, 0) - Math.PI / 2) < 1e-12);
    assert.ok(Math.abs(lateralAngle(0, 0)) < 1e-12);
    const e = earAngles(90, 0);
    assert.ok(Math.abs(e.right) < 1e-6 && Math.abs(e.left - 180) < 1e-6);
    const f = earAngles(0, 0);
    assert.ok(Math.abs(f.left - 90) < 1e-9 && Math.abs(f.right - 90) < 1e-9);
  });

  it('far ear is delayed: source on the right delays the left ear only', () => {
    const p = new BinauralPanner(SR);
    p.setPosition(60, 0);
    assert.ok(p.delayL > p.delayR && p.delayR === H.BASE_DELAY);
    p.setPosition(-60, 0);
    assert.ok(p.delayR > p.delayL && p.delayL === H.BASE_DELAY);
  });

  it('streaming output is finite and stable while the source orbits', () => {
    const p = new BinauralPanner(SR), o = [0, 0], x = noise(20000, 9);
    let peak = 0;
    for (let i = 0; i < x.length; i++) {
      if (i % 256 === 0) p.setPosition((i / 256) * 7, Math.sin(i / 3000) * 60);
      p.process(x[i], o);
      assert.ok(Number.isFinite(o[0]) && Number.isFinite(o[1]));
      peak = Math.max(peak, Math.abs(o[0]), Math.abs(o[1]));
    }
    assert.ok(peak < 10, 'peak ' + peak);
  });

  it('centre source gives identical left and right signals', () => {
    const x = noise(4096, 11), r = renderBinaural(x, 0, 0, SR);
    for (let i = 0; i < x.length; i++) assert.ok(Math.abs(r.left[i] - r.right[i]) < 1e-12);
  });
});
