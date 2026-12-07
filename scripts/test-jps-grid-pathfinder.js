'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  Grid, searchAStar, searchJPS, validatePath, compare, pathCost, octile, mulberry32, PRESETS
} = require('../assets/js/jps-grid-pathfinder.js');

const EPS = 1e-7;

function randPoint(rand, g) {
  return { x: Math.floor(rand() * g.w), y: Math.floor(rand() * g.h) };
}

function assertAgree(g, s, t, label) {
  const c = compare(g, s, t);
  assert.equal(c.sameReachability, true, label + ': reachability differs');
  if (c.astar.found) {
    assert.ok(Math.abs(c.astar.cost - c.jps.cost) < EPS, label + ': cost ' + c.astar.cost + ' vs ' + c.jps.cost);
    for (const r of [c.astar, c.jps]) {
      const v = validatePath(g, r.path, s, t);
      assert.equal(v.ok, true, label + ': ' + r.algorithm + ' path invalid: ' + v.reason);
      assert.ok(Math.abs(pathCost(r.path) - r.cost) < EPS, label + ': ' + r.algorithm + ' reported cost mismatch');
    }
  }
  return c;
}

describe('octile heuristic', () => {
  it('is exact on an empty grid', () => {
    const g = new Grid(20, 20);
    const rand = mulberry32(1);
    for (let i = 0; i < 100; i++) {
      const s = randPoint(rand, g);
      const t = randPoint(rand, g);
      const a = searchAStar(g, s, t);
      assert.ok(Math.abs(a.cost - octile(t.x - s.x, t.y - s.y)) < EPS);
    }
  });
});

describe('movement rule', () => {
  it('forbids diagonal corner cutting around one obstacle', () => {
    const g = Grid.fromRows([
      '...',
      '.#.',
      '...'
    ]);
    assert.equal(g.canMove(0, 0, 1, 1), false);
    const s = { x: 0, y: 1 };
    const t = { x: 2, y: 1 };
    const c = assertAgree(g, s, t, 'around block');
    // No diagonal may touch the block's corners, so the detour is four straight steps.
    assert.ok(Math.abs(c.astar.cost - 4) < EPS);
  });

  it('forbids squeezing between two diagonal obstacles', () => {
    const g = Grid.fromRows([
      '.#',
      '#.'
    ]);
    assert.equal(g.canMove(0, 0, 1, 1), false);
    const c = assertAgree(g, { x: 0, y: 0 }, { x: 1, y: 1 }, 'diagonal gap');
    assert.equal(c.astar.found, false);
    assert.equal(c.jps.found, false);
  });

  it('allows diagonals through fully open space', () => {
    const g = new Grid(5, 5);
    assert.equal(g.canMove(1, 1, 1, 1), true);
    const c = assertAgree(g, { x: 0, y: 0 }, { x: 4, y: 4 }, 'open diagonal');
    assert.ok(Math.abs(c.jps.cost - 4 * Math.SQRT2) < EPS);
  });

  it('treats cells outside the grid as obstacles', () => {
    const g = new Grid(3, 3);
    assert.equal(g.isBlocked(-1, 0), true);
    assert.equal(g.isBlocked(0, 3), true);
    assert.equal(g.canMove(0, 0, -1, -1), false);
  });
});

