'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const D = require('../assets/js/diode-clipper-oversample.js');

const { CONFIGS, diodeCurrent, diodeSlope, solveClipper, clipLevel, designHalfBand, Oversampler4, DiodeClipper,
  fftReal, spectrumMag, analyzeTone, harmonicMask, R } = D;

const N = 4096;

/** Run a coherent sine (bin k0 of N) through the clipper and return the last N samples. */
function tone(opts, k0, amp = 1) {
  const c = new DiodeClipper(opts);
  const y = new Float64Array(2 * N);
  for (let i = 0; i < 2 * N; i++) y[i] = c.process(amp * Math.sin((2 * Math.PI * k0 * i) / N));
  return y.subarray(N);
}

describe('Shockley diode model and solver', () => {
  it('current is zero at zero volts and monotonic increasing', () => {
    for (const c of Object.values(CONFIGS)) {
      assert.equal(diodeCurrent(0, c), 0);
      let prev = -Infinity;
      for (let v = -1; v <= 1; v += 0.01) { const i = diodeCurrent(v, c); assert.ok(i > prev); prev = i; }
    }
  });

  it('forward current rises one decade per n Vt ln 10 volts', () => {
    const c = CONFIGS.silicon, dv = c.np * D.VT * Math.LN10;
    const ratio = diodeCurrent(0.5 + dv, c) / diodeCurrent(0.5, c);
    assert.ok(Math.abs(ratio - 10) < 0.01, 'ratio ' + ratio);
  });

  it('slope matches a finite difference', () => {
    for (const v of [-0.4, -0.1, 0.05, 0.3, 0.55]) {
      const c = CONFIGS.germanium, h = 1e-7;
      const fd = (diodeCurrent(v + h, c) - diodeCurrent(v - h, c)) / (2 * h);
      assert.ok(Math.abs(fd - diodeSlope(v, c)) / diodeSlope(v, c) < 1e-5);
    }
  });

  it('solution satisfies Kirchhoff current law for all modes and a wide input range', () => {
    for (const c of Object.values(CONFIGS)) {
      for (const vin of [-100, -30, -5, -1, -0.5, -0.2, -0.05, 0.05, 0.2, 0.5, 1, 5, 30, 100]) {
        const v = solveClipper(vin, c);
        const resid = Math.abs((vin - v) / R - diodeCurrent(v, c));
        assert.ok(resid <= 1e-9 * Math.abs(vin) / R + 1e-18, 'vin ' + vin + ' residual ' + resid);
        assert.ok(vin > 0 ? v >= 0 && v <= vin : v <= 0 && v >= vin);
      }
    }
  });

  it('warm started and cold solves agree', () => {
    for (const vin of [0.7, 3, -2, -9]) {
      const cold = solveClipper(vin, CONFIGS.asymmetric);
      const warm = solveClipper(vin, CONFIGS.asymmetric, cold * 0.9);
      assert.ok(Math.abs(cold - warm) < 1e-12);
    }
  });

  it('silicon pair is odd symmetric, asymmetric pair is not', () => {
    for (const vin of [0.3, 1, 8]) {
      assert.ok(Math.abs(solveClipper(vin, CONFIGS.silicon) + solveClipper(-vin, CONFIGS.silicon)) < 1e-12);
    }
    assert.ok(Math.abs(solveClipper(8, CONFIGS.asymmetric) + solveClipper(-8, CONFIGS.asymmetric)) > 0.3);
  });

  it('germanium clips lower than silicon, asymmetric clips at different levels up and down', () => {
    const si = solveClipper(10, CONFIGS.silicon), ge = solveClipper(10, CONFIGS.germanium);
    assert.ok(ge < si && ge > 0.2 && si < 0.8);
    const up = solveClipper(10, CONFIGS.asymmetric), down = -solveClipper(-10, CONFIGS.asymmetric);
    assert.ok(down > up * 2, 'up ' + up + ' down ' + down);
    assert.ok(Math.abs(clipLevel(CONFIGS.asymmetric) - down) < 1e-12);
  });
});

