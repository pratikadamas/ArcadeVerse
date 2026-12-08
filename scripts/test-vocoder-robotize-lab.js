'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const V = require('../assets/js/vocoder-robotize-lab.js');

const { fft, ifft, hann, colaSums, colaGain, transformSpectrum, StreamStft, stftProcess, makeRng, makeSource } = V;

const energy = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return s; };

function noise(n, seed) {
  const r = makeRng(seed), x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
  return x;
}

function autocorr(x, lag, a, b) {
  let num = 0, d1 = 0, d2 = 0;
  for (let i = a; i < b - lag; i++) { num += x[i] * x[i + lag]; d1 += x[i] * x[i]; d2 += x[i + lag] * x[i + lag]; }
  return num / Math.sqrt(d1 * d2);
}

describe('FFT', () => {
  it('matches a direct DFT', () => {
    const n = 16, x = noise(n, 1);
    const re = Float64Array.from(x), im = new Float64Array(n);
    fft(re, im);
    for (let k = 0; k < n; k++) {
      let sr = 0, si = 0;
      for (let t = 0; t < n; t++) { sr += x[t] * Math.cos((2 * Math.PI * k * t) / n); si -= x[t] * Math.sin((2 * Math.PI * k * t) / n); }
      assert.ok(Math.abs(re[k] - sr) < 1e-9 && Math.abs(im[k] - si) < 1e-9);
    }
  });

  it('ifft(fft(x)) returns x', () => {
    const x = noise(256, 2), re = Float64Array.from(x), im = new Float64Array(256);
    fft(re, im); ifft(re, im);
    for (let i = 0; i < 256; i++) { assert.ok(Math.abs(re[i] - x[i]) < 1e-12); assert.ok(Math.abs(im[i]) < 1e-12); }
  });

  it('obeys Parseval', () => {
    const x = noise(512, 3), re = Float64Array.from(x), im = new Float64Array(512);
    fft(re, im);
    let f = 0;
    for (let k = 0; k < 512; k++) f += re[k] * re[k] + im[k] * im[k];
    assert.ok(Math.abs(f / 512 - energy(x)) < 1e-9);
  });

  it('rejects non power of two sizes', () => {
    assert.throws(() => fft(new Float64Array(12), new Float64Array(12)));
  });
});

describe('Hann STFT COLA energy preservation', () => {
  for (const n of [256, 512, 1024, 2048]) {
    it('sum of window squared is constant 1.5 at hop N/4 (N=' + n + ')', () => {
      const s = colaSums(hann(n), n / 4);
      for (const v of s) assert.ok(Math.abs(v - 1.5) < 1e-12, 'got ' + v);
      assert.ok(Math.abs(colaGain(hann(n), n / 4) - 1.5) < 1e-12);
    });
  }

  it('plain Hann at hop N/2 is not constant for the squared window', () => {
    const s = colaSums(hann(512), 256);
    assert.ok(Math.max(...s) - Math.min(...s) > 0.1);
  });

  for (const n of [512, 1024]) {
    it('identity STFT reconstructs the input and preserves energy (N=' + n + ')', () => {
      const x = noise(n * 12, 4);
      const y = stftProcess(x, { size: n, mode: 'normal' });
      let maxErr = 0;
      for (let i = n; i < x.length - n; i++) maxErr = Math.max(maxErr, Math.abs(y[i] - x[i]));
      assert.ok(maxErr < 1e-9, 'max error ' + maxErr);
      const ei = energy(x, n, x.length - n), eo = energy(y, n, x.length - n);
      assert.ok(Math.abs(eo / ei - 1) < 1e-9, 'energy ratio ' + eo / ei);
    });
  }

  it('per-frame spectral energy equals windowed frame energy (Parseval inside the STFT)', () => {
    const n = 1024, w = hann(n), x = noise(n, 5);
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = x[i] * w[i];
    const frameE = energy(re);
    fft(re, im);
    let sp = 0;
    for (let k = 0; k < n; k++) sp += re[k] * re[k] + im[k] * im[k];
    assert.ok(Math.abs(sp / n - frameE) < 1e-8);
  });

  it('works with a hostile block size split of the stream', () => {
    const x = noise(8192, 6);
    const a = stftProcess(x, { size: 512 });
    const s = new StreamStft({ size: 512 });
    const b = new Float64Array(x.length + 512);
    for (let i = 0; i < b.length; i++) b[i] = s.process(i < x.length ? x[i] : 0);
    for (let i = 0; i < x.length; i++) assert.equal(a[i], b[i + 512]);
  });
});

