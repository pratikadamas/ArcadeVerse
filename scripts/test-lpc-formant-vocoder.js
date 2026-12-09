const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  autocorrelation,
  levinsonDurbin,
  synthesizeAllPole
} = require("../assets/js/lpc-formant-vocoder.js");

test("Levinson-Durbin reflection coefficients satisfy |k_i| < 1 and all-pole filter is stable", () => {
  const sr = 8000;
  const sig = new Float32Array(256);
  for (let n = 0; n < sig.length; n++) {
    const t = n / sr;
    sig[n] = 0.6 * Math.sin(2 * Math.PI * 730 * t) + 0.3 * Math.sin(2 * Math.PI * 1090 * t);
  }

  const r = autocorrelation(sig, 10);
  const lpc = levinsonDurbin(r, 10);

  assert.equal(lpc.a[0], 1.0);
  for (let i = 0; i < lpc.k.length; i++) {
    assert.ok(Math.abs(lpc.k[i]) < 1.0, `Unstable reflection coeff k[${i}] = ${lpc.k[i]}`);
  }

  const impulse = new Float32Array(256);
  impulse[0] = 1.0;
  const ir = synthesizeAllPole(impulse, lpc.a, 0.5);
  assert.ok(Math.abs(ir[0] - 0.5) < 1e-6);
  assert.ok(Math.abs(ir[255]) <= 1.0);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/lpc-formant-vocoder.js"),
    path.join(__dirname, "../assets/css/lpc-formant-vocoder.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
