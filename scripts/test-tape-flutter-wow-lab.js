const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  readFractionalDelay,
  createTapeTransport,
  processTapeBuffer
} = require("../assets/js/tape-flutter-wow-lab.js");

test("fractional delay bounds and zero NaN propagation", () => {
  const ring = new Float32Array([0.1, 0.2, 0.3, 0.4]);
  assert.ok(Number.isFinite(readFractionalDelay(ring, 2, -5)));
  assert.ok(Number.isFinite(readFractionalDelay(ring, 2, 100)));
  assert.ok(Number.isFinite(readFractionalDelay(ring, 2, NaN)));

  const transport = createTapeTransport({
    sampleRate: 48000,
    wowRateHz: 1.0,
    wowDepthSamples: 10,
    flutterRateHz: 12.0,
    flutterDepthSamples: 3,
    drive: 1.8
  });

  const input = new Float32Array(2048);
  for (let i = 0; i < input.length; i++) {
    input[i] = i === 50 ? NaN : Math.sin((2 * Math.PI * 440 * i) / 48000);
  }

  const res = processTapeBuffer(transport, input);
  assert.ok(res.minDelay >= 0 && res.maxDelay < transport.ring.length);
  for (let i = 0; i < res.output.length; i++) {
    assert.ok(Number.isFinite(res.output[i]), `NaN/Inf propagated at ${i}`);
    assert.ok(Math.abs(res.output[i]) <= 1.0001, `Saturation exceeded [-1, 1] at ${i}`);
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/tape-flutter-wow-lab.js"),
    path.join(__dirname, "../assets/css/tape-flutter-wow-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
