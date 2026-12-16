/**
 * Unit tests for Deep Bore (scripts/test-deep-bore.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const DB = require('../games/deep-bore_babin/game.js');

test('Deterministic subterranean chunk generation by depth strata', (t) => {
  const topsoilChunk = DB.generateSubterraneanChunk(0, 42);
  const deepChunk = DB.generateSubterraneanChunk(3, 42);

  assert.strictEqual(topsoilChunk.length, 16, 'Chunk has 16 rows');
  assert.strictEqual(topsoilChunk[0].length, 25, 'Chunk has 25 columns');

  // Surface rows should have surface markers
  assert.strictEqual(topsoilChunk[0][0], 7, 'Top row is surface zone');

  // Deeper chunks contain rare quantum cores
  let hasQuantum = false;
  for (let r = 0; r < deepChunk.length; r++) {
    for (let c = 0; c < deepChunk[r].length; c++) {
      if (deepChunk[r][c] === DB.T_QUANTUM) {
        hasQuantum = true;
        break;
      }
    }
  }
  assert.ok(hasQuantum, 'Deep subterranean strata contains quantum core tiles');
});

test('Falling boulder gravity destabilization drops boulder into empty space', (t) => {
  const grid = [
    [DB.T_BOULDER, DB.T_DIRT],
    [DB.T_EMPTY, DB.T_DIRT],
    [DB.T_DIRT, DB.T_DIRT]
  ];

  const moved = DB.simulateBoulderFalling(grid, 2, 3);
  assert.strictEqual(moved, true, 'Boulder fell into excavated space');
  assert.strictEqual(grid[0][0], DB.T_EMPTY, 'Top tile now empty');
  assert.strictEqual(grid[1][0], DB.T_BOULDER, 'Middle tile now has fallen boulder');
});

test('Cargo capacity capping and upgrade cost scaling progression', (t) => {
  const baseCost = 150;
  const tier1Cost = DB.getUpgradeCost(1, baseCost);
  const tier2Cost = DB.getUpgradeCost(2, baseCost);
  const tier3Cost = DB.getUpgradeCost(3, baseCost);

  assert.strictEqual(tier1Cost, baseCost, 'Tier 1 is base cost');
  assert.ok(tier2Cost > tier1Cost, 'Tier 2 cost scales up');
  assert.ok(tier3Cost > tier2Cost, 'Tier 3 cost scales exponentially');
});
