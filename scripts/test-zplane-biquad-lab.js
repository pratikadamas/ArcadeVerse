const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Z-Plane Biquad Lab CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'zplane-biquad-lab.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'zplane-biquad-lab.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.zplane-lab-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#zplane-circle-canvas'), 'Contains canvas references');
});

test('Conjugate-pair polynomial expansion yields correct b and a coefficients', () => {
  const { ZPlaneBiquadEngine } = require('../assets/js/zplane-biquad-lab.js');
  const engine = new ZPlaneBiquadEngine();

  // Place zero at z = 1 (theta = 0, r = 1) -> (1 - z^-1)^2 = 1 - 2z^-1 + z^-2
  engine.setZero(0, 1.0, 0);
  // Place pole at p = 0.5 (theta = 0, r = 0.5) -> (1 - 0.5z^-1)^2 = 1 - z^-1 + 0.25z^-2
  engine.setPole(0, 0.5, 0);

  const coeffs = engine.getCoefficients();
  assert.strictEqual(coeffs.b[0], 1.0);
  assert.ok(Math.abs(coeffs.b[1] - (-2.0)) < 1e-5);
  assert.strictEqual(coeffs.b[2], 1.0);

  assert.strictEqual(coeffs.a[0], 1.0);
  assert.ok(Math.abs(coeffs.a[1] - (-1.0)) < 1e-5);
  assert.strictEqual(coeffs.a[2], 0.25);
});

test('Unit-circle stability clamping strictly restricts poles within |r| < 1', () => {
  const { ZPlaneBiquadEngine } = require('../assets/js/zplane-biquad-lab.js');
  const engine = new ZPlaneBiquadEngine();

  // Attempt to set pole outside unit circle
  engine.setPole(0, 1.5, Math.PI / 3);
  assert.ok(engine.poles[0].r <= 0.995, 'Pole radius must be clamped <= 0.995');
  assert.ok(engine.isStable(), 'Filter must remain strictly stable');
});

test('DC and Nyquist gain evaluation correctly reflects transfer function values', () => {
  const { ZPlaneBiquadEngine } = require('../assets/js/zplane-biquad-lab.js');
  const engine = new ZPlaneBiquadEngine();

  // Notch filter: zero on unit circle at omega = pi/2 (Nyquist/2, e.g. 11025 Hz at 44100 Hz SR)
  engine.setZero(0, 1.0, Math.PI / 2);
  engine.setPole(0, 0.9, Math.PI / 2);

  const responseAtNotch = engine.evaluateResponse(11025);
  // Magnitude at notch zero must be close to zero (-inf dB)
  assert.ok(responseAtNotch.magnitude < 0.1, 'Notch frequency magnitude should be near zero');
  assert.ok(responseAtNotch.magnitudeDb < -20, 'Notch magnitude dB must be deep');

  // Response at DC (f = 0)
  const responseAtDC = engine.evaluateResponse(0);
  assert.ok(responseAtDC.magnitude > 0.5, 'DC response should be non-zero');
});
