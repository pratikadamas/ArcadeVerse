import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { RunicGridSolver, GlyphWeaverGame } = require('../games/glyph-weaver_your-name/game.js');

describe('Glyph Weaver Runic Spell-Grid Tactics', () => {
  it('correctly rotates conduit tile exits by 90-degree steps', () => {
    const tile = { type: 'BEND', rotation: 0 };
    // Base BEND at 0 deg: UP, RIGHT
    assert.deepStrictEqual(RunicGridSolver.getTileExits(tile), ['UP', 'RIGHT']);

    tile.rotation = 90;
    // BEND at 90 deg: RIGHT, DOWN
    assert.deepStrictEqual(RunicGridSolver.getTileExits(tile), ['RIGHT', 'DOWN']);

    tile.rotation = 180;
    // BEND at 180 deg: DOWN, LEFT
    assert.deepStrictEqual(RunicGridSolver.getTileExits(tile), ['DOWN', 'LEFT']);
  });

  it('traces connected conduit paths with BFS flow', () => {
    // 3x3 small grid
    const grid = [
      [{ type: 'CROSS', rotation: 0 }, { type: 'CROSS', rotation: 0 }, { type: 'CROSS', rotation: 0 }],
      [{ type: 'CROSS', rotation: 0 }, { type: 'CROSS', rotation: 0 }, { type: 'CROSS', rotation: 0 }],
      [{ type: 'CROSS', rotation: 0 }, { type: 'CROSS', rotation: 0 }, { type: 'CROSS', rotation: 0 }]
    ];

    const res = RunicGridSolver.traceFlow(grid, 1, 2);
    // All tiles cross-connected, flow covers entire 3x3
    assert.strictEqual(res.pathLength, 9);
    assert.strictEqual(res.multiplier, 1.0);
  });

  it('amplifiers double combo chain damage', () => {
    const grid = [
      [{ type: 'CROSS', rotation: 0, isAmplifier: true }, { type: 'CROSS', rotation: 0 }]
    ];
    const res = RunicGridSolver.traceFlow(grid, 1, 0);
    assert.strictEqual(res.multiplier, 2.0);
  });

  it('supports undoing tile rotations and state snapshots', () => {
    const game = new GlyphWeaverGame(7, 7);
    const origRot = game.grid[3][3].rotation;
    const origAp = game.actionPoints;

    game.rotateTile(3, 3);
    assert.strictEqual(game.grid[3][3].rotation, (origRot + 90) % 360);
    assert.strictEqual(game.actionPoints, origAp - 1);

    game.undo();
    assert.strictEqual(game.grid[3][3].rotation, origRot);
    assert.strictEqual(game.actionPoints, origAp);
  });

  it('enemy advance Damages Sanctum upon reaching bottom row', () => {
    const game = new GlyphWeaverGame(7, 7);
    game.enemies = [{ id: 1, c: 3, r: 6, hp: 20 }];
    const initHp = game.sanctumHp;

    game.endTurn();
    assert.ok(game.sanctumHp < initHp);
    assert.strictEqual(game.enemies.length, 0);
  });
});
