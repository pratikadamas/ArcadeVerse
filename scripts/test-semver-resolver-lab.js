const test = require('node:test');
const assert = require('node:assert/strict');
const Semver = require('../assets/js/semver-resolver-lab.js');

test('SemVer 2.0.0 prerelease precedence and ^0.2.3 range bounds', () => {
  assert.ok(Semver.compareSemver('1.0.0-alpha', '1.0.0-beta') < 0);
  assert.ok(Semver.compareSemver('1.0.0-beta', '1.0.0') < 0);

  assert.equal(Semver.satisfiesRange('0.2.2', '^0.2.3'), false);
  assert.equal(Semver.satisfiesRange('0.2.3', '^0.2.3'), true);
  assert.equal(Semver.satisfiesRange('0.2.9', '^0.2.3'), true);
  assert.equal(Semver.satisfiesRange('0.3.0', '^0.2.3'), false);
});
