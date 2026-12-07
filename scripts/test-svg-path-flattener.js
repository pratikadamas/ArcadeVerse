'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  parsePathData, toAbsoluteSegments, arcToCubics, flattenCubic, flattenQuad,
  flattenPath, cubicPoint, quadPoint, maxDeviation, distanceToPolyline
} = require('../assets/js/svg-path-flattener.js');

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + ' !~ ' + b);
const segs = d => toAbsoluteSegments(parsePathData(d).commands);

describe('Parsing M/L/C/Q/Z', () => {
  it('parses the basic command set with arguments and indices', () => {
    const r = parsePathData('M10 20 L30 40 C1 2 3 4 5 6 Q7 8 9 10 Z');
    assert.equal(r.error, null);
    assert.deepEqual(r.commands.map(c => c.cmd), ['M', 'L', 'C', 'Q', 'Z']);
    assert.deepEqual(r.commands[2].args, [1, 2, 3, 4, 5, 6]);
    assert.equal(r.commands[1].index, 7);
  });
  it('treats empty and whitespace-only data as an empty path without error', () => {
    assert.deepEqual(parsePathData(''), { commands: [], error: null });
    assert.deepEqual(parsePathData('  \n\t'), { commands: [], error: null });
  });
  it('handles compact numbers and separators', () => {
    const r = parsePathData('M.5.5L-.5-.5l1e-3,2E2 M1,2');
    assert.equal(r.error, null);
    assert.deepEqual(r.commands[0].args, [0.5, 0.5]);
    assert.deepEqual(r.commands[1].args, [-0.5, -0.5]);
    assert.deepEqual(r.commands[2].args, [0.001, 200]);
    assert.deepEqual(r.commands[3].args, [1, 2]);
  });
  it('expands implicit repeats and turns repeated M into L', () => {
    const r = parsePathData('M0 0 1 1 2 2 L3 3 4 4 m5 5 6 6');
    assert.deepEqual(r.commands.map(c => c.cmd), ['M', 'L', 'L', 'L', 'L', 'm', 'l']);
    const c = parsePathData('M0 0 C1 1 2 2 3 3 4 4 5 5 6 6');
    assert.deepEqual(c.commands.map(x => x.cmd), ['M', 'C', 'C']);
  });
  it('accepts arc flags without separators and normalises negative radii', () => {
    const r = parsePathData('M0 0a5 5 0 1110 0 -3 -4 0 0010 0');
    assert.equal(r.error, null);
    assert.deepEqual(r.commands[1].args, [5, 5, 0, 1, 1, 10, 0]);
    assert.deepEqual(r.commands[2].args.slice(0, 2), [3, 4]);
  });
});

describe('Absolute and relative equivalence', () => {
  it('relative commands equal absolute ones', () => {
    const abs = 'M10 10 L20 10 H40 V30 C50 30 60 40 70 50 Q80 60 90 50 Z';
    const rel = 'm10 10 l10 0 h20 v20 c10 0 20 10 30 20 q10 10 20 0 z';
    assert.deepEqual(segs(rel), segs(abs));
  });
  it('relative moveto after Z starts from the subpath start', () => {
    const s = segs('M10 10 L20 10 L20 20 Z m5 5 l1 1');
    const moves = s.filter(x => x.type === 'M');
    assert.deepEqual([moves[1].x, moves[1].y], [15, 15]);
  });
  it('H and V become lines that keep the other coordinate', () => {
    const s = segs('M5 6 H15 V26 h-5 v-10');
    assert.deepEqual(s.slice(1).map(x => [x.x, x.y]), [[15, 6], [15, 26], [10, 26], [10, 16]]);
  });
});

