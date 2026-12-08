'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../assets/js/schroeder-crest-lab.js');

const { harmonicAmps, phasesFor, periodWaveform, crestFactor, crestDb, harmonicMagnitudes, minimizeCrest,
  periodicWaveCoeffs, analyze, rms, peakAbs } = S;

const sumSq = (a) => a.reduce((s, v) => s + v * v, 0);

describe('Schroeder phase rule', () => {
  it('phi_k = -pi k (k - 1) / N for k = 1..N', () => {
    const N = 16, ph = phasesFor('schroeder', N);
    for (let k = 1; k <= N; k++) assert.ok(Math.abs(ph[k - 1] - (-Math.PI * k * (k - 1)) / N) < 1e-12);
    assert.equal(ph[0], -0);
  });

  it('zero mode returns all zeros and random is seed deterministic in [0, 2 pi)', () => {
    assert.ok(phasesFor('zero', 10).every((v) => v === 0));
    const a = phasesFor('random', 20, { seed: 5 }), b = phasesFor('random', 20, { seed: 5 }), c = phasesFor('random', 20, { seed: 6 });
    assert.deepEqual(Array.from(a), Array.from(b));
    assert.notDeepEqual(Array.from(a), Array.from(c));
    for (const v of a) assert.ok(v >= 0 && v < 2 * Math.PI);
  });

  it('the chirp scale multiplies the quadratic phase', () => {
    const a = phasesFor('schroeder', 12, { c: 1 }), b = phasesFor('schroeder', 12, { c: -0.5 });
    for (let k = 0; k < 12; k++) assert.ok(Math.abs(b[k] - -0.5 * a[k]) < 1e-12);
  });
});

describe('identical magnitude spectrum, strictly lower Schroeder crest factor', () => {
  for (const N of [8, 16, 32, 64]) {
    it('flat multisine with N = ' + N, () => {
      const P = 960, amps = harmonicAmps(N, 'flat');
      const zero = periodWaveform(P, amps, phasesFor('zero', N));
      const rand = periodWaveform(P, amps, phasesFor('random', N, { seed: 3 }));
      const sch = periodWaveform(P, amps, phasesFor('schroeder', N));
      const mz = harmonicMagnitudes(zero, N), mr = harmonicMagnitudes(rand, N), ms = harmonicMagnitudes(sch, N);
      for (let k = 0; k < N; k++) {
        assert.ok(Math.abs(mz[k] - amps[k]) < 1e-9, 'zero bin ' + k);
        assert.ok(Math.abs(mr[k] - mz[k]) < 1e-9, 'random bin ' + k);
        assert.ok(Math.abs(ms[k] - mz[k]) < 1e-9, 'schroeder bin ' + k);
      }
      assert.ok(crestFactor(sch) < crestFactor(zero), 'schroeder ' + crestFactor(sch) + ' zero ' + crestFactor(zero));
      assert.ok(crestFactor(sch) < crestFactor(rand), 'schroeder ' + crestFactor(sch) + ' random ' + crestFactor(rand));
    });
  }

  it('Schroeder beats random phase for 20 different random seeds (N = 32)', () => {
    const amps = harmonicAmps(32, 'flat');
    const sch = crestFactor(periodWaveform(960, amps, phasesFor('schroeder', 32)));
    for (let seed = 1; seed <= 20; seed++) {
      const r = crestFactor(periodWaveform(960, amps, phasesFor('random', 32, { seed })));
      assert.ok(sch < r, 'seed ' + seed + ' random ' + r + ' schroeder ' + sch);
    }
  });

  it('zero phase crest factor equals sqrt(2N) for a flat multisine', () => {
    for (const N of [4, 9, 25]) {
      const x = periodWaveform(1200, harmonicAmps(N, 'flat'), phasesFor('zero', N));
      assert.ok(Math.abs(crestFactor(x) - Math.sqrt(2 * N)) < 1e-9);
    }
  });

  it('Schroeder crest factor stays below 2 (6 dB) for N >= 8 and far below zero phase', () => {
    for (const N of [8, 16, 32, 64]) {
      const r = analyze({ N, period: 960 });
      assert.ok(r.modes.schroeder.cf < 2, 'N=' + N + ' cf ' + r.modes.schroeder.cf);
      assert.ok(r.modes.zero.db - r.modes.schroeder.db > 5);
    }
  });

  it('other amplitude shapes keep identical magnitudes and still beat zero phase', () => {
    for (const shape of ['sqrt', 'inverse']) {
      const r = analyze({ N: 32, shape, period: 960 });
      const mz = harmonicMagnitudes(r.modes.zero.wave, 32), ms = harmonicMagnitudes(r.modes.schroeder.wave, 32);
      for (let k = 0; k < 32; k++) assert.ok(Math.abs(mz[k] - ms[k]) < 1e-9);
      assert.ok(r.modes.schroeder.cf < r.modes.zero.cf);
    }
  });

  it('rms is identical across modes (same power, different peaks)', () => {
    const r = analyze({ N: 24, period: 960 });
    const a = r.modes.zero.rms;
    assert.ok(Math.abs(r.modes.random.rms - a) < 1e-9 && Math.abs(r.modes.schroeder.rms - a) < 1e-9);
    assert.ok(Math.abs(a * a - sumSq(r.amps) / 2) < 1e-9);
    assert.ok(r.modes.zero.peak > r.modes.random.peak && r.modes.random.peak > r.modes.schroeder.peak);
  });
});