describe('edge cases', () => {
  it('start equals goal gives a zero-cost single-cell path', () => {
    const g = new Grid(6, 6);
    const c = assertAgree(g, { x: 3, y: 3 }, { x: 3, y: 3 }, 'same cell');
    assert.equal(c.astar.cost, 0);
    assert.equal(c.jps.cost, 0);
    assert.equal(c.jps.path.length, 1);
  });

  it('blocked start and blocked goal are reported, not searched', () => {
    const g = Grid.fromRows(['#..', '...', '..#']);
    const a = compare(g, { x: 0, y: 0 }, { x: 1, y: 1 });
    assert.equal(a.astar.found, false);
    assert.equal(a.jps.found, false);
    assert.match(a.jps.reason, /start is blocked/);
    const b = compare(g, { x: 0, y: 1 }, { x: 2, y: 2 });
    assert.equal(b.sameReachability, true);
    assert.equal(b.jps.found, false);
    assert.match(b.astar.reason, /goal is blocked/);
  });

  it('endpoints outside the grid are rejected', () => {
    const g = new Grid(4, 4);
    assert.equal(searchJPS(g, { x: -1, y: 0 }, { x: 2, y: 2 }).found, false);
    assert.equal(searchAStar(g, { x: 0, y: 0 }, { x: 9, y: 9 }).found, false);
  });

  it('unreachable goal behind a full wall is reported by both', () => {
    const g = Grid.fromRows([
      '..#..',
      '..#..',
      '..#..',
      '..#..'
    ]);
    const c = assertAgree(g, { x: 0, y: 0 }, { x: 4, y: 3 }, 'wall');
    assert.equal(c.astar.found, false);
    assert.equal(c.jps.found, false);
    assert.equal(c.jps.path.length, 0);
  });

  it('goal enclosed by a diagonal ring is unreachable for both', () => {
    const g = Grid.fromRows([
      '.....',
      '..#..',
      '.#.#.',
      '..#..',
      '.....'
    ]);
    const c = assertAgree(g, { x: 0, y: 0 }, { x: 2, y: 2 }, 'ring');
    assert.equal(c.jps.found, false);
  });

  it('rejects invalid grid sizes', () => {
    assert.throws(() => new Grid(0, 4), RangeError);
    assert.throws(() => new Grid(3.5, 4), RangeError);
  });
});

describe('forced neighbours and jump points', () => {
  it('detours through a single gap and reports a forced jump point', () => {
    const g = Grid.fromRows([
      '.....#.....',
      '.....#.....',
      '.....#.....',
      '...........',
      '.....#.....',
      '.....#.....'
    ]);
    const s = { x: 0, y: 0 };
    const t = { x: 10, y: 5 };
    const c = assertAgree(g, s, t, 'gap');
    assert.equal(c.jps.found, true);
    assert.ok(c.jps.jumpPoints.some((p) => p.kind === 'forced' || p.kind === 'diagonal'));
    assert.ok(c.jps.jumpPath.length < c.jps.path.length, 'jump path is a compressed form of the full path');
  });

  it('expanded path is made of jump points joined by straight or diagonal runs', () => {
    const g = PRESETS.rooms.build().grid;
    const s = PRESETS.rooms.build().start;
    const t = PRESETS.rooms.build().goal;
    const r = searchJPS(g, s, t);
    assert.equal(r.found, true);
    for (let i = 1; i < r.jumpPath.length; i++) {
      const dx = r.jumpPath[i].x - r.jumpPath[i - 1].x;
      const dy = r.jumpPath[i].y - r.jumpPath[i - 1].y;
      assert.ok(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy), 'segment ' + i + ' is straight or diagonal');
    }
  });

  it('counts scanned cells separately from expanded nodes', () => {
    const g = new Grid(30, 30);
    const r = searchJPS(g, { x: 0, y: 0 }, { x: 29, y: 12 });
    assert.ok(r.scanned > r.expanded);
  });
});

describe('random grids: JPS and A* agree', () => {
  const densities = [0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5];
  for (const d of densities) {
    it('density ' + d + ': equal reachability, equal cost, valid paths', () => {
      const rand = mulberry32(1000 + Math.round(d * 100));
      let found = 0;
      for (let i = 0; i < 250; i++) {
        const w = 2 + Math.floor(rand() * 28);
        const h = 2 + Math.floor(rand() * 28);
        const g = new Grid(w, h);
        g.randomize(rand, d);
        const s = randPoint(rand, g);
        const t = randPoint(rand, g);
        const c = assertAgree(g, s, t, 'd=' + d + ' #' + i + ' ' + w + 'x' + h);
        if (c.astar.found) found++;
      }
      assert.ok(found > 0, 'at least one reachable query for this density');
    });
  }

  it('paths never cut corners on dense grids with free endpoints', () => {
    const rand = mulberry32(77);
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      const g = new Grid(24, 24);
      const s = { x: 1, y: 1 };
      const t = { x: 22, y: 22 };
      g.randomize(rand, 0.3, [s, t]);
      const r = searchJPS(g, s, t);
      if (!r.found) continue;
      checked++;
      for (let k = 1; k < r.path.length; k++) {
        const a = r.path[k - 1];
        const b = r.path[k];
        if (a.x !== b.x && a.y !== b.y) {
          assert.equal(g.isFree(b.x, a.y), true);
          assert.equal(g.isFree(a.x, b.y), true);
        }
      }
    }
    assert.ok(checked > 50);
  });
});

