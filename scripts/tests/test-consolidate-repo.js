const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { NUMBERED_TEST_RE, parseIssueSpec, consolidate } = require('../consolidate-repo.js');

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

  it('simulates pr-structure-guard.yml rules cleanly across valid and spam PRs', async () => {
    const yml = fs.readFileSync(path.join(REPO_ROOT, '.github/workflows/pr-structure-guard.yml'), 'utf8');
    const match = yml.match(/script:\s*\|\r?\n([\s\S]+)$/);
    assert.ok(match);
    const lines = match[1].split(/\r?\n/);
    const indent = lines[0].match(/^(\s*)/)[1].length;
    const scriptBody = lines.map((l) => (l.length >= indent ? l.slice(indent) : l)).join('\n');
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const runGuard = new AsyncFunction('github', 'context', 'core', scriptBody);

    async function evalPr(files) {
      let failedMsg = null;
      let commentBody = null;
      const mockGithub = {
        paginate: async (fn) => (fn === mockGithub.rest.pulls.listFiles ? files : []),
        rest: {
          pulls: { listFiles: () => {} },
          issues: {
            listComments: () => {},
            createComment: async ({ body }) => { commentBody = body; },
            updateComment: async ({ body }) => { commentBody = body; },
          },
        },
      };
      await runGuard(
        mockGithub,
        { payload: { pull_request: { number: 9999 } }, repo: { owner: 'DebasmitaBose0', repo: 'ArcadeVerse' } },
        { setFailed: (msg) => { failedMsg = msg; } }
      );
      return { failedMsg, commentBody };
    }

    // Valid game PR (4 files inside games/)
    const gameOk = await evalPr([
      { filename: 'games/my-game_user/index.html', status: 'added' },
      { filename: 'games/my-game_user/style.css', status: 'added' },
      { filename: 'games/my-game_user/game.js', status: 'added' },
      { filename: 'games/my-game_user/game.json', status: 'added' },
    ]);
    assert.equal(gameOk.failedMsg, null);

    // Valid feature PR (inside features/)
    const featOk = await evalPr([
      { filename: 'features/my-feat_user/feature.json', status: 'added' },
      { filename: 'features/my-feat_user/feature.js', status: 'added' },
      { filename: 'features/my-feat_user/feature.css', status: 'added' },
      { filename: 'features/my-feat_user/test.js', status: 'added' },
    ]);
    assert.equal(featOk.failedMsg, null);

    // Spam boilerplate issue test + flat root test + standalone assets pair
    const spam = await evalPr([
      { filename: 'scripts/test-issue-9999.js', status: 'added' },
      { filename: 'assets/js/random-widget.js', status: 'added' },
      { filename: 'assets/css/random-widget.css', status: 'added' },
      { filename: 'assets/js/extra.js', status: 'added' },
    ]);
    assert.ok(spam.failedMsg && spam.failedMsg.includes('failed structure'));
    assert.ok(spam.commentBody.includes('issue-regressions.json'));
    assert.ok(spam.commentBody.includes('features/<feature-slug>_<github-username>/'));
  });
});
