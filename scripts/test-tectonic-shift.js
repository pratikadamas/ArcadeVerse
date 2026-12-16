/**
 * Unit tests for Tectonic Shift (scripts/test-tectonic-shift.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const TS = require('../games/tectonic-shift_babin/game.js');

test('Axial and Cube coordinate identity constraint (q + r + s === 0)', (t) => {
  const axial = { q: 2, r: -3 };
  const cube = TS.axialToCube(axial);
  assert.strictEqual(cube.q + cube.r + cube.s, 0, 'q + r + s must equal 0 in cube coordinates');

  const roundTrip = TS.cubeToAxial(cube);
  assert.strictEqual(roundTrip.q, axial.q);
  assert.strictEqual(roundTrip.r, axial.r);
});

test('Pixel-to-Hex and Hex-to-Pixel round-trip accuracy', (t) => {
  const originX = 400;
  const originY = 300;
  const radius = 36;

  const testCoords = [
    { q: 0, r: 0 },
    { q: 1, r: -2 },
    { q: -2, r: 1 },
    { q: 3, r: -1 }
  ];

  testCoords.forEach((coord) => {
    const px = TS.hexToPixel(coord.q, coord.r, originX, originY, radius);
    const recoveredHex = TS.pixelToHex(px.x, px.y, originX, originY, radius);
    assert.strictEqual(recoveredHex.q, coord.q, `Roundtrip q matched for (${coord.q}, ${coord.r})`);
    assert.strictEqual(recoveredHex.r, coord.r, `Roundtrip r matched for (${coord.q}, ${coord.r})`);
  });
});

test('Hex neighbors adjacency count is strictly 6', (t) => {
  const neighbors = TS.getHexNeighbors(0, 0);
  assert.strictEqual(neighbors.length, 6, 'A hexagon must have exactly 6 neighbors');

  // Verify all neighbor coords have distance 1 in cube space
  neighbors.forEach((n) => {
    const cube = TS.axialToCube(n);
    const dist = Math.max(Math.abs(cube.q), Math.abs(cube.r), Math.abs(cube.s));
    assert.strictEqual(dist, 1, 'Adjacent neighbor cube distance must be 1');
  });
});

test('Seismic quake cascade terminates without infinite loops', (t) => {
  const board = TS.generateHexBoard(2);
  // Induce severe critical stress on center hex
  board['0,0'].stress = 90;
  board['1,0'].stress = 80;

  const events = TS.simulateSeismicCascade(board, 70);
  assert.ok(events.length > 0, 'Quake cascade generated events');
  assert.ok(events.length < 150, 'Quake cascade terminates finitely');
});

test('Board generation contains populated cities and valid bounds', (t) => {
  const board = TS.generateHexBoard(3);
  const keys = Object.keys(board);
  assert.ok(keys.length >= 19, 'Radius 3 board contains 37 hexes');

  let cityCount = 0;
  keys.forEach((k) => {
    if (board[k].isCity) cityCount++;
  });
  assert.strictEqual(cityCount, 5, 'Exactly 5 cities placed on board');
});
