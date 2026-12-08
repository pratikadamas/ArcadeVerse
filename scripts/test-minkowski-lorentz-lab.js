const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  lorentzBoost,
  spacetimeInterval,
  computeTwinProperTime
} = require("../assets/js/minkowski-lorentz-lab.js");

test("spacetime interval c^2*dt^2 - dx^2 is Lorentz invariant", () => {
  const events = [
    { ct: 5.0, x: 2.0 },
    { ct: 3.0, x: -4.5 },
    { ct: 7.0, x: 7.0 } // lightlike
  ];
  const betas = [-0.85, -0.5, 0.0, 0.4, 0.85];

  for (const ev of events) {
    const s2Rest = spacetimeInterval(ev.ct, ev.x);
    for (const beta of betas) {
      const b = lorentzBoost(ev.ct, ev.x, beta);
      const s2Boosted = spacetimeInterval(b.ct, b.x);
      assert.ok(
        Math.abs(s2Rest - s2Boosted) < 1e-9,
        `Interval invariance violated for beta=${beta}: ${s2Rest} vs ${s2Boosted}`
      );
    }
  }
});

test("Twin Paradox: traveling twin ages less than stay-at-home twin", () => {
  const stayTau = computeTwinProperTime([{ dt: 10, dx: 0 }]);
  const travTau = computeTwinProperTime([
    { dt: 5, dx: 3 },
    { dt: 5, dx: -3 }
  ]);
  assert.equal(stayTau, 10);
  assert.equal(travTau, 8);
  assert.ok(travTau < stayTau);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/minkowski-lorentz-lab.js"),
    path.join(__dirname, "../assets/css/minkowski-lorentz-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