describe('zero-phase robotization', () => {
  it('imaginary parts of the modified spectrum are exactly zero', () => {
    const n = 512, w = hann(n), x = noise(n, 7);
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = x[i] * w[i];
    fft(re, im);
    const mags = Array.from(re, (r, k) => Math.hypot(r, im[k]));
    transformSpectrum(re, im, { mode: 'robotize', sampleRate: 48000 });
    for (let k = 0; k < n; k++) { assert.equal(im[k], 0); assert.ok(Math.abs(re[k] - mags[k]) < 1e-12); }
  });

  it('the inverse transform of a zero-phase spectrum has cancelled imaginary parts', () => {
    const n = 1024, w = hann(n), x = noise(n, 8);
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = x[i] * w[i];
    fft(re, im);
    transformSpectrum(re, im, { mode: 'robotize', sampleRate: 48000 });
    ifft(re, im);
    let peakIm = 0;
    for (let i = 0; i < n; i++) peakIm = Math.max(peakIm, Math.abs(im[i]));
    assert.ok(peakIm < 1e-12, 'imag peak ' + peakIm);
  });

  it('the resynthesised frame is an even (time symmetric) pulse about index 0', () => {
    const n = 512, w = hann(n), x = noise(n, 9);
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = x[i] * w[i];
    fft(re, im);
    transformSpectrum(re, im, { mode: 'robotize', sampleRate: 48000 });
    ifft(re, im);
    for (let i = 1; i < n; i++) assert.ok(Math.abs(re[i] - re[n - i]) < 1e-12);
  });

  it('streaming processor reports a vanishing imaginary residue in robotize mode', () => {
    const s = new StreamStft({ size: 1024, mode: 'robotize' });
    const x = noise(8192, 10);
    for (let i = 0; i < x.length; i++) s.process(x[i]);
    assert.ok(s.frames > 10);
    assert.ok(s.lastImagPeak < 1e-12, 'residue ' + s.lastImagPeak);
  });

  it('turns noise into a pulse train with period hop = N/4', () => {
    const n = 1024, hop = n / 4, x = noise(n * 30, 11);
    const normal = stftProcess(x, { size: n, mode: 'normal' });
    const robot = stftProcess(x, { size: n, mode: 'robotize' });
    const a = n * 4, b = x.length - n * 4;
    assert.ok(Math.abs(autocorr(normal, hop, a, b)) < 0.1);
    const atHop = autocorr(robot, hop, a, b);
    assert.ok(atHop > 0.2, 'robot lag-hop autocorrelation ' + atHop);
    assert.ok(atHop > autocorr(robot, hop / 2 + 3, a, b) + 0.2);
    assert.ok(atHop > autocorr(robot, hop * 1.5, a, b) + 0.2);
  });
});

describe('whisperization and masking', () => {
  it('keeps bin magnitudes (times the level-compensation gain) and a real output', () => {
    const n = 512, w = hann(n), x = noise(n, 12);
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = x[i] * w[i];
    fft(re, im);
    const mags = Array.from(re, (r, k) => Math.hypot(r, im[k]));
    transformSpectrum(re, im, { mode: 'whisperize', sampleRate: 48000 }, makeRng(2));
    for (let k = 0; k < n; k++) assert.ok(Math.abs(Math.hypot(re[k], im[k]) - V.WHISPER_GAIN * mags[k]) < 1e-9);
    ifft(re, im);
    for (let i = 0; i < n; i++) assert.ok(Math.abs(im[i]) < 1e-9);
  });

  it('is deterministic for a seed and differs across seeds', () => {
    const x = noise(4096, 13);
    const a = stftProcess(x, { size: 512, mode: 'whisperize', seed: 1 });
    const b = stftProcess(x, { size: 512, mode: 'whisperize', seed: 1 });
    const c = stftProcess(x, { size: 512, mode: 'whisperize', seed: 2 });
    assert.deepEqual(Array.from(a), Array.from(b));
    assert.notDeepEqual(Array.from(a), Array.from(c));
  });

  it('whisperized noise keeps the input level (energy ratio within 10 percent)', () => {
    const x = noise(40000, 15);
    const y = stftProcess(x, { size: 512, mode: 'whisperize', seed: 3 });
    const ratio = energy(y, 4096, 36000) / energy(x, 4096, 36000);
    assert.ok(Math.abs(ratio - 1) < 0.1, 'ratio ' + ratio);
  });

  it('removes pitch periodicity from a harmonic signal', () => {
    const sr = 44100, n = 256, period = 200;
    const x = new Float64Array(n * 30);
    for (let i = 0; i < x.length; i++) x[i] = 1 - 2 * ((i % period) / period);
    const whisper = stftProcess(x, { size: n, mode: 'whisperize', sampleRate: sr });
    const a = n * 4, b = x.length - n * 4;
    assert.ok(autocorr(x, period, a, b) > 0.99);
    assert.ok(Math.abs(autocorr(whisper, period, a, b)) < 0.5, 'whisper autocorr ' + autocorr(whisper, period, a, b));
    assert.ok(Math.abs(energy(whisper, a, b) / energy(x, a, b) - 1) < 0.2, 'level ratio ' + energy(whisper, a, b) / energy(x, a, b));
  });

  it('band mask zeroes bins outside the pass band and mirrors them', () => {
    const n = 512, re = new Float64Array(n).fill(1), im = new Float64Array(n);
    transformSpectrum(re, im, { mode: 'normal', sampleRate: 51200, lowHz: 1000, highHz: 5000 });
    for (let k = 0; k < n; k++) {
      const kk = Math.min(k, n - k);
      const inBand = kk * 100 >= 1000 && kk * 100 <= 5000;
      assert.equal(re[k], inBand ? 1 : 0, 'bin ' + k);
    }
  });

  it('comb mask keeps only every Nth bin', () => {
    const n = 256, re = new Float64Array(n).fill(1), im = new Float64Array(n);
    transformSpectrum(re, im, { mode: 'normal', sampleRate: 48000, comb: 4 });
    for (let k = 0; k <= n / 2; k++) assert.equal(re[k], k % 4 === 0 ? 1 : 0);
  });

  it('masking everything silences the output', () => {
    const x = noise(4096, 14);
    const y = stftProcess(x, { size: 512, mode: 'normal', lowHz: 4000, highHz: 100, sampleRate: 48000 });
    assert.equal(energy(y), 0);
  });
});

describe('sources', () => {
  for (const kind of ['voice', 'chord', 'noise']) {
    it(kind + ' source is finite, bounded and not silent', () => {
      const s = makeSource(kind, 44100, 3);
      let peak = 0, e = 0;
      for (let i = 0; i < 44100; i++) { const v = s.next(); assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); e += v * v; }
      assert.ok(peak < 3 && e > 1);
    });
  }
});
