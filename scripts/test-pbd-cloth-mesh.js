const test = require('node:test');
const assert = require('node:assert');
const { Cloth, segmentsIntersect, stressColor } = require('../assets/js/pbd-cloth-mesh.js');

const CALM = { columns: 8, rows: 6, gravity: 0, wind: 0, damping: 0.9 };

test('a disturbed mesh converges back to its rest lengths', () => {
  const cloth = new Cloth(CALM);
  cloth.points.forEach((point, i) => {
    if (point.pinned) return;
    point.x += (i % 3) * 4 - 4;
    point.y += (i % 5) * 3 - 6;
    point.px = point.x;
    point.py = point.y;
  });
  const before = cloth.strain();
  for (let i = 0; i < 240; i += 1) cloth.step(1 / 60);
  assert.ok(before > 0.1, 'disturbance was ' + before);
  assert.ok(cloth.strain() < 0.005, 'strain stayed at ' + cloth.strain());
  assert.strictEqual(cloth.torn, 0);
});

test('a single stretched link returns to rest length in one sweep', () => {
  const cloth = new Cloth({ columns: 2, rows: 1 });
  cloth.points[0].pinned = true;
  cloth.points[1].pinned = false;
  cloth.points[1].x += 10;
  cloth.solve();
  assert.ok(Math.abs(cloth.stretch(cloth.links[0]) - 1) < 1e-9);
});

test('pinned vertices never move under gravity and wind', () => {
  const cloth = new Cloth({ columns: 10, rows: 8, wind: 700, gust: 1, tearRatio: 100 });
  const pinned = cloth.points.filter((p) => p.pinned).map((p) => ({ point: p, x: p.x, y: p.y }));
  assert.ok(pinned.length >= 3);
  for (let i = 0; i < 300; i += 1) cloth.step(1 / 60);
  for (const { point, x, y } of pinned) assert.deepStrictEqual([point.x, point.y], [x, y]);
  const free = cloth.points[cloth.points.length - 1];
  assert.ok(Number.isFinite(free.x) && Number.isFinite(free.y));
});

test('wind pushes the free cloth downstream', () => {
  const mean = (cloth) => cloth.points.reduce((sum, p) => sum + p.x, 0) / cloth.points.length;
  const cloth = new Cloth({ columns: 10, rows: 8, wind: 600, gust: 0, drag: 2 });
  const start = mean(cloth);
  for (let i = 0; i < 180; i += 1) cloth.step(1 / 60);
  assert.ok(mean(cloth) > start + 5);
});

test('links past the tear threshold are removed and lighter stretch survives', () => {
  const cloth = new Cloth(Object.assign({}, CALM, { tearRatio: 2 }));
  const [first] = cloth.links;
  cloth.points[first.b].x = cloth.points[first.a].x + first.length * 1.9;
  cloth.tearOverstretched();
  assert.strictEqual(first.broken, false);
  cloth.points[first.b].x = cloth.points[first.a].x + first.length * 2.1;
  assert.ok(cloth.tearOverstretched() >= 1);
  assert.strictEqual(first.broken, true);
  assert.ok(!cloth.activeLinks().includes(first));
});

test('cutting severs crossed links and nothing bridges the gap', () => {
  const cloth = new Cloth(Object.assign({}, CALM, { originX: 0, originY: 0, spacing: 10 }));
  assert.ok(cloth.cut({ x: 35, y: -5 }, { x: 35, y: 55 }) > 0);
  const bridging = cloth.activeLinks().filter((link) => {
    const a = cloth.points[link.a].x;
    const b = cloth.points[link.b].x;
    return Math.min(a, b) < 35 && Math.max(a, b) > 35;
  });
  assert.deepStrictEqual(bridging, []);
});

test('pins can be toggled and bad time steps are ignored', () => {
  const cloth = new Cloth(CALM);
  const id = cloth.index(3, 3);
  assert.strictEqual(cloth.nearest(cloth.points[id].x + 1, cloth.points[id].y, 5), id);
  assert.strictEqual(cloth.togglePin(id), true);
  assert.strictEqual(cloth.togglePin(id), false);
  assert.strictEqual(cloth.togglePin(-1), false);
  cloth.step(NaN);
  cloth.step(-1);
  assert.strictEqual(cloth.time, 0);
});

test('helpers describe intersections and stress colours', () => {
  const p = (x, y) => ({ x, y });
  assert.strictEqual(segmentsIntersect(p(0, 0), p(2, 2), p(0, 2), p(2, 0)), true);
  assert.strictEqual(segmentsIntersect(p(0, 0), p(1, 0), p(0, 1), p(1, 1)), false);
  assert.ok(stressColor(1, 2).startsWith('hsl(210'));
  assert.ok(stressColor(5, 2).startsWith('hsl(0'));
});
