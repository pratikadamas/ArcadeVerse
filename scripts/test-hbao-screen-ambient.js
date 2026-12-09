const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { computeHBAO } = require("../assets/js/hbao-screen-ambient.js");

test("flat plane yields zero occlusion (AO = 1.0)", () => {
  const w = 24;
  const h = 24;
  const flat = new Float32Array(w * h).fill(5.0);
  const ao = computeHBAO(flat, w, h, { radius: 8, bias: 0.05, intensity: 1.0 });
  for (let i = 0; i < ao.length; i++) {
    assert.equal(ao[i], 1.0, `Expected AO=1.0 on flat plane at ${i}, got ${ao[i]}`);
  }
});

test("deep concavities monotonically decrease AO visibility", () => {
  const w = 25;
  const h = 25;
  const centerIdx = 12 * w + 12;
  const depths = [2.0, 6.0, 15.0];
  let prevAo = 1.0;

  for (const depth of depths) {
    const hf = new Float32Array(w * h).fill(0);
    hf[centerIdx] = -depth;
    const ao = computeHBAO(hf, w, h, { radius: 8, bias: 0.05, intensity: 1.0 });
    assert.ok(
      ao[centerIdx] < prevAo,
      `Expected AO to decrease with depth ${depth}: ${prevAo} -> ${ao[centerIdx]}`
    );
    prevAo = ao[centerIdx];
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/hbao-screen-ambient.js"),
    path.join(__dirname, "../assets/css/hbao-screen-ambient.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
