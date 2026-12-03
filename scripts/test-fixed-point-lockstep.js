/**
 * test-fixed-point-lockstep.js
 * Unit tests for Fixed-Point Q16.16 Arithmetic Math Engine and Lockstep Checksum Verifier.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  fromInt,
  toInt,
  fromFloat,
  toFloat,
  addFP,
  subFP,
  mulFP,
  divFP,
  sqrtFP,
  sinFP,
  cosFP,
  Vec2FP,
  Mulberry32,
  crc32Int32Array,
  LockstepArena
} = require('../assets/js/fixed-point-lockstep.js');

test('Q16.16 Fixed-Point basic arithmetic accuracy', () => {
  // fromInt and toInt
  assert.strictEqual(fromInt(5), 5 * 65536);
  assert.strictEqual(toInt(fromInt(42)), 42);

  // Addition & Subtraction
  const a = fromFloat(3.5);
  const b = fromFloat(1.25);
  assert.strictEqual(toFloat(addFP(a, b)), 4.75);
  assert.strictEqual(toFloat(subFP(a, b)), 2.25);

  // Multiplication: 3.5 * 2.0 = 7.0
  const two = fromInt(2);
  assert.strictEqual(toFloat(mulFP(a, two)), 7.0);

  // Division: 7.0 / 2.0 = 3.5
  const seven = fromInt(7);
  assert.strictEqual(toFloat(divFP(seven, two)), 3.5);

  // Division by zero guard
  assert.strictEqual(divFP(seven, 0), 0);
});

test('Integer bitwise square root exactness', () => {
  // sqrt(fromInt(25)) === fromInt(5) (requirement from issue!)
  const sq25 = sqrtFP(fromInt(25));
  assert.strictEqual(sq25, fromInt(5));

  // sqrt(144) = 12
  assert.strictEqual(sqrtFP(fromInt(144)), fromInt(12));

  // sqrt(2) ~ 1.4142
  const sq2 = toFloat(sqrtFP(fromInt(2)));
  assert.ok(Math.abs(sq2 - Math.SQRT2) < 0.001);

  // sqrt(0) = 0, sqrt(-5) = 0
  assert.strictEqual(sqrtFP(0), 0);
  assert.strictEqual(sqrtFP(-100), 0);
});

test('Trigonometric CORDIC/LUT error bounds (< 0.002)', () => {
  // Test angles from 0 to 2*PI in steps
  const testAngles = [0, Math.PI / 6, Math.PI / 4, Math.PI / 3, Math.PI / 2, Math.PI, 1.5 * Math.PI];

  for (const rad of testAngles) {
    const fpRad = fromFloat(rad);
    const fpSin = toFloat(sinFP(fpRad));
    const fpCos = toFloat(cosFP(fpRad));

    const trueSin = Math.sin(rad);
    const trueCos = Math.cos(rad);

    assert.ok(Math.abs(fpSin - trueSin) < 0.002, `sin(${rad}) error exceeded 0.002 (got ${fpSin}, expected ${trueSin})`);
    assert.ok(Math.abs(fpCos - trueCos) < 0.002, `cos(${rad}) error exceeded 0.002 (got ${fpCos}, expected ${trueCos})`);
  }
});

test('Vec2FP 2D vector mathematics', () => {
  const v = new Vec2FP(fromInt(3), fromInt(4));
  // 3-4-5 right triangle length
  assert.strictEqual(toInt(v.length()), 5);

  v.normalize();
  assert.ok(Math.abs(toFloat(v.length()) - 1.0) < 0.001);
});

test('Identical 1,000-tick CRC32 lockstep replay hashes', () => {
  // Twin Arena A and Arena B initialized with identical seed 4242
  const arenaA = new LockstepArena(30, 4242);
  const arenaB = new LockstepArena(30, 4242);

  // Initial state hashes must match
  const hashA0 = arenaA.getSnapshotChecksum();
  const hashB0 = arenaB.getSnapshotChecksum();
  assert.strictEqual(hashA0, hashB0);
  assert.ok(typeof hashA0 === 'number');

  // Step both arenas for exactly 1,000 frames
  for (let tick = 0; tick < 1000; tick++) {
    arenaA.step();
    arenaB.step();

    // Periodic checkpoint every 250 frames
    if (tick % 250 === 0) {
      assert.strictEqual(
        arenaA.getSnapshotChecksum(),
        arenaB.getSnapshotChecksum(),
        `Checksum divergence detected at frame ${tick}!`
      );
    }
  }

  // Final 1,000th frame state checksum must be bit-exact identical
  const finalHashA = arenaA.getSnapshotChecksum();
  const finalHashB = arenaB.getSnapshotChecksum();

  assert.strictEqual(finalHashA, finalHashB, 'Final 1,000-frame lockstep hashes must be bit-exact identical!');
});
