const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  reedReflectionTable,
  renderClarinetNote,
  computeHarmonicMagnitudes
} = require("../assets/js/clarinet-waveguide-synth.js");

test("reedReflectionTable is strictly bounded within [-1, 1]", () => {
  const pressures = [-10, -2.5, -1, -0.5, 0, 0.5, 1, 2.5, 10];
  for (const dp of pressures) {
    const r = reedReflectionTable(dp, 0.7, 0.7);
    assert.ok(r >= -1.0 && r <= 1.0, `Out of bounds reflection ${r} for deltaP=${dp}`);
  }
  assert.equal(reedReflectionTable(-10, 0.7, 0.7), 1.0);
  assert.equal(reedReflectionTable(10, 0.7, 0.7), -1.0);
});

test("renderClarinetNote produces bounded audio and odd-harmonic dominance", () => {
  const sr = 44100;
  const f0 = 220;
  const buf = renderClarinetNote(f0, 0.5, sr, {
    breathPressure: 0.65,
    reedStiffness: 0.7,
    bellDamping: 0.35
  });

  assert.equal(buf.length, Math.floor(sr * 0.5));
  let maxAbs = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > maxAbs) maxAbs = a;
    assert.ok(a <= 1.0, `Sample ${i} exceeded [-1, 1]: ${buf[i]}`);
  }
  assert.ok(maxAbs > 0.01, `Expected audible oscillation, maxAbs=${maxAbs}`);

  const mags = computeHarmonicMagnitudes(buf, sr, f0, 6);
  const oddSum = mags[0] + mags[2] + mags[4];
  const evenSum = mags[1] + mags[3] + mags[5];
  assert.ok(
    oddSum > evenSum * 1.5,
    `Expected odd harmonics (${oddSum.toFixed(4)}) to dominate even harmonics (${evenSum.toFixed(4)})`
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/clarinet-waveguide-synth.js"),
    path.join(__dirname, "../assets/css/clarinet-waveguide-synth.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
