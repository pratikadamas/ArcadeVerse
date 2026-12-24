'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  normalizePath,
  compileGitignore,
  evaluatePath,
  filterPaths
} = require('../assets/js/glob-gitignore-matcher.js');

test('Wildcards *, ?, [a-z], and ** globstar matching', () => {
  const rules = compileGitignore([
    '*.log',
    'temp-?.txt',
    'file-[0-9].dat',
    'src/**/test/*.js'
  ].join('\n'));

  assert.equal(evaluatePath(rules, 'error.log').ignored, true);
  assert.equal(evaluatePath(rules, 'logs/debug.log').ignored, true);
  assert.equal(evaluatePath(rules, 'temp-a.txt').ignored, true);
  assert.equal(evaluatePath(rules, 'temp-ab.txt').ignored, false);
  assert.equal(evaluatePath(rules, 'file-5.dat').ignored, true);
  assert.equal(evaluatePath(rules, 'file-x.dat').ignored, false);
  assert.equal(evaluatePath(rules, 'src/a/b/test/spec.js').ignored, true);
  assert.equal(evaluatePath(rules, 'src/test/spec.js').ignored, true);
});

test('Negation precedence, anchoring (/), and trailing directory (/) rules', () => {
  const rules = compileGitignore([
    '*.log',
    '!important.log',
    '/root.txt',
    'build/'
  ].join('\n'));

  assert.equal(evaluatePath(rules, 'app.log').ignored, true);
  assert.equal(evaluatePath(rules, 'important.log').ignored, false);
  assert.equal(evaluatePath(rules, 'root.txt').ignored, true);
  assert.equal(evaluatePath(rules, 'sub/root.txt').ignored, false);
  assert.equal(evaluatePath(rules, 'build', true).ignored, true);
  assert.equal(evaluatePath(rules, 'build', false).ignored, false);
  assert.equal(evaluatePath(rules, 'build/out.js', false).ignored, true);
});

test('Windows and POSIX path separator normalization', () => {
  assert.equal(normalizePath('src\\utils\\file.js'), 'src/utils/file.js');
  assert.equal(normalizePath('./a//b/c'), 'a/b/c');

  const rules = compileGitignore('dist/\n*.tmp');
  const kept = filterPaths(rules, [
    'src\\index.js',
    'dist\\bundle.js',
    'cache\\a.tmp'
  ]);
  assert.deepEqual(kept, ['src\\index.js']);
});

test('Linear matcher handles long adversarial wildcard patterns without backtracking', () => {
  const rules = compileGitignore('a*a*a*a*a*b');
  const longInput = 'a'.repeat(500) + 'c';
  const start = Date.now();
  const res = evaluatePath(rules, longInput);
  const elapsed = Date.now() - start;
  assert.equal(res.ignored, false);
  assert.ok(elapsed < 100, `Matcher took too long: ${elapsed}ms`);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => compileGitignore(123));
  assert.throws(() => normalizePath(null));
  assert.throws(() => filterPaths([], 'not-an-array'));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/glob-gitignore-matcher.js'),
    path.join(__dirname, '../assets/css/glob-gitignore-matcher.css'),
    path.join(__dirname, 'test-glob-gitignore-matcher.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
