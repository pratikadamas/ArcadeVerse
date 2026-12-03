/**
 * test-waveguide-drum-pde.js
 * Unit tests for 2D Waveguide Drumhead Membrane PDE Percussion Physical Modeling.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  WaveguideDrumPDE,
  createBoundaryMask,
  MAX_CFL_C,
  PRESETS
} = require('../assets/js/waveguide-drum-pde.js');

test('Courant-Friedrichs-Lewy (CFL) stability constant clamp', () => {
  assert.ok(MAX_CFL_C <= 0.5, 'CFL parameter c must not exceed 0.5 for 2D numerical stability');
  const drum = new WaveguideDrumPDE({ c: 0.99 });
  assert.ok(drum.c <= 0.5, 'Constructor must clamp c to <= MAX_CFL_C');
});

test('Clamped boundary mask creation and edge pinning invariance', () => {
  const N = 32;
  const squareMask = createBoundaryMask(N, 'square');
  const circleMask = createBoundaryMask(N, 'circle');

  // Verify all perimeter points are clamped (0) in square mask
  for (let x = 0; x < N; x++) {
    assert.strictEqual(squareMask[0 * N + x], 0, 'Top edge must be clamped');
    assert.strictEqual(squareMask[(N - 1) * N + x], 0, 'Bottom edge must be clamped');
  }
  for (let y = 0; y < N; y++) {
    assert.strictEqual(squareMask[y * N + 0], 0, 'Left edge must be clamped');
    assert.strictEqual(squareMask[y * N + (N - 1)], 0, 'Right edge must be clamped');
  }

  // Inside center points must be active (1)
  assert.strictEqual(squareMask[Math.floor(N / 2) * N + Math.floor(N / 2)], 1);
  assert.strictEqual(circleMask[Math.floor(N / 2) * N + Math.floor(N / 2)], 1);

  // Corners of circle must be clamped (0)
  assert.strictEqual(circleMask[0], 0);
  assert.strictEqual(circleMask[N - 1], 0);
});

test('2D FDTD solver stability and non-NaN energy decay under damping', () => {
  const drum = new WaveguideDrumPDE({ gridSize: 32, c: 0.45, damping: 0.02, shape: 'circle' });
  
  // Strike center
  drum.strike(0.5, 0.5, 1.0);
  const initialEnergy = drum.computeTotalEnergy();
  assert.ok(initialEnergy > 0, 'Initial strike should inject positive energy');

  // Run 500 PDE steps
  for (let i = 0; i < 500; i++) {
    drum.stepPDE();
  }

  const finalEnergy = drum.computeTotalEnergy();
  assert.ok(!isNaN(finalEnergy), 'Final energy must not be NaN');
  assert.ok(isFinite(finalEnergy), 'Final energy must be finite');
  assert.ok(finalEnergy < initialEnergy, 'Energy must strictly decay over time under positive damping');

  // Clamped rim vertices must remain exactly 0.0
  const mask = drum.mask;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 0) {
      assert.strictEqual(drum.uCurr[i], 0, 'Masked rim vertices must stay zero');
    }
  }
});

test('Center strike vs Rim strike timbral differentiation', () => {
  const drum = new WaveguideDrumPDE({ gridSize: 32, c: 0.42, damping: 0.01 });

  // Center strike audio synthesis
  const centerPcm = drum.synthesizeAudioBuffer(11025, 0.2, 0.5, 0.5, 1.0);
  // Rim strike audio synthesis
  const rimPcm = drum.synthesizeAudioBuffer(11025, 0.2, 0.85, 0.5, 1.0);

  assert.strictEqual(centerPcm.length, rimPcm.length);
  assert.ok(!isNaN(centerPcm[100]));
  assert.ok(!isNaN(rimPcm[100]));

  // Count zero crossings over initial 500 samples (rim hit excites higher inharmonic frequencies)
  let centerZeroCrossings = 0;
  let rimZeroCrossings = 0;
  for (let i = 1; i < 500; i++) {
    if ((centerPcm[i] >= 0 && centerPcm[i - 1] < 0) || (centerPcm[i] < 0 && centerPcm[i - 1] >= 0)) {
      centerZeroCrossings++;
    }
    if ((rimPcm[i] >= 0 && rimPcm[i - 1] < 0) || (rimPcm[i] < 0 && rimPcm[i - 1] >= 0)) {
      rimZeroCrossings++;
    }
  }

  assert.ok(centerZeroCrossings > 0, 'Center strike should oscillate');
  assert.ok(rimZeroCrossings > 0, 'Rim strike should oscillate');
  assert.notStrictEqual(centerZeroCrossings, rimZeroCrossings, 'Center and rim strikes must have distinct zero-crossing frequencies');
});

test('Presets are properly configured', () => {
  assert.ok(PRESETS.timpani);
  assert.ok(PRESETS.snare);
  assert.ok(PRESETS.tabla);
  assert.ok(PRESETS.metal_plate);

  for (const key of Object.keys(PRESETS)) {
    const p = PRESETS[key];
    assert.ok(p.c <= MAX_CFL_C, `Preset ${key} c must adhere to CFL condition`);
    assert.ok(p.damping > 0, `Preset ${key} damping must be positive`);
  }
});