describe('Reflection for S and T', () => {
  it('S reflects the previous cubic control point', () => {
    const s = segs('M0 0 C10 0 20 10 30 10 S50 20 60 10');
    const c2 = s[2];
    assert.equal(c2.type, 'C');
    assert.deepEqual([c2.x1, c2.y1], [40, 10]);
    assert.deepEqual([c2.x2, c2.y2], [50, 20]);
  });
  it('S without a preceding C uses the current point', () => {
    const s = segs('M5 5 L10 10 S20 20 30 10');
    assert.deepEqual([s[2].x1, s[2].y1], [10, 10]);
  });
  it('T reflects the previous quadratic control point and chains', () => {
    const s = segs('M0 0 Q10 20 20 0 T40 0 T60 0');
    assert.deepEqual([s[2].x1, s[2].y1], [30, -20]);
    assert.deepEqual([s[3].x1, s[3].y1], [50, 20]);
  });
  it('T after a non-quadratic command has no reflection', () => {
    const s = segs('M0 0 L10 0 T20 0');
    assert.deepEqual([s[2].x1, s[2].y1], [10, 0]);
  });
  it('relative s and t match absolute ones', () => {
    assert.deepEqual(segs('M0 0 C10 0 20 10 30 10 s20 10 30 0'), segs('M0 0 C10 0 20 10 30 10 S50 20 60 10'));
    assert.deepEqual(segs('M0 0 Q10 20 20 0 t20 0'), segs('M0 0 Q10 20 20 0 T40 0'));
  });
});

describe('Arcs', () => {
  it('a half circle stays on the circle and hits the endpoint exactly', () => {
    const s = arcToCubics(0, 0, 10, 10, 0, 0, 1, 20, 0);
    assert.equal(s.length, 2);
    const last = s[s.length - 1];
    assert.deepEqual([last.x, last.y], [20, 0]);
    let p0 = [0, 0];
    s.forEach(c => {
      for (let t = 0; t <= 1; t += 0.05) {
        const q = cubicPoint(p0, [c.x1, c.y1], [c.x2, c.y2], [c.x, c.y], t);
        assert.ok(Math.abs(Math.hypot(q[0] - 10, q[1]) - 10) < 3e-3);
      }
      p0 = [c.x, c.y];
    });
  });
  it('sweep flag picks the side, large-arc flag picks the length', () => {
    const upper = arcToCubics(0, 0, 10, 10, 0, 0, 0, 20, 0)[0];
    const lower = arcToCubics(0, 0, 10, 10, 0, 0, 1, 20, 0)[0];
    assert.ok(upper.y1 > 0 && lower.y1 < 0);
    const small = arcToCubics(0, 0, 10, 10, 0, 0, 1, 10, 10);
    const large = arcToCubics(0, 0, 10, 10, 0, 1, 1, 10, 10);
    assert.equal(small.length, 1);
    assert.equal(large.length, 3);
  });
  it('scales up too-small radii, degenerates to a line for zero radius, skips equal endpoints', () => {
    const s = arcToCubics(0, 0, 1, 1, 0, 0, 1, 20, 0);
    const mid = cubicPoint([0, 0], [s[0].x1, s[0].y1], [s[0].x2, s[0].y2], [s[0].x, s[0].y], 1);
    close(Math.hypot(mid[0] - 10, mid[1]), 10, 1e-6);
    assert.deepEqual(arcToCubics(0, 0, 0, 5, 0, 0, 1, 7, 7), [{ type: 'L', x: 7, y: 7 }]);
    assert.deepEqual(arcToCubics(3, 3, 5, 5, 0, 0, 1, 3, 3), []);
  });
  it('flattened rotated half ellipse stays on the analytic ellipse', () => {
    const phi = 30 * Math.PI / 180;
    const cx = 200, cy = 200, rx = 100, ry = 50;
    const ex = cx + rx * Math.cos(phi), ey = cy + rx * Math.sin(phi);
    const sx = cx - rx * Math.cos(phi), sy = cy - rx * Math.sin(phi);
    const r = flattenPath('M' + sx + ' ' + sy + ' A100 50 30 0 1 ' + ex + ' ' + ey, 0.05);
    assert.equal(r.error, null);
    r.subpaths[0].points.forEach(p => {
      const dx = p[0] - cx, dy = p[1] - cy;
      const u = dx * Math.cos(phi) + dy * Math.sin(phi);
      const v = -dx * Math.sin(phi) + dy * Math.cos(phi);
      close(Math.hypot(u / rx, v / ry), 1, 2e-3);
    });
    assert.ok(r.vertexCount > 8);
  });
});

