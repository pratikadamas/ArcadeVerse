const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  reedApertureNonlinear,
  renderReedClarinet,
  computeHarmonicProfile
} = require("../assets/js/physical-reed-clarinet.js");

test("odd-harmonic dominance and bounded mouth-pressure oscillation stability", () => {
  for (const dp of [-5, -1, 0, 1, 5]) {
    const r = reedApertureNonlinear(dp, 0.72, 0.68);
    assert.ok(r >= -1.0 && r <= 1.0, `Reed nonlinearity out of bounds: ${r}`);
  }

  const sr = 44100;
  const f0 = 220;
  const buf = renderReedClarinet(f0, 0.5, sr, {
    mouthPressure: 0.65,
    reedStiffness: 0.72
  });

  let maxAbs = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > maxAbs) maxAbs = a;
    assert.ok(a <= 1.0 && Number.isFinite(buf[i]), `Unstable sample at ${i}: ${buf[i]}`);
  }
  assert.ok(maxAbs > 0.01, "Expected audible oscillation");

  const mags = computeHarmonicProfile(buf, sr, f0, 6);
  const oddSum = mags[0] + mags[2] + mags[4];
  const evenSum = mags[1] + mags[3] + mags[5];
  assert.ok(
    oddSum > evenSum * 1.3,
    `Expected odd harmonics (${oddSum.toFixed(4)}) to dominate even (${evenSum.toFixed(4)})`
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/physical-reed-clarinet.js"),
    path.join(__dirname, "../assets/css/physical-reed-clarinet.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
