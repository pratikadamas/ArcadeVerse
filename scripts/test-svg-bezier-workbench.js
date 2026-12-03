/**
 * Unit tests for SVG Bezier Workbench (scripts/test-svg-bezier-workbench.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const SBW = require('../assets/js/svg-bezier-workbench.js');

test('Snap-coordinate rounding to nearest grid unit', (t) => {
  // Snap enabled
  assert.strictEqual(SBW.snapCoordinate(12.3, 24, true), 12);
  assert.strictEqual(SBW.snapCoordinate(12.7, 24, true), 13);
  assert.strictEqual(SBW.snapCoordinate(0.1, 24, true), 0);

  // Snap disabled
  assert.strictEqual(SBW.snapCoordinate(12.34, 24, false), 12.3);
});

test('SVG path d serialization formatting (M, C, Z)', (t) => {
  const points = [
    { x: 10, y: 10, cp1: { x: 10, y: 10 }, cp2: { x: 15, y: 10 } },
    { x: 20, y: 20, cp1: { x: 20, y: 15 }, cp2: { x: 20, y: 20 } }
  ];

  const pathD = SBW.serializePathD(points, false);
  assert.ok(pathD.startsWith('M 10.0 10.0'), 'Starts with Move command');
  assert.ok(pathD.includes('C 15.0 10.0 20.0 15.0 20.0 20.0'), 'Includes cubic Bezier segment');

  // Closed path
  const closedPathD = SBW.serializePathD(points, true);
  // With 2 points closed flag doesn't emit Z unless points.length > 2
  const threePoints = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 }
  ];
  const threeClosedD = SBW.serializePathD(threePoints, true);
  assert.ok(threeClosedD.endsWith('Z'), 'Closed path ends with Z');
});

test('Valid standalone SVG markup generator', (t) => {
  const points = [{ x: 5, y: 5 }, { x: 15, y: 15 }];
  const svgMarkup = SBW.generateSvgMarkup(points, false, 24, '#38bdf8', 'none');

  assert.ok(svgMarkup.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svgMarkup.includes('viewBox="0 0 24 24"'));
  assert.ok(svgMarkup.includes('stroke="#38bdf8"'));
});

test('Undo and redo stack operations on points', (t) => {
  const wb = new SBW.SvgBezierWorkbench();
  assert.strictEqual(wb.points.length, 4);

  // Modify points
  wb.pushHistory();
  wb.points.push({ x: 0, y: 0 });
  assert.strictEqual(wb.points.length, 5);

  // Undo
  wb.undo();
  assert.strictEqual(wb.points.length, 4);

  // Redo
  wb.redo();
  assert.strictEqual(wb.points.length, 5);
});