const cubics = [
  [[0, 0], [30, 100], [70, -100], [100, 0]],
  [[0, 0], [100, 0], [100, 100], [0, 100]],
  [[0, 0], [200, 50], [-100, 50], [100, 0]],
  [[10, 10], [10, 10], [90, 10], [90, 10]],
  [[0, 0], [50, 50], [100, 100], [150, 150]],
  [[0, 0], [300, 0], [300, 1], [0, 1]]
];

describe('Adaptive flatness error bounds', () => {
  for (const tol of [5, 1, 0.25, 0.05, 0.01]) {
    it('cubic deviation <= tolerance ' + tol, () => {
      cubics.forEach(([a, b, c, d]) => {
        const pts = [a];
        flattenCubic(a, b, c, d, tol, pts);
        const dev = maxDeviation(t => cubicPoint(a, b, c, d, t), pts, 1500);
        assert.ok(dev <= tol + 1e-9, 'deviation ' + dev + ' > ' + tol);
        assert.deepEqual(pts[0], a);
        assert.deepEqual(pts[pts.length - 1], d);
      });
    });
    it('quadratic deviation <= tolerance ' + tol, () => {
      [[[0, 0], [50, 120], [100, 0]], [[0, 0], [200, 10], [10, 0]], [[0, 0], [5, 5], [10, 10]]].forEach(([a, b, c]) => {
        const pts = [a];
        flattenQuad(a, b, c, tol, pts);
        const dev = maxDeviation(t => quadPoint(a, b, c, t), pts, 1500);
        assert.ok(dev <= tol + 1e-9, 'deviation ' + dev + ' > ' + tol);
        assert.deepEqual(pts[pts.length - 1], c);
      });
    });
  }
  it('smaller tolerance never gives fewer vertices on a curve', () => {
    const [a, b, c, d] = cubics[0];
    let prev = 0;
    [10, 2, 0.5, 0.1, 0.02].forEach(tol => {
      const pts = [a];
      flattenCubic(a, b, c, d, tol, pts);
      assert.ok(pts.length >= prev);
      prev = pts.length;
    });
    assert.ok(prev > 20);
  });
  it('a straight cubic collapses to a single segment', () => {
    const pts = [[0, 0]];
    flattenCubic([0, 0], [50, 50], [100, 100], [150, 150], 0.01, pts);
    assert.equal(pts.length, 2);
  });
  it('terminates on a huge curve with a tiny tolerance (depth limit)', () => {
    const pts = [[0, 0]];
    flattenCubic([0, 0], [1e6, 0], [0, 1e6], [1e6, 1e6], 1e-12, pts);
    assert.ok(pts.length > 100 && pts.length <= (1 << 18) + 1);
  });
  it('rejects non-positive or non-finite tolerance', () => {
    assert.throws(() => flattenPath('M0 0 L1 1', 0), RangeError);
    assert.throws(() => flattenPath('M0 0 L1 1', -1), RangeError);
    assert.throws(() => flattenPath('M0 0 L1 1', NaN), RangeError);
    assert.throws(() => flattenPath('M0 0 L1 1', '1'), RangeError);
  });
  it('whole-path flatten of a mixed path stays within tolerance of each curve', () => {
    const tol = 0.2;
    const r = flattenPath('M0 0 C30 100 70 -100 100 0 Q150 80 200 0', tol);
    const pts = r.subpaths[0].points;
    const dev = Math.max(
      maxDeviation(t => cubicPoint([0, 0], [30, 100], [70, -100], [100, 0], t), pts, 1000),
      maxDeviation(t => quadPoint([100, 0], [150, 80], [200, 0], t), pts, 1000)
    );
    assert.ok(dev <= tol + 1e-9);
  });
});