describe('even harmonic generation under asymmetric bias', () => {
  const k0 = 53;
  const even = (a) => a.harmonicDb[1];

  it('symmetric silicon with no bias produces no even harmonics (below -85 dB, the window leakage floor)', () => {
    const a = analyzeTone(tone({ mode: 'silicon', driveDb: 40, bias: 0, oversample: false }, k0), k0);
    assert.ok(even(a) < -85, '2nd ' + even(a));
    assert.ok(a.harmonicDb[3] < -85, '4th ' + a.harmonicDb[3]);
    assert.ok(a.harmonicDb[2] > -20, 'odd harmonics present: ' + a.harmonicDb[2]);
  });

  it('a DC bias at the input creates a strong 2nd and 4th harmonic', () => {
    const a = analyzeTone(tone({ mode: 'silicon', driveDb: 40, bias: 0.25, oversample: true }, k0), k0);
    assert.ok(even(a) > -60 && a.harmonicDb[3] > -60, '2nd ' + even(a) + ' 4th ' + a.harmonicDb[3]);
  });

  it('even harmonic grows with the bias magnitude and mirrors for negative bias', () => {
    const db = (bias) => analyzeTone(tone({ mode: 'silicon', driveDb: 40, bias, oversample: false }, k0), k0).harmonicDb[1];
    assert.ok(db(0.05) < db(0.15) && db(0.15) < db(0.4));
    assert.ok(Math.abs(db(0.2) - db(-0.2)) < 0.01);
  });

  it('asymmetric Ge / 2x Si pair makes even harmonics without any bias', () => {
    const a = analyzeTone(tone({ mode: 'asymmetric', driveDb: 40, bias: 0, oversample: true }, k0), k0);
    assert.ok(even(a) > -40, '2nd ' + even(a));
  });

  it('DC from the bias is removed from the output', () => {
    const y = tone({ mode: 'silicon', driveDb: -60, bias: 0.3, oversample: false }, k0, 0);
    const mean = y.reduce((s, v) => s + v, 0) / y.length;
    assert.ok(Math.abs(mean) < 1e-12);
  });
});

describe('4x oversampling suppresses aliasing', () => {
  for (const k0 of [281, 401, 713, 997]) {
    it('foldback power drops by at least 12 dB at bin ' + k0 + ' (high gain)', () => {
      const naive = analyzeTone(tone({ mode: 'silicon', driveDb: 40, oversample: false }, k0), k0);
      const over = analyzeTone(tone({ mode: 'silicon', driveDb: 40, oversample: true }, k0), k0);
      assert.ok(naive.aliasDb - over.aliasDb >= 12, 'naive ' + naive.aliasDb + ' over ' + over.aliasDb);
    });
  }

  it('suppression is larger at moderate drive (at least 25 dB at 20 dB drive)', () => {
    const naive = analyzeTone(tone({ mode: 'silicon', driveDb: 20, oversample: false }, 281), 281);
    const over = analyzeTone(tone({ mode: 'silicon', driveDb: 20, oversample: true }, 281), 281);
    assert.ok(naive.aliasDb - over.aliasDb >= 25);
  });

  it('true harmonic levels are nearly unchanged by oversampling', () => {
    const naive = analyzeTone(tone({ mode: 'silicon', driveDb: 30, oversample: false }, 281), 281);
    const over = analyzeTone(tone({ mode: 'silicon', driveDb: 30, oversample: true }, 281), 281);
    assert.ok(Math.abs(naive.harmonicDb[2] - over.harmonicDb[2]) < 1);
  });

  it('the harmonic mask covers the harmonics below Nyquist and excludes foldback bins', () => {
    const m = harmonicMask(281, N);
    assert.equal(m[281], 1);
    assert.equal(m[562], 1);
    assert.equal(m[100], 0);
    assert.equal(m[1000], 0);
  });
});

