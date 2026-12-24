/**
 * Automated Unit Test Suite for ArcadeSpurGearKinematics
 * Issue #1813 - Meshing Spur Gear-Train Angular Velocity and Jam-Lock Kinematics Sandbox
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const sgk = require('../../features/spur-gear-kinematics_pratikadamas/feature.js');

test('computePitchRadius and computeMeshDistance compute exact involute pitch geometry', () => {
  const m = 4;
  assert.equal(sgk.computePitchRadius(12, m), 24);
  assert.equal(sgk.computePitchRadius(36, m), 72);
  assert.equal(sgk.computeMeshDistance(12, 36, m), 96);
});

test('solveGearTrain propagates angular velocity and torque ratios across multi-gear and compound shafts', () => {
  // Challenge 2: 12:1 compound reduction (12->36 coaxial with 10->40) at 120 RPM, 10 Nm
  const setup = sgk.CHALLENGES['compound-12-1'].setup();
  const edges = sgk.detectMeshEdges(setup.gears, setup.coaxialPairs, sgk.DEFAULT_MODULE_PITCH);
  const sol = sgk.solveGearTrain(setup.gears, edges);

  assert.equal(sol.jammed, false);
  assert.equal(sol.omegaById.G1, 120);
  // Stage 1: G2 = -120 * (12/36) = -40 RPM, Torque = -10 * (36/12) = -30
  assert.ok(Math.abs(sol.omegaById.G2 - (-40)) < 1e-6);
  assert.ok(Math.abs(sol.torqueById.G2 - (-30)) < 1e-6);
  // Coaxial shaft: G3 = G2 = -40 RPM
  assert.ok(Math.abs(sol.omegaById.G3 - (-40)) < 1e-6);
  // Stage 2: G4 = -(-40) * (10/40) = +10 RPM (120 / 10 = 12:1 reduction!)
  assert.ok(Math.abs(sol.omegaById.G4 - 10) < 1e-6);
  assert.ok(Math.abs(sol.torqueById.G4 - 120) < 1e-6);
});

test('solveGearTrain detects odd-cycle mechanical jam locks and halts jammed rotation', () => {
  const setup = sgk.CHALLENGES['odd-cycle-jam'].setup();
  const edges = sgk.detectMeshEdges(setup.gears, setup.coaxialPairs, sgk.DEFAULT_MODULE_PITCH);
  const sol = sgk.solveGearTrain(setup.gears, edges);

  assert.equal(sol.jammed, true, '3-gear triangle mesh must trigger odd-cycle jam lock');
  assert.ok(sol.jammedGearIds.length >= 2);
  assert.equal(sol.omegaById.G1, 0, 'Jammed train must halt rotation');
  assert.equal(sol.omegaById.G2, 0);
  assert.equal(sol.omegaById.G3, 0);
});

test('Ensures zero Unicode emojis across all spur-gear-kinematics files', () => {
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/u;

  const filesToCheck = [
    'features/spur-gear-kinematics_pratikadamas/feature.js',
    'features/spur-gear-kinematics_pratikadamas/feature.css',
    'scripts/tests/test-spur-gear-kinematics.js'
  ];

  for (const relPath of filesToCheck) {
    const fullPath = path.join(__dirname, '../..', relPath);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Found forbidden Unicode emoji in ${relPath}`);
  }
});
