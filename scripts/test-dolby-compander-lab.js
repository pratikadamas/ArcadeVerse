const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  computeSlidingCornerHz,
  encodeDolbyBuffer,
  decodeDolbyBuffer
} = require("../assets/js/dolby-compander-lab.js");

test("monotonic sliding-corner bounds, encoder/decoder symmetry, and zero NaN samples", () => {
  let prevHz = 0;
  for (let db = -60; db <= 0; db += 10) {
    const hz = computeSlidingCornerHz(db, "B");
    assert.ok(hz > prevHz, `Non-monotonic corner frequency at ${db} dB`);
    prevHz = hz;
  }

  const sr = 48000;
  const input = new Float32Array(512);
  for (let i = 0; i < input.length; i++) {
    input[i] = 0.25 * Math.sin((2 * Math.PI * 1000 * i) / sr);
  }

  const encoded = encodeDolbyBuffer(input, sr, "B");
  const decoded = decodeDolbyBuffer(encoded, sr, "B", 0);

  for (let i = 0; i < input.length; i++) {
    assert.ok(Number.isFinite(encoded[i]) && Number.isFinite(decoded[i]));
    assert.ok(
      Math.abs(decoded[i] - input[i]) < 0.05,
      `Symmetry error at ${i}: ${input[i]} -> ${decoded[i]}`
    );
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/dolby-compander-lab.js"),
    path.join(__dirname, "../assets/css/dolby-compander-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
