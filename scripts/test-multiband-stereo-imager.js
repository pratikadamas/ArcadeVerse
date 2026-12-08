const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  computePearsonCorrelation,
  applyMidSideWidth,
  createMultibandImager,
  processMultibandStereo,
  generateStereoTestSignal
} = require("../assets/js/multiband-stereo-imager.js");

test("computePearsonCorrelation returns +1.0 on mono (L === R)", () => {
  const N = 512;
  const L = new Float32Array(N);
  const R = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const v = Math.sin((2 * Math.PI * 440 * i) / 48000);
    L[i] = v;
    R[i] = v;
  }
  const corr = computePearsonCorrelation(L, R);
  assert.ok(Math.abs(corr - 1.0) < 1e-6, `Expected +1.0, got ${corr}`);
});

test("computePearsonCorrelation returns -1.0 on inverted stereo (L === -R)", () => {
  const N = 512;
  const L = new Float32Array(N);
  const R = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const v = Math.sin((2 * Math.PI * 440 * i) / 48000);
    L[i] = v;
    R[i] = -v;
  }
  const corr = computePearsonCorrelation(L, R);
  assert.ok(Math.abs(corr - (-1.0)) < 1e-6, `Expected -1.0, got ${corr}`);
});

test("applyMidSideWidth invariants: width=0 collapses to mono (+1.0), width=1 is unity", () => {
  const mono = applyMidSideWidth(0.8, -0.2, 0);
  assert.ok(Math.abs(mono.left - mono.right) < 1e-9);
  assert.ok(Math.abs(mono.left - 0.3) < 1e-9);

  const unity = applyMidSideWidth(0.8, -0.2, 1);
  assert.ok(Math.abs(unity.left - 0.8) < 1e-9);
  assert.ok(Math.abs(unity.right - (-0.2)) < 1e-9);
});

test("processMultibandStereo with all widths 0 collapses output to mono (+1.0 correlation)", () => {
  const { left, right } = generateStereoTestSignal(48000, 1024);
  const imager = createMultibandImager({
    lowFreq: 200,
    highFreq: 2500,
    lowWidth: 0,
    midWidth: 0,
    highWidth: 0
  });
  const out = processMultibandStereo(imager, left, right);
  const corr = computePearsonCorrelation(out.left, out.right);
  assert.ok(Math.abs(corr - 1.0) < 1e-5, `Expected +1.0 mono correlation, got ${corr}`);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/multiband-stereo-imager.js"),
    path.join(__dirname, "../assets/css/multiband-stereo-imager.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
