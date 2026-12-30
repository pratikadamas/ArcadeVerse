'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

test('build-registry.js --check emits zero [Category Warning] lines', () => {
  const out = execFileSync(process.execPath, [
    path.join(__dirname, '../build-registry.js'),
    '--check'
  ], { encoding: 'utf8' });

  assert.equal(out.includes('[Category Warning]'), false, `Unexpected category warning:\n${out}`);
  assert.ok(out.includes('[Check OK]'));
});
