/**
 * test-microtonal-sequencer.js
 * Unit tests for Microtonal 19-TET, Just Intonation & Bohlen-Pierce Sequencer.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  MicrotonalSequencer,
  generateTuningTable,
  computeCentsDeviation12TET,
  ratioToCents
} = require('../assets/js/microtonal-sequencer.js');

test('Just Intonation pure frequency ratios and cents accuracy', () => {
  // Pure fifth = 3/2 -> 701.955 cents (requirement from issue!)
  const centsFifth = ratioToCents(3 / 2);
  assert.ok(Math.abs(centsFifth - 701.955) < 0.001, `Pure 3/2 fifth must be ~701.955 cents (got ${centsFifth})`);

  // Pure major third = 5/4 -> 386.314 cents
  const centsThird = ratioToCents(5 / 4);
  assert.ok(Math.abs(centsThird - 386.314) < 0.001);

  // Pure octave = 2/1 -> exactly 1200 cents
  const centsOctave = ratioToCents(2 / 1);
  assert.strictEqual(centsOctave, 1200);

  // Generate table
  const jiTable = generateTuningTable('just', 440);
  assert.strictEqual(jiTable.length, 8);
  assert.strictEqual(jiTable[0].freq, 440); // 1/1
  assert.strictEqual(jiTable[4].freq, 440 * 1.5); // 3/2
  assert.strictEqual(jiTable[7].freq, 880); // 2/1
});

test('19-TET octave equivalence: step 19 == 2 * f0', () => {
  const f0 = 440;
  const table19 = generateTuningTable('19tet', f0, 20);
  assert.strictEqual(table19.length, 20);

  // Step 0 is unison
  assert.strictEqual(table19[0].freq, f0);

  // Step 19 is exactly 1 octave (2 * f0)
  assert.ok(Math.abs(table19[19].freq - 2 * f0) < 0.0001);
  assert.ok(Math.abs(table19[19].cents - 1200) < 0.0001);

  // Step 11 is 19-TET fifth: 2^(11/19) ~ 694.737 cents (flat fifth compared to 700c)
  assert.ok(Math.abs(table19[11].cents - 694.737) < 0.01);
});

test('Bohlen-Pierce non-octave tritave system: step 13 == 3 * f0', () => {
  const f0 = 440;
  const tableBP = generateTuningTable('bohlen_pierce', f0, 14);
  assert.strictEqual(tableBP.length, 14);

  // Step 0 is unison
  assert.strictEqual(tableBP[0].freq, f0);

  // Step 13 is tritave (3 * f0)
  assert.ok(Math.abs(tableBP[13].freq - 3 * f0) < 0.0001);
  assert.ok(Math.abs(tableBP[13].ratio - 3.0) < 0.0001);
});

test('Cents deviation calculation relative to 12-TET', () => {
  const f0 = 440;
  // Pure 5/4 third = 550 Hz. In 12-TET, major third is 400c (554.37 Hz).
  // Pure third is ~386.3c -> deviation ~ -14 cents
  const dev = computeCentsDeviation12TET(f0 * 1.25, f0);
  assert.strictEqual(dev.nearestSemitone, 4);
  assert.strictEqual(dev.centsDeviation, -14);

  // Exact 12-TET semitone (e.g. 100c) should have 0 deviation
  const devExact = computeCentsDeviation12TET(f0 * Math.pow(2, 7 / 12), f0);
  assert.strictEqual(devExact.centsDeviation, 0);
});

test('MicrotonalSequencer class orchestration and cell toggling', () => {
  const seq = new MicrotonalSequencer({ f0: 440, system: '19tet', numCols: 16 });
  assert.strictEqual(seq.tuningTable.length, 20);
  assert.strictEqual(seq.grid.length, 20);
  assert.strictEqual(seq.grid[0].length, 16);

  seq.toggleCell(0, 0);
  assert.strictEqual(seq.grid[0][0], 1);
  seq.toggleCell(0, 0);
  assert.strictEqual(seq.grid[0][0], 0);

  seq.setSystem('just');
  assert.strictEqual(seq.tuningTable.length, 8);
  assert.strictEqual(seq.grid.length, 8);
});
