import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { StratifiedTilemap, BoreholeMinerGame } = require('../games/borehole-miner_your-name/game.js');

describe('Borehole Miner Subterranean Strategy Engine', () => {
  it('generates stratified tilemap with dirt, rock and mineral pockets', () => {
    const world = StratifiedTilemap.generateWorld(20, 40);
    assert.strictEqual(world.length, 40);
    assert.strictEqual(world[0].length, 20);

    // Row 0 is air surface
    assert.strictEqual(world[0][0].type, 'AIR');
    // Subterranean rows have solid materials
    assert.ok(world[10][5].type !== 'AIR');
  });

  it('drilling increases heat and consumes fuel', () => {
    const game = new BoreholeMinerGame(800, 540);
    const initFuel = game.rig.fuel;
    const initHeat = game.rig.heat;

    // Force tile directly below to granite
    game.grid[1][12] = { type: 'GRANITE', hp: 3, val: 2, weight: 1, heat: 15 };

    const res = game.move(0, 1);
    assert.strictEqual(res.moved, true);
    assert.ok(game.rig.fuel < initFuel);
    assert.ok(game.rig.heat > initHeat);
  });

  it('injecting coolant reduces drill heat and consumes coolant', () => {
    const game = new BoreholeMinerGame(800, 540);
    game.rig.heat = 60;
    const initCoolant = game.rig.coolant;

    const ok = game.injectCoolant();
    assert.strictEqual(ok, true);
    assert.strictEqual(game.rig.heat, 25);
    assert.strictEqual(game.rig.coolant, initCoolant - 15);
  });

  it('surface docking sells cargo for credits and refuels rig', () => {
    const game = new BoreholeMinerGame(800, 540);
    game.inventory.push({ type: 'DIAMOND', val: 120 });
    game.rig.cargo = 5;
    game.rig.fuel = 20;

    game.dockAtSurface();
    assert.strictEqual(game.credits, 120);
    assert.strictEqual(game.inventory.length, 0);
    assert.strictEqual(game.rig.cargo, 0);
    assert.strictEqual(game.rig.fuel, 100);
  });

  it('depot upgrades deduct credits and boost rig stats', () => {
    const game = new BoreholeMinerGame(800, 540);
    game.credits = 300;

    const drillOk = game.buyUpgrade('DRILL');
    assert.strictEqual(drillOk, true);
    assert.strictEqual(game.credits, 150);
    assert.strictEqual(game.upgrades.drillBitTier, 2);

    const cargoOk = game.buyUpgrade('CARGO');
    assert.strictEqual(cargoOk, true);
    assert.strictEqual(game.credits, 50);
    assert.strictEqual(game.rig.maxCargo, 50);
  });
});
