import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { BiquadCoefficients, BodeEqualizerEngine } = require('../assets/js/bode-graphic-eq.js');

describe('Bode Graphic Equalizer & IIR Complex Math', () => {
  it('computes 0dB flat unity gain invariant (|H(z)| == 1.0)', () => {
    const coeffs = BiquadCoefficients.peaking(1000, 0, 1.414, 48000);
    // At 0dB, b0=1, b1=a1, b2=a2, so H(z) = 1
    const response = BiquadCoefficients.evaluateResponse(coeffs, 1000, 48000);
    assert.ok(Math.abs(response.mag - 1.0) < 1e-6);
    assert.ok(Math.abs(response.magDb) < 1e-4);
    assert.ok(Math.abs(response.phase) < 1e-4);
  });

  it('matches exact peak boost dB at center frequency f0', () => {
    const boostDb = 6.0;
    const f0 = 1000;
    const coeffs = BiquadCoefficients.peaking(f0, boostDb, 1.414, 48000);
    const response = BiquadCoefficients.evaluateResponse(coeffs, f0, 48000);
    // Audio EQ Cookbook peaking filter response at w0 is exactly A = 10^(dB/40) in amplitude or dB in power?
    // In Robert Bristow-Johnson's formula: |H(w0)| = A^2 = 10^(dBgain/20), which is exactly dBgain in decibels!
    assert.ok(Math.abs(response.magDb - boostDb) < 0.1, `Expected ~${boostDb}dB, got ${response.magDb}`);
  });

  it('matches exact peak cut dB at center frequency f0', () => {
    const cutDb = -9.0;
    const f0 = 500;
    const coeffs = BiquadCoefficients.peaking(f0, cutDb, 1.414, 48000);
    const response = BiquadCoefficients.evaluateResponse(coeffs, f0, 48000);
    assert.ok(Math.abs(response.magDb - cutDb) < 0.1, `Expected ~${cutDb}dB, got ${response.magDb}`);
  });

  it('bounds phase shift around center frequency', () => {
    const f0 = 1000;
    const coeffs = BiquadCoefficients.peaking(f0, 6.0, 1.414, 48000);
    // Peaking filter phase is zero at DC, zero at Nyquist, and zero at f0!
    const respCenter = BiquadCoefficients.evaluateResponse(coeffs, f0, 48000);
    assert.ok(Math.abs(respCenter.phase) < 1e-4);

    // Below f0, phase is slightly positive or negative but bounded within [-pi/2, pi/2]
    const respLow = BiquadCoefficients.evaluateResponse(coeffs, 700, 48000);
    assert.ok(Math.abs(respLow.phase) < Math.PI / 2);
  });

  it('composite response computes smooth Bode curves across 10 bands', () => {
    const engine = new BodeEqualizerEngine(48000);
    engine.applyPreset('scooped-v');
    assert.strictEqual(engine.gains[0], 6);
    assert.strictEqual(engine.gains[4], -4);

    const testFreqs = [31.5, 500, 1000, 16000];
    const curve = engine.computeCompositeResponse(testFreqs);
    assert.strictEqual(curve.length, 4);

    // 31.5Hz should have positive boost
    assert.ok(curve[0].magDb > 2.0);
    // 500Hz should have negative cut
    assert.ok(curve[1].magDb < -1.0);
  });

  it('bypass switch zeroes out magnitude modifications', () => {
    const engine = new BodeEqualizerEngine(48000);
    engine.applyPreset('vocal-presence');
    engine.bypass = true;

    const testFreqs = [100, 1000, 10000];
    const curve = engine.computeCompositeResponse(testFreqs);
    curve.forEach(pt => {
      assert.ok(Math.abs(pt.magDb) < 1e-4);
      assert.ok(Math.abs(pt.phaseDeg) < 1e-4);
    });
  });
});
