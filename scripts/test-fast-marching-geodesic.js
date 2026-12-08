const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  solveFastMarching,
  extractGeodesicPath
} = require("../assets/js/fast-marching-geodesic.js");

test("isotropic Euclidean distance accuracy on uniform unit speed field", () => {
  const w = 41;
  const h = 41;
  const speed = new Float32Array(w * h).fill(1.0);
  const res = solveFastMarching(w, h, speed, [{ x: 20, y: 20 }]);

  const targets = [
    { x: 30, y: 20, expected: 10 },
    { x: 20, y: 5, expected: 15 },
    { x: 30, y: 30, expected: Math.hypot(10, 10) }
  ];

  for (const t of targets) {
    const got = res.arrivalTime[t.y * w + t.x];
    assert.ok(
      Math.abs(got - t.expected) < 1.0,
      `At (${t.x},${t.y}) expected ~${t.expected.toFixed(2)}, got ${got.toFixed(2)}`
    );
  }
});

test("monotonic wavefront arrival order", () => {
  const w = 30;
  const h = 30;
  const speed = new Float32Array(w * h).fill(1.0);
  for (let y = 10; y < 20; y++) {
    for (let x = 10; x < 20; x++) {
      speed[y * w + x] = 0.25;
    }
  }
  const res = solveFastMarching(w, h, speed, [{ x: 5, y: 5 }]);
  assert.equal(res.order.length, w * h);
  for (let i = 1; i < res.order.length; i++) {
    const prevT = res.arrivalTime[res.order[i - 1]];
    const currT = res.arrivalTime[res.order[i]];
    assert.ok(
      currT >= prevT - 1e-6,
      `Non-monotonic arrival at step ${i}: ${prevT} -> ${currT}`
    );
  }
});

test("extractGeodesicPath reaches source", () => {
  const w = 32;
  const h = 32;
  const speed = new Float32Array(w * h).fill(1.0);
  const res = solveFastMarching(w, h, speed, [{ x: 4, y: 4 }]);
  const geo = extractGeodesicPath(res.arrivalTime, w, h, 4, 4, 28, 28, 0.75);
  const last = geo[geo.length - 1];
  const distToStart = Math.hypot(last.x - 4, last.y - 4);
  assert.ok(distToStart < 2.0, `Path did not reach source, dist=${distToStart}`);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/fast-marching-geodesic.js"),
    path.join(__dirname, "../assets/css/fast-marching-geodesic.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
