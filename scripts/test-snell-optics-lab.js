'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { cauchyIndex, snellRefract, thinLensDeflect } = require('../assets/js/snell-optics-lab.js');

describe('Snell Optics Lab — Refraction, TIR & Dispersion', () => {
  it('satisfies Snell Law n1*sin(t1) = n2*sin(t2)', () => {
    const theta1 = Math.PI / 6; // 30 deg
    const inc = { x: Math.sin(theta1), y: -Math.cos(theta1) };
    const normal = { x: 0, y: 1 };
    const n1 = 1.0, n2 = 1.5;
    const res = snellRefract(inc, normal, n1, n2);
    assert.strictEqual(res.tir, false);
    const sinT2 = Math.abs(res.dir.x);
    assert.ok(Math.abs(n1 * Math.sin(theta1) - n2 * sinT2) < 1e-6);
  });

  it('triggers Total Internal Reflection past critical angle', () => {
    const theta1 = Math.PI / 3; // 60 deg > critical angle (~41.8 deg for n=1.5->1.0)
    const inc = { x: Math.sin(theta1), y: -Math.cos(theta1) };
    const normal = { x: 0, y: 1 };
    const res = snellRefract(inc, normal, 1.5, 1.0);
    assert.strictEqual(res.tir, true);
    assert.strictEqual(res.fresnelR, 1.0);
  });

  it('Cauchy dispersion gives higher index for blue (450nm) than red (650nm)', () => {
    assert.ok(cauchyIndex(450) > cauchyIndex(650));
  });

  it('thinLensDeflect converges parallel rays toward focal point', () => {
    assert.ok(thinLensDeflect(10, 100) < 0);
    assert.ok(thinLensDeflect(-10, 100) > 0);
  });
});