describe('Endpoints and closed paths', () => {
  it('preserves every on-curve endpoint', () => {
    const r = flattenPath('M0 0 L10 0 C20 0 30 10 40 10 Q50 10 60 0', 0.3);
    const pts = r.subpaths[0].points;
    [[0, 0], [10, 0], [40, 10], [60, 0]].forEach(e => {
      assert.ok(pts.some(p => p[0] === e[0] && p[1] === e[1]), 'missing ' + e);
    });
  });
  it('Z marks the subpath closed and counts the closing segment', () => {
    const r = flattenPath('M0 0 L10 0 L10 10 Z', 1);
    assert.equal(r.subpaths.length, 1);
    assert.equal(r.subpaths[0].closed, true);
    assert.equal(r.vertexCount, 3);
    assert.equal(r.segmentCount, 3);
  });
  it('open path is not closed; multiple subpaths are separated', () => {
    const r = flattenPath('M0 0 L5 5 M10 10 L20 20 z', 1);
    assert.equal(r.subpaths.length, 2);
    assert.deepEqual(r.subpaths.map(s => s.closed), [false, true]);
  });
  it('drawing after Z starts a new subpath at the previous start point', () => {
    const r = flattenPath('M5 5 L10 5 L10 10 Z L20 20', 1);
    assert.equal(r.subpaths.length, 2);
    assert.deepEqual(r.subpaths[1].points[0], [5, 5]);
    assert.deepEqual(r.subpaths[1].points[1], [20, 20]);
  });
  it('flattening is deterministic', () => {
    const d = 'M0 0 C30 100 70 -100 100 0 S200 50 250 0 a30 20 10 1 0 40 10 z';
    assert.deepEqual(flattenPath(d, 0.3), flattenPath(d, 0.3));
  });
});

describe('Malformed input reporting', () => {
  const err = d => parsePathData(d).error;
  it('requires a leading moveto', () => {
    assert.equal(err('L10 10').position, 0);
    assert.match(err('L10 10').message, /start with M/);
    assert.equal(err('  L10 10').position, 2);
  });
  it('reports unknown commands with their position', () => {
    const e = err('M0 0 X5 5');
    assert.equal(e.position, 5);
    assert.match(e.message, /Unknown command "X"/);
  });
  it('reports missing arguments at the end of the data', () => {
    const e = err('M0 0 L10');
    assert.equal(e.position, 8);
    assert.match(e.message, /Unexpected end/);
  });
  it('reports a malformed number and exponent', () => {
    assert.equal(err('M0 0 L1 -').position, 8);
    const e = err('M0 0 L1e 2');
    assert.equal(e.position, 7);
    assert.match(e.message, /exponent/);
  });
  it('rejects numbers after Z, double commas and bad arc flags', () => {
    assert.match(err('M0 0 Z 5').message, /Unexpected number/);
    assert.ok(err('M0 0 L1,,2'));
    assert.ok(err('M0 0 L1 2,'));
    const e = err('M0 0 A5 5 0 2 1 10 10');
    assert.equal(e.position, 12);
    assert.match(e.message, /flag/);
  });
  it('keeps the valid prefix and still flattens it', () => {
    const r = flattenPath('M0 0 L10 0 L10 oops', 1);
    assert.ok(r.error);
    assert.equal(r.error.position, 15);
    assert.equal(r.vertexCount, 2);
  });
  it('never throws on arbitrary garbage', () => {
    const junk = ['M', 'M,', ',', '###', 'M0 0 C1 2 3', 'M1e999 0', 'M0 0 Q1', '\u0000', 'M0 0 ZZZ z z'];
    junk.forEach(j => assert.doesNotThrow(() => flattenPath(j, 1)));
  });
  it('distanceToPolyline handles single points and segments', () => {
    close(distanceToPolyline([3, 4], [[0, 0]]), 5);
    close(distanceToPolyline([5, 3], [[0, 0], [10, 0]]), 3);
    close(distanceToPolyline([13, 4], [[0, 0], [10, 0]]), 5);
  });
});
