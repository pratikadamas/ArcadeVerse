const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  fresnelDielectric,
  airyThinFilmReflectance
} = require("../assets/js/pbr-iridescence-thinfilm.js");

test("zero-thickness limit reduces to bulk Fresnel reflectance and stays in [0, 1]", () => {
  const n1 = 1.0;
  const nFilm = 1.38;
  const n2 = 1.5;

  for (const cosTheta of [1.0, 0.8, 0.5, 0.2]) {
    const bulk = fresnelDielectric(cosTheta, n1, n2);
    const zeroFilm = airyThinFilmReflectance(550, 0, cosTheta, n1, nFilm, n2);
    assert.ok(
      Math.abs(zeroFilm - bulk) < 1e-6,
      `Zero-thickness limit mismatch at cos=${cosTheta}: ${zeroFilm} vs ${bulk}`
    );
  }

  for (let nm = 380; nm <= 780; nm += 20) {
    for (let d = 0; d <= 1200; d += 150) {
      const r = airyThinFilmReflectance(nm, d, 0.7, n1, nFilm, n2);
      assert.ok(r >= 0 && r <= 1, `Energy conservation violated: R=${r}`);
    }
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/pbr-iridescence-thinfilm.js"),
    path.join(__dirname, "../assets/css/pbr-iridescence-thinfilm.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
