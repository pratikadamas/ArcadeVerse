const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  ean13CheckDigit,
  encodeEAN13,
  decodeEAN13Scanline,
  encodeCode128,
  decodeCode128Scanline,
  renderBarcodeSvg
} = require("../assets/js/barcode-1d-studio.js");

test("EAN-13 mod-10 checksum, L/G/R parity, and round-trip scanline decode", () => {
  assert.equal(ean13CheckDigit("400638133393"), 1);
  const enc = encodeEAN13("400638133393");
  assert.equal(enc.digits, "4006381333931");
  assert.equal(enc.bits.length, 95);
  assert.equal(decodeEAN13Scanline(enc.bits), "4006381333931");
});

test("Code-128 mod-103 checksum, SVG export, and round-trip scanline decode", () => {
  const enc = encodeCode128("ARCADE-2618");
  assert.ok(enc.checksum >= 0 && enc.checksum < 103);
  assert.equal(decodeCode128Scanline(enc.bits), "ARCADE-2618");
  const svg = renderBarcodeSvg(enc.bits, 300, 100);
  assert.ok(svg.startsWith("<svg") && svg.includes("</svg>"));
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/barcode-1d-studio.js"),
    path.join(__dirname, "../assets/css/barcode-1d-studio.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
