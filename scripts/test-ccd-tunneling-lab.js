const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  stepDiscrete,
  stepCCD
} = require("../assets/js/ccd-tunneling-lab.js");

test("zero tunneling at 10,000 px/s velocity against 2px wall with CCD", () => {
  const dt = 1 / 60;
  const wall = { x: 100, y: 0, halfW: 1, halfH: 50, angle: 0 };

  const discreteBody = { x: 50, y: 0, vx: 10000, vy: 0, radius: 5 };
  stepDiscrete(discreteBody, wall, dt, 0.85);
  assert.ok(discreteBody.x > wall.x + wall.halfW, "Discrete step should tunnel past 2px wall");

  const ccdBody = { x: 50, y: 0, vx: 10000, vy: 0, radius: 5 };
  const res = stepCCD(ccdBody, wall, dt, 0.85);
  assert.equal(res.collided, true, "CCD should detect collision");
  assert.ok(ccdBody.x < wall.x, `CCD projectile tunneled! x=${ccdBody.x}`);
  assert.ok(ccdBody.vx < 0, `CCD projectile did not bounce! vx=${ccdBody.vx}`);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/ccd-tunneling-lab.js"),
    path.join(__dirname, "../assets/css/ccd-tunneling-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
