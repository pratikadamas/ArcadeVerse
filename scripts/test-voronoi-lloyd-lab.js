const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Voronoi Lloyd lab CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'voronoi-lloyd-lab.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'voronoi-lloyd-lab.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.voronoi-lab-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#voronoi-canvas'), 'Contains canvas reference');
});

test('Polygon centroid shoelace calculation exactness on canonical shapes', () => {
  const { computePolygonCentroid } = require('../assets/js/voronoi-lloyd-lab.js');

  // 10x10 square: corners (0,0), (10,0), (10,10), (0,10)
  const square = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 }
  ];
  const sqRes = computePolygonCentroid(square);
  assert.strictEqual(sqRes.area, 100);
  assert.strictEqual(sqRes.cx, 5);
  assert.strictEqual(sqRes.cy, 5);

  // Triangle: (0,0), (6,0), (0,6) -> area 18, centroid (2, 2)
  const tri = [
    { x: 0, y: 0 },
    { x: 6, y: 0 },
    { x: 0, y: 6 }
  ];
  const triRes = computePolygonCentroid(tri);
  assert.strictEqual(triRes.area, 18);
  assert.strictEqual(triRes.cx, 2);
  assert.strictEqual(triRes.cy, 2);
});

test('Voronoi nearest-site property: all points in a cell are closest to that cell site', () => {
  const { computeVoronoiCells } = require('../assets/js/voronoi-lloyd-lab.js');
  const sites = [
    { x: 50, y: 50 },
    { x: 150, y: 50 },
    { x: 50, y: 150 },
    { x: 150, y: 150 }
  ];
  const cells = computeVoronoiCells(sites, 200, 200);
  assert.strictEqual(cells.length, 4);

  // Verify that each cell's centroid is closest to its own site
  cells.forEach(cell => {
    const ownDist = Math.hypot(cell.centroid.x - cell.site.x, cell.centroid.y - cell.site.y);
    sites.forEach(other => {
      const otherDist = Math.hypot(cell.centroid.x - other.x, cell.centroid.y - other.y);
      assert.ok(ownDist <= otherDist + 1e-4, 'Centroid must be closest to own site');
    });
  });
});

test('Lloyd relaxation iterations reduce cell area variance', () => {
  const { VoronoiLloydLab } = require('../assets/js/voronoi-lloyd-lab.js');
  const lab = new VoronoiLloydLab();

  // Create heavily clumped seeds
  lab.sites = [
    { x: 20, y: 20 },
    { x: 25, y: 22 },
    { x: 22, y: 28 },
    { x: 200, y: 200 },
    { x: 300, y: 300 }
  ];
  lab.recompute();

  const initialVariance = lab.getAreaVariance();

  // Perform 4 Lloyd relaxation steps
  for (let i = 0; i < 4; i++) {
    lab.relaxStep();
  }

  const relaxedVariance = lab.getAreaVariance();
  assert.ok(relaxedVariance < initialVariance, 'Lloyd relaxation must reduce area variance');
});
