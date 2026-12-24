const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { NUMBERED_TEST_RE, parseIssueSpec, consolidate } = require('../consolidate-repo.js');

describe('Repository Structure Consolidator', () => {
  it('matches numbered/issue test filenames accurately without flagging behavioral tests', () => {
    assert.equal(NUMBERED_TEST_RE.test('test-issue-4335.js'), true);
    assert.equal(NUMBERED_TEST_RE.test('test-css-4303.js'), true);
    assert.equal(NUMBERED_TEST_RE.test('test-hidpi-4537.js'), true);
    assert.equal(NUMBERED_TEST_RE.test('test-backup-modal-a11y-4430.js'), true);
    assert.equal(NUMBERED_TEST_RE.test('test-issue-regressions.js'), false);
    assert.equal(NUMBERED_TEST_RE.test('test-playlist-codes.js'), false);
  });

  it('parses hidpi and standard TARGET_FILES issue specs accurately', () => {
    const hidpi = parseIssueSpec(
      'test-hidpi-4599.js',
      'const TARGET_FILE = "games/demo_user/game.js"; const ISSUE_NUMBER = 4599;'
    );
    assert.deepEqual(hidpi, {
      id: 'test-hidpi-4599.js',
      issue: 4599,
      family: 'hidpi',
      targetFiles: ['games/demo_user/game.js'],
    });

    const prNamed = parseIssueSpec(
      'test-demo-4510.js',
      'const TARGET_FILES = ["assets/css/style.css"]; const EXPECTED_SNIPPETS = [".foo"]; assert.ok(combined.includes("Issue #" + ISSUE_NUMBER));'
    );
    assert.equal(prNamed.issue, 4510);
    assert.equal(prNamed.family, 'pr_named');
    assert.equal(prNamed.requireIssueMarker, true);
    assert.deepEqual(prNamed.expectedSnippets, ['.foo']);
  });

  it('reports zero folded leftovers on already-consolidated repo in dry-run mode', () => {
    const res = consolidate(true);
    assert.equal(res.folded.length, 0);
    assert.ok(res.manifestCount >= 219);
    assert.ok(res.report.counts.scriptsRootFiles <= 15);
  });
});
