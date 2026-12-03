import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { KWeightingFilter, TruePeakMeter, LufsEngine } = require('../assets/js/lufs-loudness-meter.js');

describe('Broadcast K-Weighted LUFS Loudness Meter & True-Peak', () => {
  it('calibrates 1kHz 0 dBFS sine wave close to theoretical ITU-R BS.1770 reference', () => {
    // A 0 dBFS sine wave has amplitude 1.0 (mean square 0.5).
    // In BS.1770, a 1kHz sine at 0 dBFS gives approximately -3.01 LKFS.
    const sampleRate = 48000;
    const filter = new KWeightingFilter(sampleRate);
    const numSamples = sampleRate; // 1 second
    let sumSq = 0;

    for (let i = 0; i < numSamples; i++) {
      const sinVal = Math.sin((2 * Math.PI * 1000 * i) / sampleRate);
      const filtered = filter.processSample(sinVal);
      // Wait for filter settling after first 1000 samples
      if (i > 2000) {
        sumSq += filtered * filtered;
      }
    }

    const meanSq = sumSq / (numSamples - 2000);
    const lufs = -0.691 + 10 * Math.log10(meanSq);

    // K-weighting has a slight gain at 1kHz (~+0.7dB in head acoustic curve),
    // so a 0 dBFS sine yields around -3.0 LKFS
    assert.ok(Math.abs(lufs - (-3.01)) < 0.6, `Expected ~ -3.01 LKFS, got ${lufs}`);
  });

  it('rejects signals below -70 LKFS absolute gating threshold', () => {
    const engine = new LufsEngine(48000);
    // Quiet signal with amplitude 0.00001 (<-80 dBFS)
    const quietSamples = new Float32Array(48000);
    for (let i = 0; i < quietSamples.length; i++) {
      quietSamples[i] = (Math.random() * 2 - 1) * 0.00001;
    }

    engine.process(quietSamples);
    // Integrated loudness should remain gated out at -70
    assert.strictEqual(engine.integratedLufs, -70);
  });

  it('detects inter-sample true-peaks exceeding 0 dBFS via 4x oversampling', () => {
    // Construct two adjacent samples that clip between samples
    // A peak of amplitude 1.2 occurring between samples spaced at 48kHz
    // Sample 0: 0.8, Sample 1: 0.8 => peak in between reaches > 1.0
    const samples = [0.0, 0.95, 0.95, 0.0];
    const tp = TruePeakMeter.evaluateTruePeak(samples);

    // Naive sample peak is 0.95 (peakDb ~ -0.44 dBFS)
    const naivePeak = 0.95;
    const naiveDb = 20 * Math.log10(naivePeak);

    assert.ok(tp.peakVal > naivePeak, `True peak ${tp.peakVal} should exceed sample peak ${naivePeak}`);
    assert.ok(tp.peakDb > naiveDb, `True peak dB ${tp.peakDb} should exceed sample peak dB ${naiveDb}`);
  });

  it('computes sliding momentary and short-term loudness', () => {
    const engine = new LufsEngine(48000);
    // Feed 3 seconds of standard audio
    const samples = new Float32Array(48000 * 3);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.3;
    }

    engine.process(samples);
    assert.ok(engine.momentaryLufs > -30 && engine.momentaryLufs < -5);
    assert.ok(engine.shortTermLufs > -30 && engine.shortTermLufs < -5);
    assert.ok(engine.integratedLufs > -30 && engine.integratedLufs < -5);
  });

  it('resets all meters and histories cleanly', () => {
    const engine = new LufsEngine(48000);
    const samples = new Float32Array(48000);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.5;
    }
    engine.process(samples);
    assert.ok(engine.integratedLufs > -70);

    engine.reset();
    assert.strictEqual(engine.momentaryLufs, -70);
    assert.strictEqual(engine.shortTermLufs, -70);
    assert.strictEqual(engine.integratedLufs, -70);
    assert.strictEqual(engine.maxTruePeakDb, -70);
    assert.strictEqual(engine.loudnessRange, 0);
  });
});
