const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  BASEPOINT,
  hexToBytes,
  bytesToHex,
  x25519
} = require("../assets/js/x25519-curve-lab.js");

test("RFC 7748 Section 6.1 test vector and Alice/Bob commutativity", () => {
  const alicePriv = hexToBytes("77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a");
  const expectedAlicePub = "8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a";

  const bobPriv = hexToBytes("5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb");
  const expectedBobPub = "de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f";

  const expectedShared = "4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742";

  const alicePub = x25519(alicePriv, BASEPOINT);
  const bobPub = x25519(bobPriv, BASEPOINT);
  assert.equal(bytesToHex(alicePub), expectedAlicePub);
  assert.equal(bytesToHex(bobPub), expectedBobPub);

  const sharedA = bytesToHex(x25519(alicePriv, bobPub));
  const sharedB = bytesToHex(x25519(bobPriv, alicePub));
  assert.equal(sharedA, expectedShared);
  assert.equal(sharedB, expectedShared);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/x25519-curve-lab.js"),
    path.join(__dirname, "../assets/css/x25519-curve-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