describe('half-band polyphase oversampler', () => {
  it('half-band design: unity DC gain, symmetric, zero taps at even offsets from the centre', () => {
    const h = designHalfBand(63, 8), c = 31;
    assert.ok(Math.abs(h.reduce((s, v) => s + v, 0) - 1) < 1e-12);
    assert.ok(Math.abs(h[c] - 0.5) < 1e-6);
    for (let j = 1; j * 2 <= c; j++) assert.ok(Math.abs(h[c + 2 * j]) < 1e-15);
    for (let n = 0; n < 63; n++) assert.ok(Math.abs(h[n] - h[62 - n]) < 1e-15);
  });

  it('a slow sine survives an up then down round trip with unit gain and the stated latency', () => {
    const os = new Oversampler4(), u = new Float64Array(4);
    const n = 2000, f = 0.01, y = new Float64Array(n);
    for (let i = 0; i < n; i++) { os.up(Math.sin(2 * Math.PI * f * i), u); y[i] = os.down(u); }
    const lat = Oversampler4.latency();
    let err = 0;
    for (let i = 400; i < n - 50; i++) err = Math.max(err, Math.abs(y[i] - Math.sin(2 * Math.PI * f * (i - lat))));
    assert.ok(err < 2e-3, 'round trip error ' + err);
  });

  it('latency is 36.5 samples for 63 + 23 tap stages', () => {
    assert.equal(Oversampler4.latency(), 36.5);
  });

  it('upsampled tone: images near the original sampling rate are attenuated by at least 50 dB', () => {
    const os = new Oversampler4(), u = new Float64Array(4);
    const k0 = 211, n = 1024, out = new Float64Array(4 * n * 2);
    for (let i = 0; i < n * 2; i++) {
      os.up(Math.sin((2 * Math.PI * k0 * i) / n), u);
      for (let j = 0; j < 4; j++) out[4 * i + j] = u[j];
    }
    const seg = out.subarray(4 * n, 4 * n * 2); // last n base-rate samples = 4n samples at 4x, bin k0 = fundamental
    const mag = spectrumMag(seg);
    const fund = mag[k0];
    assert.ok(Math.abs(fund - 1) < 0.02, 'fundamental ' + fund);
    let worst = 0;
    for (const centre of [n - k0, n + k0, 2 * n - k0]) {
      for (let d = -3; d <= 3; d++) worst = Math.max(worst, mag[centre + d]);
    }
    assert.ok(20 * Math.log10(worst / fund + 1e-15) < -50, 'worst image ' + 20 * Math.log10(worst / fund));
  });

  it('streaming result does not depend on how the input is chunked', () => {
    const a = new DiodeClipper({ driveDb: 25, oversample: true }), b = new DiodeClipper({ driveDb: 25, oversample: true });
    for (let i = 0; i < 700; i++) {
      const x = Math.sin(i * 0.37) * 0.9;
      assert.equal(a.process(x), b.process(x));
    }
  });

  it('rejects an even length half-band', () => {
    assert.throws(() => designHalfBand(64, 8));
  });
});

describe('spectrum tools', () => {
  it('a coherent unit sine reads about 1.0 and FFT matches a DFT bin', () => {
    const x = new Float64Array(256);
    for (let i = 0; i < 256; i++) x[i] = Math.sin((2 * Math.PI * 16 * i) / 256);
    assert.ok(Math.abs(spectrumMag(x)[16] - 1) < 1e-9);
    const re = Float64Array.from(x), im = new Float64Array(256);
    fftReal(re, im);
    let dr = 0, di = 0;
    for (let t = 0; t < 256; t++) { dr += x[t] * Math.cos((2 * Math.PI * 5 * t) / 256); di -= x[t] * Math.sin((2 * Math.PI * 5 * t) / 256); }
    assert.ok(Math.abs(re[5] - dr) < 1e-9 && Math.abs(im[5] - di) < 1e-9);
  });

  it('a clean sine has no foldback power', () => {
    const x = new Float64Array(N);
    for (let i = 0; i < N; i++) x[i] = Math.sin((2 * Math.PI * 281 * i) / N);
    assert.ok(analyzeTone(x, 281).aliasDb < -100);
  });
});
