const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  SQLITE_MAGIC,
  readVarint,
  encodeVarint,
  serialTypeSize,
  parseDbHeader,
  parseBTreePage,
  buildSampleDbBuffer
} = require("../assets/js/sqlite-page-inspector.js");

test("SQLite magic string, 100-byte header, and B-tree leaf cells", () => {
  const buf = buildSampleDbBuffer();
  const hdr = parseDbHeader(buf);
  assert.equal(hdr.magic, SQLITE_MAGIC);
  assert.equal(hdr.validMagic, true);
  assert.equal(hdr.pageSize, 512);

  const page = parseBTreePage(buf, 0, true);
  assert.equal(page.pageType, 0x0d);
  assert.equal(page.cellCount, 2);
  assert.equal(page.cells[0].rowid, 1);
  assert.equal(page.cells[1].rowid, 2);
});

test("varint encoding/decoding round-trip and serial-type payload sizes", () => {
  for (const v of [0, 1, 127, 128, 16383, 16384, 1000000]) {
    const enc = encodeVarint(v);
    const dec = readVarint(enc, 0);
    assert.equal(dec.value, v);
    assert.equal(dec.length, enc.length);
  }

  assert.equal(serialTypeSize(0), 0);
  assert.equal(serialTypeSize(1), 1);
  assert.equal(serialTypeSize(6), 8);
  assert.equal(serialTypeSize(12), 0);
  assert.equal(serialTypeSize(17), 2);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/sqlite-page-inspector.js"),
    path.join(__dirname, "../assets/css/sqlite-page-inspector.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