describe('crest factor helpers', () => {
  it('a sine has crest factor sqrt 2 (3.01 dB)', () => {
    const x = periodWaveform(400, Float64Array.of(1), Float64Array.of(0));
    assert.ok(Math.abs(crestFactor(x) - Math.SQRT2) < 1e-9);
    assert.ok(Math.abs(crestDb(x) - 3.0103) < 1e-3);
  });

  it('a constant signal has crest factor 1 and silence has 0', () => {
    assert.equal(crestFactor(new Float64Array(10).fill(0.5)), 1);
    assert.equal(crestFactor(new Float64Array(10)), 0);
  });

  it('peak and rms agree with brute force', () => {
    const x = Float64Array.of(1, -3, 2, 0);
    assert.equal(peakAbs(x), 3);
    assert.ok(Math.abs(rms(x) - Math.sqrt(14 / 4)) < 1e-12);
  });

  it('a pure time shift of the waveform does not change magnitudes', () => {
    const amps = harmonicAmps(10, 'flat'), x = periodWaveform(320, amps, phasesFor('schroeder', 10));
    const y = new Float64Array(320);
    for (let i = 0; i < 320; i++) y[i] = x[(i + 37) % 320];
    const mx = harmonicMagnitudes(x, 10), my = harmonicMagnitudes(y, 10);
    for (let k = 0; k < 10; k++) assert.ok(Math.abs(mx[k] - my[k]) < 1e-9);
    assert.ok(Math.abs(crestFactor(x) - crestFactor(y)) < 1e-12);
  });
});

describe('minimizer and Web Audio coefficients', () => {
  it('the best chirp scale is close to the Schroeder value of 1 and beats c = 0', () => {
    const amps = harmonicAmps(32, 'flat');
    const best = minimizeCrest(32, amps, { lo: 0, hi: 2, steps: 80 });
    assert.ok(Math.abs(best.c - 1) < 0.15, 'best c ' + best.c);
    assert.ok(best.cf < 1.8);
    assert.ok(best.cf < best.curve[0].cf / 3);
    assert.equal(best.curve.length, 81);
  });

  it('c and -c give the same crest factor (time-reversed chirp)', () => {
    const amps = harmonicAmps(24, 'flat');
    const a = crestFactor(periodWaveform(960, amps, phasesFor('schroeder', 24, { c: 0.8 })));
    const b = crestFactor(periodWaveform(960, amps, phasesFor('schroeder', 24, { c: -0.8 })));
    assert.ok(Math.abs(a - b) < 1e-9);
  });

  it('periodic wave coefficients reproduce the synthesised waveform', () => {
    const N = 12, amps = harmonicAmps(N, 'sqrt'), ph = phasesFor('schroeder', N);
    const { real, imag } = periodicWaveCoeffs(amps, ph);
    const P = 240, x = periodWaveform(P, amps, ph);
    assert.equal(real.length, N + 1);
    assert.equal(real[0], 0);
    for (let n = 0; n < P; n += 7) {
      let v = 0;
      for (let k = 1; k <= N; k++) v += real[k] * Math.cos((2 * Math.PI * k * n) / P) + imag[k] * Math.sin((2 * Math.PI * k * n) / P);
      assert.ok(Math.abs(v - x[n]) < 1e-5, 'sample ' + n);
    }
  });

  it('harmonicAmps keeps the same total power for every shape', () => {
    for (const shape of S.SHAPES) assert.ok(Math.abs(sumSq(harmonicAmps(20, shape)) - 20) < 1e-9);
  });
});
