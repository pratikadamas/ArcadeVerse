"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { compress, decompress } = require("../assets/js/huffman-entropy-lab.js");

for (const text of [
  "",
  "aaaaaaa",
  "ABCD DCBA",
  "ABRACADABRA",
  "A".repeat(1000) + "BCDEF",
  "Café — सुलभ \u{1F600} café",
]) {
  test(`prefix-free, lossless encoding for ${JSON.stringify(text.slice(0, 30))}`, () => {
    const { bitstream, tree, codes, steps, entropy, symbolCount } = compress(text);
    assert.equal(decompress(bitstream, tree), text);
    assert.equal(bitstream.bytes.length, Math.ceil(bitstream.bitLength / 8));
    const bitCodes = Array.from(codes.values());
    for (const a of bitCodes) {
      for (const b of bitCodes) {
        if (a !== b) assert.ok(!b.startsWith(a));
      }
    }
    assert.equal(new Set(bitCodes).size, bitCodes.length);
    assert.ok(bitCodes.reduce((sum, value) => sum + 2 ** -value.length, 0) <= 1 + 1e-12);
    assert.equal(steps.length, Math.max(0, codes.size - 1));
    if (symbolCount > 0) assert.ok(bitstream.bitLength / symbolCount >= entropy - 1e-12);
  });
}

test("canonical codes break equal-frequency ties by code point", () => {
  const { codes, steps } = compress("DCBA");
  assert.deepEqual(Array.from(codes), [["A", "00"], ["B", "01"], ["C", "10"], ["D", "11"]]);
  assert.deepEqual(steps[0], { before: [1, 1, 1, 1], left: 1, right: 1, combined: 2, after: [1, 1, 2] });
});

test("one symbol uses one bit each and ignores byte padding", () => {
  const { bitstream, codes, tree } = compress("xxxxxxx");
  assert.equal(codes.get("x"), "0");
  assert.equal(bitstream.bitLength, 7);
  assert.deepEqual(bitstream.bytes, Uint8Array.of(0));
  assert.equal(decompress(bitstream, tree), "xxxxxxx");
});
