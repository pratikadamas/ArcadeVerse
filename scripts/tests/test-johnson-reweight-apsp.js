const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const jra = require('../../assets/standalone/js/johnson-reweight-apsp.js');

test('exact APSP distance matrix agreement against Floyd-Warshall on signed graph', () => {
  const edges = [
    { u: 0, v: 1, w: 3 },
    { u: 1, v: 2, w: -4 },
    { u: 2, v: 3, w: 2 },
    { u: 3, v: 0, w: 1 },
    { u: 0, v: 2, w: 5 },
    { u: 1, v: 3, w: 6 }
  ];

  const johnson = jra.johnsonAPSP(4, edges);
  const fw = jra.floydWarshall(4, edges);

  assert.equal(johnson.ok, true);
  for (const rw of johnson.reweightedEdges) {
    assert.ok(rw.w >= 0, `reweighted edge ${rw.u}->${rw.v} must be >= 0, got ${rw.w}`);
  }
  assert.deepEqual(johnson.dist, fw);
});

test('explicit negative-cycle rejection', () => {
  const negCycleEdges = [
    { u: 0, v: 1, w: 1 },
    { u: 1, v: 2, w: -2 },
    { u: 2, v: 0, w: -1 }
  ];
  const res = jra.johnsonAPSP(3, negCycleEdges);
  assert.equal(res.ok, false);
  assert.equal(res.negativeCycle, true);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/johnson-reweight-apsp.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/css/johnson-reweight-apsp.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
