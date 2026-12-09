const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  dbToLinear,
  createNoiseGate,
  processGateBuffer
} = require("../assets/js/dyn-range-expander-gate.js");

test("dual-threshold Schmitt hysteresis prevents chatter", () => {
  const gate = createNoiseGate({
    openThreshDb: -20,
    closeThreshDb: -32,
    holdSamples: 0,
    lookaheadSamples: 0
  });

  // Signal starts loud (-10 dB -> opens), then oscillates around -26 dB (inside hysteresis band)
  const buf = new Float32Array(20);
  for (let i = 0; i < 5; i++) buf[i] = dbToLinear(-10);
  for (let i = 5; i < 15; i++) buf[i] = i % 2 === 0 ? dbToLinear(-24) : dbToLinear(-28);
  for (let i = 15; i < 20; i++) buf[i] = dbToLinear(-50);

  const res = processGateBuffer(gate, buf);
  // Must stay open throughout the hysteresis band [5..14] without chattering
  for (let i = 5; i < 15; i++) {
    assert.equal(res.openStates[i], 1, `Chatter detected at sample ${i}`);
  }
  assert.equal(res.openStates[19], 0, "Gate should close below closeThreshDb");
});

test("lookahead opens gate before transient exits ring buffer", () => {
  const lookahead = 16;
  const gate = createNoiseGate({
    openThreshDb: -20,
    closeThreshDb: -30,
    holdSamples: 64,
    lookaheadSamples: lookahead
  });

  const buf = new Float32Array(40);
  buf[10] = 0.8; // Transient attack at index 10 -> exits ring buffer at index 10 + 16 = 26

  const res = processGateBuffer(gate, buf);
  // At index 10, gate detects transient and opens; by index 26, gain is already near 1.0
  assert.ok(res.gains[10] < res.gains[26], "Gain should ramp up during lookahead window");
  assert.ok(res.output[26] > 0.7, `Transient was clipped by gate: ${res.output[26]}`);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/dyn-range-expander-gate.js"),
    path.join(__dirname, "../assets/css/dyn-range-expander-gate.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
