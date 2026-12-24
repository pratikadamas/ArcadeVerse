const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { NUMBERED_TEST_RE, parseIssueSpec, consolidate } = require('../consolidate-repo.js');
const {
  evaluateStructureRules,
  buildStructureComment,
  computePrLabels,
} = require('../pr-guard-rules.js');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

describe('Repository Structure Consolidator & Guard', () => {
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

  it('evaluates structure rules cleanly across valid game, feature, and spam PRs', () => {
    const gameOk = evaluateStructureRules([
      { filename: 'games/my-game_user/index.html', status: 'added' },
      { filename: 'games/my-game_user/style.css', status: 'added' },
      { filename: 'games/my-game_user/game.js', status: 'added' },
      { filename: 'games/my-game_user/game.json', status: 'added' },
    ]);
    assert.equal(gameOk.violations.length, 0);

    const featOk = evaluateStructureRules([
      { filename: 'features/my-feat_user/feature.json', status: 'added' },
      { filename: 'features/my-feat_user/feature.js', status: 'added' },
      { filename: 'features/my-feat_user/feature.css', status: 'added' },
      { filename: 'features/my-feat_user/test.js', status: 'added' },
    ]);
    assert.equal(featOk.violations.length, 0);

    const testOk = evaluateStructureRules([
      { filename: 'assets/js/app.js', status: 'modified' },
      { filename: 'scripts/tests/test-new-behavior.js', status: 'added' },
    ]);
    assert.equal(testOk.violations.length, 0);

    const spam = evaluateStructureRules([
      { filename: 'scripts/test-issue-9999.js', status: 'added' },
      { filename: 'assets/js/random-widget.js', status: 'added' },
      { filename: 'assets/css/random-widget.css', status: 'added' },
      { filename: 'assets/js/extra.js', status: 'added' },
    ]);
    assert.ok(spam.violations.length >= 3);
    const comment = buildStructureComment(spam.violations);
    assert.ok(comment.includes('issue-regressions.json'));
    assert.ok(comment.includes('features/<feature-slug>_<github-username>/'));
  });

  it('computes level2/level3 labels accurately by line count and game creation', () => {
    const lt100 = computePrLabels(
      { additions: 60, deletions: 39, changed_files: 1, labels: [{ name: 'level3' }, { name: 'bug' }] },
      [{ filename: 'assets/css/style.css', status: 'modified', changes: 99 }]
    );
    assert.equal(lt100.targetLevel, 'level2');
    assert.deepEqual(lt100.desiredLabels, ['bug', 'nsoc26', 'level2']);

    const eq100 = computePrLabels(
      { additions: 80, deletions: 20, changed_files: 1, labels: [] },
      [{ filename: 'assets/js/app.js', status: 'modified', changes: 100 }]
    );
    assert.equal(eq100.targetLevel, 'level3');
    assert.deepEqual(eq100.desiredLabels, ['nsoc26', 'level3']);

    const smallGame = computePrLabels(
      { additions: 45, deletions: 0, changed_files: 2, labels: [] },
      [
        { filename: 'games/mini-cube_user/game.json', status: 'added', changes: 15 },
        { filename: 'games/mini-cube_user/index.html', status: 'added', changes: 30 },
      ]
    );
    assert.equal(smallGame.isGameCreation, true);
    assert.equal(smallGame.targetLevel, 'level3');
  });

  it('uses pull_request + workflow_run instead of pull_request_target in PR workflows', () => {
    const guardYml = fs.readFileSync(path.join(REPO_ROOT, '.github/workflows/pr-structure-guard.yml'), 'utf8');
    const labelYml = fs.readFileSync(path.join(REPO_ROOT, '.github/workflows/auto-label-pr.yml'), 'utf8');
    assert.equal(/pull_request_target/.test(guardYml), false);
    assert.equal(/pull_request_target/.test(labelYml), false);
    assert.ok(/\bpull_request:/.test(guardYml));
    assert.ok(/\bworkflow_run:/.test(labelYml));
    assert.ok(labelYml.includes('PR Structure & Anti-Bloat Guard'));
  });
});
