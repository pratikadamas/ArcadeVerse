'use strict';
/**
 * test-ieee754-bit-explorer.js
 * Unit tests for IEEE754Float32, IEEE754Float64, and utilities.
 * Run with: node --test scripts/test-ieee754-bit-explorer.js
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  IEEE754Float32,
  IEEE754Float64,
  toBinaryString,
  ulpFloat32,
  ulpFloat64,
} = require('../assets/js/ieee754-bit-explorer.js');

/* ───────────────────────────────────────────────
   Helper
─────────────────────────────────────────────── */
function approxEqual(a, b, eps = 1e-10) {
  return Math.abs(a - b) <= eps;
}

/* ───────────────────────────────────────────────
   1. toBinaryString utility
─────────────────────────────────────────────── */
describe('toBinaryString utility', () => {
  it('converts 0 to width-1 zero string', () => {
    assert.strictEqual(toBinaryString(0, 1), '0');
    assert.strictEqual(toBinaryString(0, 8), '00000000');
  });

  it('converts 1 to width-1 string', () => {
    assert.strictEqual(toBinaryString(1, 1), '1');
    assert.strictEqual(toBinaryString(1, 8), '00000001');
  });

  it('converts 127 to 8-bit', () => {
    assert.strictEqual(toBinaryString(127, 8), '01111111');
  });

  it('converts 255 to 8-bit', () => {
    assert.strictEqual(toBinaryString(255, 8), '11111111');
  });

  it('pads correctly to width 23', () => {
    const s = toBinaryString(1, 23);
    assert.strictEqual(s.length, 23);
    assert.ok(s.endsWith('1'), 'LSB should be 1');
    assert.ok(s.startsWith('0000000'), 'should be left-padded');
  });
});

/* ───────────────────────────────────────────────
   2. Float32 — basic construction & field decomposition
─────────────────────────────────────────────── */
describe('IEEE754Float32 — constructor and field validation', () => {
  it('1.0: sign=0, exp=127, mantissa=0', () => {
    const f = new IEEE754Float32(1.0);
    assert.strictEqual(f.sign, 0);
    assert.strictEqual(f.expBits, 127);  // bias=127, so stored exp = 127
    assert.strictEqual(f.mantissa, 0);
    assert.ok(approxEqual(f.value, 1.0));
  });

  it('-1.0: sign=1, exp=127, mantissa=0', () => {
    const f = new IEEE754Float32(-1.0);
    assert.strictEqual(f.sign, 1);
    assert.strictEqual(f.expBits, 127);
    assert.strictEqual(f.mantissa, 0);
    assert.ok(approxEqual(f.value, -1.0));
  });

  it('0.0: sign=0, exp=0, mantissa=0, isZero=true', () => {
    const f = new IEEE754Float32(0.0);
    assert.strictEqual(f.sign, 0);
    assert.strictEqual(f.expBits, 0);
    assert.strictEqual(f.mantissa, 0);
    assert.strictEqual(f.isZero, true);
  });

  it('+Infinity: exp=255, mantissa=0, isInfinite=true', () => {
    const f = new IEEE754Float32(Infinity);
    assert.strictEqual(f.expBits, 255);
    assert.strictEqual(f.mantissa, 0);
    assert.strictEqual(f.isInfinite, true);
    assert.strictEqual(f.isNaN, false);
    assert.strictEqual(f.sign, 0);
  });

  it('-Infinity: sign=1, exp=255, mantissa=0', () => {
    const f = new IEEE754Float32(-Infinity);
    assert.strictEqual(f.sign, 1);
    assert.strictEqual(f.expBits, 255);
    assert.strictEqual(f.mantissa, 0);
    assert.strictEqual(f.isInfinite, true);
  });

  it('NaN: exp=255, mantissa!=0, isNaN=true', () => {
    const f = new IEEE754Float32(NaN);
    assert.strictEqual(f.expBits, 255);
    assert.ok(f.mantissa !== 0, 'NaN mantissa must be non-zero');
    assert.strictEqual(f.isNaN, true);
  });

  it('2.0: sign=0, exp=128', () => {
    const f = new IEEE754Float32(2.0);
    assert.strictEqual(f.sign, 0);
    assert.strictEqual(f.expBits, 128);   // 1 + 127
    assert.strictEqual(f.mantissa, 0);
  });

  it('0.5: sign=0, exp=126', () => {
    const f = new IEEE754Float32(0.5);
    assert.strictEqual(f.sign, 0);
    assert.strictEqual(f.expBits, 126);   // -1 + 127
  });
});

