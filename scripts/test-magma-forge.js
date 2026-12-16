/**
 * scripts/test-magma-forge.js
 * Automated unit test for 'Magma Forge' thermodynamic smelting puzzle
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const MagmaForge = require('../games/magma-forge_babin/game.js');

test('MagmaForge: Handcrafted levels data integrity (8 levels)', () => {
  assert.equal(MagmaForge.LEVELS.length, 8, 'Must have at least 8 levels');
  for (let i = 0; i < MagmaForge.LEVELS.length; i++) {
    const lvl = MagmaForge.LEVELS[i];
    assert.equal(lvl.id, i + 1);
    assert.ok(lvl.size >= 6);
    assert.ok(lvl.spawners.length > 0, `Level ${i + 1} must have spawners`);
    assert.ok(lvl.anvils.length > 0, `Level ${i + 1} must have anvils`);
  }
});

test('MagmaForge: Thermodynamic furnace heating and cryo cooling', () => {
  const engine = new MagmaForge.MagmaForgeEngine(0);
  // Set up straight conveyor path with a furnace
  // Spawner at (1, 1) spawns ore at 20C
  // Place furnace at (2, 1) and conveyor at (3, 1)
  engine.setTile(2, 1, MagmaForge.TILE.FURNACE);
  engine.setTile(3, 1, MagmaForge.TILE.CONVEYOR_E);

  // Spawner interval is 2
  engine.step(); // Turn 1
  engine.step(); // Turn 2 -> ore spawns at (1, 1), moves to (2, 1) Furnace -> +50C => 70C
  assert.equal(engine.ores.length, 1);
  assert.equal(engine.ores[0].x, 2);
  assert.equal(engine.ores[0].temp, 70);
});

test('MagmaForge: Level 1 end-to-end solving', () => {
  const engine = new MagmaForge.MagmaForgeEngine(0);
  // Level 1: spawner at (1, 1), anvil at (4, 1) requiring 50C - 90C
  // Route: (2, 1) Furnace, (3, 1) Conveyor_E
  engine.setTile(2, 1, MagmaForge.TILE.FURNACE);
  engine.setTile(3, 1, MagmaForge.TILE.CONVEYOR_E);

  for (let t = 0; t < 10; t++) {
    engine.step();
    if (engine.isSolved) break;
  }

  assert.equal(engine.isSolved, true, 'Level 1 must solve successfully with proper heating and conveyor');
  assert.equal(engine.smeltedCount, 1);
});

test('MagmaForge: Thermal meltdown above 300C ruins ore', () => {
  const engine = new MagmaForge.MagmaForgeEngine(0);
  const ore = new MagmaForge.Ore(99, 1, 2, 290);
  engine.ores.push(ore);
  engine.grid[2 * engine.size + 1] = MagmaForge.TILE.CONVEYOR_E;
  engine.grid[2 * engine.size + 2] = MagmaForge.TILE.FURNACE;

  engine.step(); // Moves from (1, 2) onto Furnace (2, 2): 290 + 50 = 340C > 300C -> melted down
  assert.equal(ore.meltedDown, true);
  assert.equal(engine.ores.length, 0, 'Ruined ore must be removed from active factory list');
});