describe('expansion counters', () => {
  it('JPS expands no more nodes than A* in aggregate on open grids', () => {
    const rand = mulberry32(31);
    let a = 0;
    let j = 0;
    for (let i = 0; i < 120; i++) {
      const g = new Grid(32, 20);
      g.randomize(rand, i % 3 === 0 ? 0 : 0.03);
      const s = randPoint(rand, g);
      const t = randPoint(rand, g);
      const c = assertAgree(g, s, t, 'open #' + i);
      a += c.astar.expanded;
      j += c.jps.expanded;
    }
    assert.ok(j <= a, 'JPS expanded ' + j + ' vs A* ' + a);
  });

  it('JPS expands a small fraction of A* nodes across a long open corridor', () => {
    const g = new Grid(60, 5);
    const c = assertAgree(g, { x: 0, y: 2 }, { x: 59, y: 2 }, 'corridor');
    assert.ok(c.jps.expanded <= 3, 'JPS expanded ' + c.jps.expanded);
    assert.ok(c.astar.expanded >= 30, 'A* expanded ' + c.astar.expanded);
    assert.ok(c.speedup >= 10);
  });

  it('speedup ratio equals A* expanded divided by JPS expanded', () => {
    const g = new Grid(40, 40);
    const c = compare(g, { x: 0, y: 0 }, { x: 39, y: 17 });
    assert.ok(Math.abs(c.speedup - c.astar.expanded / c.jps.expanded) < 1e-12);
  });

  it('records expansion order with unique cells', () => {
    const g = PRESETS.scatter.build();
    const r = searchAStar(g.grid, g.start, g.goal);
    const seen = new Set(r.expandedOrder.map((p) => p.x + ',' + p.y));
    assert.equal(seen.size, r.expanded);
  });
});

describe('presets', () => {
  for (const key of Object.keys(PRESETS)) {
    it('preset "' + key + '" gives matching results with free endpoints', () => {
      const b = PRESETS[key].build();
      assert.equal(b.grid.isFree(b.start.x, b.start.y), true);
      assert.equal(b.grid.isFree(b.goal.x, b.goal.y), true);
      assertAgree(b.grid, b.start, b.goal, key);
    });
  }
});

describe('validatePath', () => {
  const g = Grid.fromRows(['...', '.#.', '...']);
  const s = { x: 0, y: 0 };
  const t = { x: 2, y: 2 };
  it('accepts a legal path', () => {
    const p = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }, { x: 2, y: 2 }];
    assert.equal(validatePath(g, p, s, t).ok, true);
  });
  it('rejects obstacle crossing, corner cutting, gaps and wrong endpoints', () => {
    assert.equal(validatePath(g, [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }], s, t).ok, false);
    assert.match(validatePath(g, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 1 }, { x: 2, y: 2 }], s, t).reason, /corner/);
    assert.match(validatePath(g, [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 }], { x: 0, y: 1 }, t).reason, /obstacle/);
    assert.match(validatePath(g, [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }], s, t).reason, /adjacent/);
    assert.match(validatePath(g, [{ x: 1, y: 0 }, { x: 2, y: 2 }], s, t).reason, /begin/);
    assert.match(validatePath(g, [{ x: 0, y: 0 }, { x: 1, y: 0 }], s, t).reason, /end/);
    assert.equal(validatePath(g, [], s, t).ok, false);
  });
});
