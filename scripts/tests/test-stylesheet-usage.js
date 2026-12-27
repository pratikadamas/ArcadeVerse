/**
 * Issue #5587: stylesheets in assets/css must be loaded by something.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  findStylesheetReferences,
  auditStylesheets,
  NOT_WIRED_YET
} = require('../audit-stylesheets.js');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

function makeRepo(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'stylesheet-audit-'));
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return root;
}

function auditFixture(files, notWired) {
  const root = makeRepo(files);
  try {
    return auditStylesheets(root, notWired);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe('findStylesheetReferences', () => {
  it('reads link tags, imports and script strings', () => {
    const source = [
      '<link rel="stylesheet" href="assets/css/a.css">',
      "@import url('b.css');",
      '@import "c.css";',
      "const SHELL = ['./assets/css/d.css'];",
      'load(`/assets/css/e.css?v=2`);',
      '<link href=assets/css/f.css rel=stylesheet>',
      '.x { background: none; } @import url(g.css);'
    ].join('\n');

    assert.deepEqual(findStylesheetReferences(source).sort(), [
      './assets/css/d.css',
      '/assets/css/e.css',
      'assets/css/a.css',
      'assets/css/f.css',
      'b.css',
      'c.css',
      'g.css'
    ]);
  });

  it('ignores comments and names that are only mentioned in prose', () => {
    const source = [
      '<!-- <link rel="stylesheet" href="assets/css/html-comment.css"> -->',
      '/* @import "block-comment.css"; */',
      "// const old = 'assets/css/line-comment.css';",
      'Edit assets/css/prose.css to change colours.'
    ].join('\n');

    assert.deepEqual(findStylesheetReferences(source), []);
  });

  it('keeps the rest of a line that holds a URL', () => {
    const source = "const a = 'https://example.com'; const b = 'assets/css/kept.css';";
    assert.deepEqual(findStylesheetReferences(source), ['assets/css/kept.css']);
  });
});

describe('auditStylesheets', () => {
  it('reports a stylesheet that nothing loads', () => {
    const report = auditFixture({
      'index.html': '<link rel="stylesheet" href="assets/css/used.css">',
      'assets/css/used.css': '',
      'assets/css/orphan.css': ''
    });
    assert.deepEqual(report.orphaned, ['assets/css/orphan.css']);
    assert.deepEqual(report.missing, []);
  });

  it('follows paths relative to the file that names them', () => {
    const report = auditFixture({
      'games/pong/index.html': '<link rel="stylesheet" href="../../assets/css/shared.css">',
      'assets/css/shared.css': '@import "nested.css";',
      'assets/css/nested.css': ''
    });
    assert.deepEqual(report.orphaned, []);
  });

  it('does not count a stylesheet that only imports itself or is only named by a test', () => {
    const report = auditFixture({
      'assets/css/self.css': '@import "self.css";',
      'assets/css/tested.css': '',
      'scripts/tests/test-x.js': "read('assets/css/tested.css');"
    });
    assert.deepEqual(report.orphaned, ['assets/css/self.css', 'assets/css/tested.css']);
  });

  it('does not count two dead stylesheets that only import each other', () => {
    const report = auditFixture({
      'assets/css/one.css': '@import "two.css";',
      'assets/css/two.css': '@import "one.css";'
    });
    assert.deepEqual(report.orphaned, ['assets/css/one.css', 'assets/css/two.css']);
  });

  it('reports a page or service worker entry that points at a missing file', () => {
    const report = auditFixture({
      'index.html': '<link rel="stylesheet" href="assets/css/gone.css">',
      'sw.js': "const SHELL_ASSETS = ['./assets/css/also-gone.css'];",
      'assets/css/placeholder.txt': ''
    });
    assert.deepEqual(report.missing, [
      { from: 'index.html', file: 'assets/css/gone.css' },
      { from: 'sw.js', file: 'assets/css/also-gone.css' }
    ]);
  });

  it('tolerates a listed stylesheet that is still unused', () => {
    const report = auditFixture({ 'assets/css/waiting.css': '' }, ['assets/css/waiting.css']);
    assert.deepEqual(report.orphaned, []);
    assert.deepEqual(report.stale, []);
  });

  it('flags a list entry once the file is loaded or gone', () => {
    const report = auditFixture(
      {
        'index.html': '<link rel="stylesheet" href="assets/css/wired.css">',
        'assets/css/wired.css': ''
      },
      ['assets/css/wired.css', 'assets/css/deleted.css']
    );
    assert.deepEqual(report.stale, ['assets/css/wired.css', 'assets/css/deleted.css']);
  });

  it('ignores stylesheets hosted elsewhere', () => {
    const report = auditFixture({
      'index.html': '<link rel="stylesheet" href="https://example.com/remote.css">'
    });
    assert.deepEqual(report.missing, []);
  });
});

describe('this repository', () => {
  const report = auditStylesheets(REPO_ROOT, NOT_WIRED_YET);

  it('lists only stylesheets that are still waiting for their script', () => {
    assert.deepEqual(report.stale, []);
    for (const file of NOT_WIRED_YET) {
      const script = `assets/js/${path.basename(file, '.css')}.js`;
      assert.ok(fs.existsSync(path.join(REPO_ROOT, script)), `${file} has no ${script}`);
    }
  });

  it('has no unused stylesheet in assets/css', () => {
    assert.deepEqual(report.orphaned, []);
  });

  it('has no page or service worker entry pointing at a missing stylesheet', () => {
    assert.deepEqual(report.missing, []);
  });
});