describe('IEEE754Float32 — binary field widths', () => {
  it('total bits = 32 (1+8+23)', () => {
    const f      = new IEEE754Float32(3.14);
    const fields = f.toBinaryFields();
    assert.strictEqual(fields.sign.length,     1);
    assert.strictEqual(fields.exponent.length, 8);
    assert.strictEqual(fields.mantissa.length, 23);
  });
});

describe('IEEE754Float32 — hex output', () => {
  it('1.0 -> 0x3F800000', () => {
    const f = new IEEE754Float32(1.0);
    assert.strictEqual(f.toHex(), '0x3F800000');
  });

  it('-1.0 -> 0xBF800000', () => {
    const f = new IEEE754Float32(-1.0);
    assert.strictEqual(f.toHex(), '0xBF800000');
  });

  it('0.0 -> 0x00000000', () => {
    const f = new IEEE754Float32(0.0);
    assert.strictEqual(f.toHex(), '0x00000000');
  });

  it('+Infinity -> 0x7F800000', () => {
    const f = new IEEE754Float32(Infinity);
    assert.strictEqual(f.toHex(), '0x7F800000');
  });
});

describe('IEEE754Float32 — setValue round-trip', () => {
  it('setting 42.0 and reading back gives ~42.0', () => {
    const f = new IEEE754Float32();
    f.setValue(42.0);
    assert.ok(approxEqual(f.value, 42.0, 1e-4));
  });

  it('setting after construction updates all fields', () => {
    const f = new IEEE754Float32(1.0);
    f.setValue(-2.0);
    assert.strictEqual(f.sign, 1);
    assert.strictEqual(f.expBits, 128);
  });
});

describe('IEEE754Float32 — toggleBit', () => {
  it('toggling sign bit of 1.0 gives -1.0', () => {
    const f = new IEEE754Float32(1.0);
    f.toggleBit(0);  // bit 0 = sign bit
    assert.ok(approxEqual(f.value, -1.0, 1e-4));
  });

  it('toggling out-of-range bit throws', () => {
    const f = new IEEE754Float32(1.0);
    assert.throws(() => f.toggleBit(32), /RangeError|0-31/);
    assert.throws(() => f.toggleBit(-1), /RangeError|0-31/);
  });

  it('double toggle restores original', () => {
    const f = new IEEE754Float32(3.14);
    const origRaw = f.raw;
    f.toggleBit(5);
    f.toggleBit(5);
    assert.strictEqual(f.raw, origRaw);
  });
});

describe('IEEE754Float32 — subnormal detection', () => {
  it('very small subnormal: isSubnormal=true, exp=0', () => {
    // Minimum positive subnormal: set raw bits = 1
    const f = new IEEE754Float32(0);
    f.setRawBits(1);  // smallest subnormal
    assert.strictEqual(f.isSubnormal, true);
    assert.strictEqual(f.expBits, 0);
    assert.ok(f.mantissa > 0);
  });
});

/* ───────────────────────────────────────────────
   3. Float64 — basic construction & field decomposition
─────────────────────────────────────────────── */
describe('IEEE754Float64 — constructor and field validation', () => {
  it('1.0: sign=0, exp=1023', () => {
    const f = new IEEE754Float64(1.0);
    assert.strictEqual(f.sign, 0);
    assert.strictEqual(f.expBits, 1023);   // bias=1023
    assert.strictEqual(f.mantissaHi, 0);
    assert.strictEqual(f.mantissaLo, 0);
  });

  it('-1.0: sign=1', () => {
    const f = new IEEE754Float64(-1.0);
    assert.strictEqual(f.sign, 1);
    assert.strictEqual(f.expBits, 1023);
  });

  it('0.0: isZero=true', () => {
    const f = new IEEE754Float64(0.0);
    assert.strictEqual(f.isZero, true);
    assert.strictEqual(f.expBits, 0);
  });

  it('+Infinity: isInfinite=true, exp=2047', () => {
    const f = new IEEE754Float64(Infinity);
    assert.strictEqual(f.expBits, 2047);
    assert.strictEqual(f.isInfinite, true);
    assert.strictEqual(f.isNaN, false);
  });

  it('NaN: isNaN=true', () => {
    const f = new IEEE754Float64(NaN);
    assert.strictEqual(f.expBits, 2047);
    assert.strictEqual(f.isNaN, true);
  });

  it('2.0: exp=1024', () => {
    const f = new IEEE754Float64(2.0);
    assert.strictEqual(f.expBits, 1024);
  });
});

