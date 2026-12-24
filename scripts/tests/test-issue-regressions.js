/**
 * Unified Data-Driven Issue & CSS Regression Test Suite
 * Consolidates 219 standalone issue/CSS/HiDPI boilerplate test scripts into
 * a single deterministic runner backed by scripts/tests/issue-regressions.json.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const MANIFEST_PATH = path.join(__dirname, 'issue-regressions.json');
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const EXTERNAL_CDN_RE = /https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/i;

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function stripLineComments(src) {
  return src
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

function countBraces(src) {
  let open = 0;
  let close = 0;
  for (let i = 0; i < src.length; i += 1) {
    if (src[i] === '{') open += 1;
    else if (src[i] === '}') close += 1;
  }
  return { open, close, delta: open - close };
}

function hasUnresolvedConflict(text) {
  return /^<{7}\s|^>{7}\s|^={7}$/m.test(text);
}

function hasBalancedParens(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str[i] === '(') depth += 1;
    else if (str[i] === ')') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

describe('Consolidated Issue & Hygiene Regressions', () => {
  it('verifies issue-regressions.json manifest integrity and unique IDs', () => {
    assert.ok(Array.isArray(manifest.entries) && manifest.entries.length > 0);
    assert.equal(manifest.count, manifest.entries.length);
    assert.ok(fs.existsSync(path.join(REPO_ROOT, 'package.json')));
    const ids = new Set(manifest.entries.map((e) => e.id));
    assert.equal(ids.size, manifest.entries.length, 'Duplicate entry IDs in issue-regressions.json');
    assert.deepEqual(countBraces('.a { color: red; }'), { open: 1, close: 1, delta: 0 });
    assert.equal(hasBalancedParens('calc(100% - 1rem)'), true);
    assert.equal(hasBalancedParens('calc(100% - 1rem'), false);
  });

  for (const entry of manifest.entries) {
    it(`${entry.id} (Issue #${entry.issue}, ${entry.family})`, () => {
      assert.ok(Array.isArray(entry.targetFiles), `${entry.id}: invalid targetFiles`);
      if (entry.allowEmptyTargets && entry.targetFiles.length === 0) {
        const pkg = JSON.parse(readRepoFile('package.json'));
        assert.ok(pkg && typeof pkg.scripts === 'object');
        return;
      }

      assert.ok(entry.targetFiles.length >= 1, `${entry.id}: empty targetFiles`);
      assert.equal(new Set(entry.targetFiles).size, entry.targetFiles.length, `${entry.id}: duplicate targetFiles`);
      assert.ok(!entry.targetFiles.includes('assets/js/games-registry.js'), `${entry.id}: must not touch games-registry.js`);

      const contents = entry.targetFiles.map((relPath) => {
        const fullPath = path.join(REPO_ROOT, relPath);
        assert.ok(fs.existsSync(fullPath), `${entry.id}: missing target file ${relPath}`);
        assert.ok(fs.statSync(fullPath).size > 0, `${entry.id}: empty target file ${relPath}`);
        const text = readRepoFile(relPath);
        assert.ok(!text.includes('\u0000'), `${entry.id}: null byte in ${relPath}`);
        assert.ok(!hasUnresolvedConflict(text), `${entry.id}: git conflict marker in ${relPath}`);

        if (relPath.endsWith('.css')) {
          const stats = countBraces(stripCssComments(text));
          assert.equal(stats.delta, 0, `${entry.id}: unbalanced CSS braces in ${relPath}`);
        } else if (relPath.endsWith('.js') && entry.checkNoDebugger) {
          assert.ok(!/\bdebugger\b/.test(stripLineComments(text)), `${entry.id}: debugger found in ${relPath}`);
        }

        if (entry.checkNoCdn && !relPath.endsWith('.html')) {
          assert.ok(!EXTERNAL_CDN_RE.test(text), `${entry.id}: external CDN in ${relPath}`);
        }
        return text;
      });

      const combined = contents.join('\n');

      if (entry.family === 'hidpi') {
        const gameJs = contents[0];
        const gameDir = path.dirname(path.join(REPO_ROOT, entry.targetFiles[0]));
        assert.equal(fs.readdirSync(gameDir).length, 4, `${entry.id}: expected 4 files in game folder`);
        for (const token of ['devicePixelRatio', 'setTransform', `Issue #${entry.issue}`, 'AV_RESIZE', 'ARCADEVERSE_TEARDOWN', 'requestAnimationFrame', 'passive: true']) {
          assert.ok(gameJs.includes(token), `${entry.id}: missing HiDPI token ${token}`);
        }
        return;
      }

      if (entry.family === 'special') {
        for (const s of entry.mustInclude || []) {
          assert.ok(combined.includes(s), `${entry.id}: missing required string ${s}`);
        }
        for (const s of entry.mustNotInclude || []) {
          assert.ok(!combined.includes(s), `${entry.id}: forbidden string ${s} found`);
        }
        for (const text of contents) {
          for (const s of entry.perFileMustInclude || []) {
            assert.ok(text.includes(s), `${entry.id}: missing per-file string ${s}`);
          }
          for (const rx of entry.mustNotMatchRegex || []) {
            assert.ok(!new RegExp(rx, 'i').test(text), `${entry.id}: forbidden regex ${rx}`);
          }
        }
        if (entry.noDocumentWrite) {
          assert.ok(!/document\.write\s*\(/i.test(combined.replace(/\/\*[\s\S]*?\*\//g, '')));
        }
        if (entry.uniqueHeadStylesheets) {
          const head = combined.split('</head>')[0] || '';
          const hrefs = [...head.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/gi)].map((m) => m[1]);
          assert.equal(new Set(hrefs).size, hrefs.length, `${entry.id}: duplicate stylesheet links`);
        }
        for (const rc of entry.exactRegexCounts || []) {
          const matches = combined.match(new RegExp(rc.pattern, 'g')) || [];
          assert.equal(matches.length, rc.count, `${entry.id}: expected ${rc.count} matches for ${rc.pattern}`);
        }
        return;
      }

      if (entry.requireIssueMarker) {
        assert.ok(combined.includes(`Issue #${entry.issue}`), `${entry.id}: missing Issue #${entry.issue} marker`);
      }

      for (const snippet of entry.expectedSnippets || []) {
        assert.ok(!EXTERNAL_CDN_RE.test(snippet), `${entry.id}: CDN in snippet`);
        assert.ok(!EMOJI_RE.test(snippet), `${entry.id}: emoji in snippet`);
        assert.ok(combined.includes(snippet), `${entry.id}: expected snippet missing: ${snippet}`);
      }
    });
  }
});
