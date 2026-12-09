const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  D65_WHITEPOINT,
  cie1931Fit,
  blackbodyXYZ,
  thinFilmXYZ
} = require("../assets/js/cie-spectral-dispersion.js");

test("D65 whitepoint constants and 6500K blackbody chromaticity", () => {
  assert.equal(D65_WHITEPOINT.x, 0.3127);
  assert.equal(D65_WHITEPOINT.y, 0.3290);

  const bb = blackbodyXYZ(6500);
  assert.ok(Math.abs(bb.x - D65_WHITEPOINT.x) < 0.015, `6500K x=${bb.x}`);
  assert.ok(Math.abs(bb.y - D65_WHITEPOINT.y) < 0.015, `6500K y=${bb.y}`);
});

test("nonnegative XYZ tristimulus across 380..780 nm and thin-film", () => {
  for (let nm = 380; nm <= 780; nm += 5) {
    const cmf = cie1931Fit(nm);
    assert.ok(cmf.x >= 0 && cmf.y >= 0 && cmf.z >= 0, `Negative CMF at ${nm}nm`);
  }
  const tf = thinFilmXYZ(340, 1.33, 1.0);
  assert.ok(tf.X >= 0 && tf.Y >= 0 && tf.Z >= 0, "Negative thin-film XYZ");
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/cie-spectral-dispersion.js"),
    path.join(__dirname, "../assets/css/cie-spectral-dispersion.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
