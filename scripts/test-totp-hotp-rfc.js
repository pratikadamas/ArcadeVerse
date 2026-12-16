const test = require('node:test');
const assert = require('node:assert/strict');
const { hotp, totp, verifyTotpWindow } = require('../assets/js/totp-hotp-rfc.js');

test('HOTP & TOTP match official RFC 4226 Appendix D & RFC 6238 test vectors', () => {
  const secret = new TextEncoder().encode('12345678901234567890');
  // RFC 4226 Appendix D: counter 0 -> 755224, counter 1 -> 287082, counter 2 -> 359152
  assert.equal(hotp(secret, 0, 6), '755224');
  assert.equal(hotp(secret, 1, 6), '287082');
  assert.equal(hotp(secret, 2, 6), '359152');

  // RFC 6238: time=59s -> 94287082 (8 digits)
  assert.equal(totp(secret, 59, 30, 8), '94287082');

  const win = verifyTotpWindow(secret, '94287082', 89, 1, 30, 8);
  assert.equal(win.valid, true);
  assert.equal(win.driftSteps, -1);
});