describe('IEEE754Float64 — binary field widths', () => {
  it('total bits = 64 (1+11+52)', () => {
    const f      = new IEEE754Float64(3.141592653589793);
    const fields = f.toBinaryFields();
    assert.strictEqual(fields.sign.length,     1);
    assert.strictEqual(fields.exponent.length, 11);
    assert.strictEqual(fields.mantissa.length, 52);
  });
});

describe('IEEE754Float64 — toggleBit', () => {
  it('toggling bit 0 (sign) of 1.0 gives -1.0', () => {
    const f = new IEEE754Float64(1.0);
    f.toggleBit(0);
    assert.ok(approxEqual(f.value, -1.0));
  });

  it('out-of-range throws', () => {
    const f = new IEEE754Float64(1.0);
    assert.throws(() => f.toggleBit(64), /RangeError|0-63/);
  });

  it('double toggle on a mantissa bit restores value', () => {
    const f = new IEEE754Float64(2.718281828);
    const origHi = f.hiWord, origLo = f.loWord;
    f.toggleBit(50); // mantissa bit in lower word
    f.toggleBit(50);
    assert.strictEqual(f.hiWord, origHi);
    assert.strictEqual(f.loWord, origLo);
  });
});

/* ───────────────────────────────────────────────
   4. ULP Spacing
─────────────────────────────────────────────── */
describe('ulpFloat32 — ULP spacing', () => {
  it('ULP of 1.0 is positive and finite', () => {
    const u = ulpFloat32(1.0);
    assert.ok(isFinite(u) && u > 0, `ULP(1.0) should be positive finite, got ${u}`);
  });

  it('ULP of 2.0 is 2x ULP of 1.0', () => {
    const u1 = ulpFloat32(1.0);
    const u2 = ulpFloat32(2.0);
    // Float32 ULP doubles when exponent increases by 1
    assert.ok(approxEqual(u2 / u1, 2.0, 0.01), `Expected ratio ~2, got ${u2 / u1}`);
  });

  it('ULP of 0.5 is 0.5x ULP of 1.0', () => {
    const u1 = ulpFloat32(1.0);
    const u05 = ulpFloat32(0.5);
    assert.ok(approxEqual(u05 / u1, 0.5, 0.01), `Expected ratio ~0.5, got ${u05 / u1}`);
  });
});

describe('ulpFloat64 — ULP spacing', () => {
  it('ULP of 1.0 is positive and finite', () => {
    const u = ulpFloat64(1.0);
    assert.ok(isFinite(u) && u > 0, `ULP64(1.0) should be positive finite, got ${u}`);
  });

  it('Float64 ULP of 1.0 is approximately 2.22e-16', () => {
    const u = ulpFloat64(1.0);
    // Machine epsilon for float64 = 2^-52 ~= 2.22e-16
    assert.ok(u > 2e-16 && u < 3e-16, `Float64 ULP(1.0) should be ~2.22e-16, got ${u}`);
  });

  it('Float64 ULP is strictly smaller than Float32 ULP for same value', () => {
    const u32 = ulpFloat32(1.0);
    const u64 = ulpFloat64(1.0);
    assert.ok(u64 < u32, 'Float64 ULP should be much smaller than Float32 ULP');
  });
});

/* ───────────────────────────────────────────────
   5. describe() output completeness
─────────────────────────────────────────────── */
describe('IEEE754Float32.describe()', () => {
  it('returns all required keys', () => {
    const f = new IEEE754Float32(3.14);
    const d = f.describe();
    const required = ['type','value','hex','bits','sign','exponent','mantissa',
                      'expBiased','expUnbiased','ulp','isNaN','isInfinite','isSubnormal','isZero','isNegative'];
    for (const key of required) {
      assert.ok(key in d, `Missing key: ${key}`);
    }
  });
});

describe('IEEE754Float64.describe()', () => {
  it('returns all required keys', () => {
    const f = new IEEE754Float64(3.14);
    const d = f.describe();
    const required = ['type','value','hex','sign','exponent','mantissa',
                      'expBiased','expUnbiased','ulp','isNaN','isInfinite','isSubnormal','isZero','isNegative'];
    for (const key of required) {
      assert.ok(key in d, `Missing key: ${key}`);
    }
  });
});
