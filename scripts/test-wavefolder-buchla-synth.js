const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  multiStageWavefolder,
  renderWavefolderNote
} = require("../assets/js/wavefolder-buchla-synth.js");

test("wavefolder odd symmetry, zero DC offset, and [-1, 1] bounded amplitude", () => {
  assert.equal(multiStageWavefolder(0, 2.5, 3), 0);

  for (const x of [0.1, 0.35, 0.7, 1.0, 1.5]) {
    const pos = multiStageWavefolder(x, 2.5, 3);
    const neg = multiStageWavefolder(-x, 2.5, 3);
    assert.ok(Math.abs(pos + neg) < 1e-9, `Odd symmetry failed at x=${x}: ${pos} vs ${neg}`);
    assert.ok(Math.abs(pos) <= 1.0, `Amplitude exceeded 1 at x=${x}: ${pos}`);
  }

  const buf = renderWavefolderNote(110, 0.25, 44100, { drive: 3.0, stages: 4, decay: 0.2 });
  for (let i = 0; i < buf.length; i++) {
    assert.ok(Math.abs(buf[i]) <= 1.0, `Note sample ${i} out of bounds: ${buf[i]}`);
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/wavefolder-buchla-synth.js"),
    path.join(__dirname, "../assets/css/wavefolder-buchla-synth.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
