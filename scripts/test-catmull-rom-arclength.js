const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  evalCatmullRomSegment,
  buildArcLengthTable,
  sampleConstantSpeed
} = require("../assets/js/catmull-rom-arclength.js");

test("exact control-point interpolation at segment boundaries and < 1% arc-length spacing error", () => {
  const pts = [
    { x: 0, y: 0 },
    { x: 50, y: 100 },
    { x: 150, y: 120 },
    { x: 250, y: 20 },
    { x: 350, y: 80 }
  ];

  for (const alpha of [0, 0.5, 1.0]) {
    const startPt = evalCatmullRomSegment(pts[0], pts[1], pts[2], pts[3], 0, alpha);
    const endPt = evalCatmullRomSegment(pts[0], pts[1], pts[2], pts[3], 1, alpha);
    assert.equal(startPt.x, pts[1].x);
    assert.equal(startPt.y, pts[1].y);
    assert.equal(endPt.x, pts[2].x);
    assert.equal(endPt.y, pts[2].y);
  }

  const tbl = buildArcLengthTable(pts, 0.5, 200);
  const ticks = sampleConstantSpeed(tbl, 20);
  const expectedStep = tbl.totalLength / 19;

  for (let i = 1; i < ticks.length; i++) {
    const segDist = Math.hypot(ticks[i].x - ticks[i - 1].x, ticks[i].y - ticks[i - 1].y);
    const relErr = Math.abs(segDist - expectedStep) / expectedStep;
    assert.ok(relErr < 0.01, `Arc-length spacing error ${(relErr * 100).toFixed(3)}% >= 1% at tick ${i}`);
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/catmull-rom-arclength.js"),
    path.join(__dirname, "../assets/css/catmull-rom-arclength.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
