const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const fbl = require('../assets/js/fortunes-beachline-lab.js');

test('exact Voronoi edge equidistance invariants', () => {
  const sites = [
    { x: 100, y: 100 },
    { x: 300, y: 120 },
    { x: 220, y: 260 },
    { x: 400, y: 240 }
  ];
  const diag = fbl.computeVoronoi(sites);
  assert.ok(diag.edges.length > 0);

  for (const e of diag.edges) {
    const sA = sites[e.siteA];
    const sB = sites[e.siteB];
    const d1A = Math.hypot(e.p1.x - sA.x, e.p1.y - sA.y);
    const d1B = Math.hypot(e.p1.x - sB.x, e.p1.y - sB.y);
    const d2A = Math.hypot(e.p2.x - sA.x, e.p2.y - sA.y);
    const d2B = Math.hypot(e.p2.x - sB.x, e.p2.y - sB.y);
    assert.ok(Math.abs(d1A - d1B) < 1e-6, `p1 not equidistant: ${d1A} vs ${d1B}`);
    assert.ok(Math.abs(d2A - d2B) < 1e-6, `p2 not equidistant: ${d2A} vs ${d2B}`);
  }
});

test('circumcircle emptiness over all Delaunay-dual Voronoi vertices', () => {
  const sites = [
    { x: 50, y: 60 },
    { x: 200, y: 40 },
    { x: 310, y: 140 },
    { x: 140, y: 220 },
    { x: 260, y: 270 }
  ];
  const diag = fbl.computeVoronoi(sites);
  assert.ok(diag.vertices.length >= 2);

  for (const v of diag.vertices) {
    for (let i = 0; i < sites.length; i++) {
      const dist = Math.hypot(sites[i].x - v.x, sites[i].y - v.y);
      assert.ok(dist >= v.r - 1e-6, `site ${i} (${dist}) inside circumcircle (${v.r})`);
    }
  }
});

test('degenerate co-linear site handling', () => {
  const collinear = [
    { x: 50, y: 100 },
    { x: 150, y: 100 },
    { x: 250, y: 100 }
  ];
  const diag = fbl.computeVoronoi(collinear);
  assert.equal(diag.vertices.length, 0);
  assert.equal(diag.edges.length, 2);
  for (const e of diag.edges) {
    assert.ok(Number.isFinite(e.p1.x) && Number.isFinite(e.p2.x));
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/fortunes-beachline-lab.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/fortunes-beachline-lab.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
