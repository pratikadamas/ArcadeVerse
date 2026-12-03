/**
 * scripts/test-bsp-dungeon-fov.js
 * Automated unit test for BSP Dungeon Generator & Shadowcasting FOV
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const BspDungeonFov = require('../assets/js/bsp-dungeon-fov.js');

test('BspDungeonFov: Seeded PRNG determinism', () => {
  const prng1 = BspDungeonFov.createPrng(9999);
  const prng2 = BspDungeonFov.createPrng(9999);
  for (let i = 0; i < 10; i++) {
    assert.equal(prng1(), prng2());
  }
});

test('BspDungeonFov: Dungeon generation room count and valid bounds', () => {
  const dungeon = new BspDungeonFov.DungeonGenerator(40, 30, 12345);
  dungeon.generate(3);

  assert.ok(dungeon.rooms.length >= 3, 'Must carve multiple rooms');
  for (const r of dungeon.rooms) {
    assert.ok(r.w >= 4 && r.h >= 4);
    assert.ok(r.x >= 0 && r.x + r.w <= 40);
    assert.ok(r.y >= 0 && r.y + r.h <= 30);
  }
});

test('BspDungeonFov: Connectivity between rooms (BFS reachability)', () => {
  const dungeon = new BspDungeonFov.DungeonGenerator(40, 30, 8888);
  dungeon.generate(3);

  // Flood-fill BFS from player position
  const queue = [{ x: dungeon.playerPos.x, y: dungeon.playerPos.y }];
  const visited = new Set([`${dungeon.playerPos.x},${dungeon.playerPos.y}`]);

  while (queue.length > 0) {
    const cur = queue.shift();
    const dirs = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 }
    ];

    for (const d of dirs) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      const key = `${nx},${ny}`;
      if (
        dungeon.inBounds(nx, ny) &&
        dungeon.grid[dungeon.getIndex(nx, ny)] !== BspDungeonFov.TILE.WALL &&
        !visited.has(key)
      ) {
        visited.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  // Verify center of each room is reached
  for (let i = 0; i < dungeon.rooms.length; i++) {
    const r = dungeon.rooms[i];
    const cx = Math.floor(r.x + r.w / 2);
    const cy = Math.floor(r.y + r.h / 2);
    assert.ok(visited.has(`${cx},${cy}`), `Room ${i} center must be reachable`);
  }
});

test('BspDungeonFov: Shadowcasting FOV occlusion behind opaque walls', () => {
  const dungeon = new BspDungeonFov.DungeonGenerator(20, 20, 1);
  dungeon.grid.fill(BspDungeonFov.TILE.FLOOR);
  // Put a continuous wall at col 10
  for (let y = 0; y < 20; y++) {
    dungeon.grid[dungeon.getIndex(10, y)] = BspDungeonFov.TILE.WALL;
  }

  // Place player on left side at (5, 10)
  dungeon.updateFov(5, 10, 8);

  // Col 10 (wall) should be visible
  assert.equal(dungeon.visible[dungeon.getIndex(10, 10)], 1);
  // Col 11 (behind wall) must NOT be visible
  assert.equal(dungeon.visible[dungeon.getIndex(11, 10)], 0);
});

test('BspDungeonFov: ASCII map export', () => {
  const dungeon = new BspDungeonFov.DungeonGenerator(10, 10, 555);
  dungeon.generate(2);
  const ascii = dungeon.exportAscii();
  assert.ok(typeof ascii === 'string');
  assert.ok(ascii.includes('@'), 'Must render player avatar @');
});
