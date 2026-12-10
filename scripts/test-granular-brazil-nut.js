const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createGranularBed,
  stepGranularBed,
  getIntruderHeight
} = require("../assets/js/granular-brazil-nut.js");

test("intruder center-of-mass rises under resonant shaking with finite coordinates", () => {
  const bed = createGranularBed({ width: 240, height: 280, shakeAmp: 16, shakeFreq: 26 });
  const initial = getIntruderHeight(bed).intruderHeight;

  for (let i = 0; i < 400; i++) {
    stepGranularBed(bed, 0.004);
  }

  const after = getIntruderHeight(bed);
  assert.ok(Number.isFinite(after.intruderHeight));
  assert.ok(
    after.intruderHeight > initial,
    `Expected intruder to rise: ${initial} -> ${after.intruderHeight}`
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/granular-brazil-nut.js"),
    path.join(__dirname, "../assets/css/granular-brazil-nut.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
