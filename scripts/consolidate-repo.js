#!/usr/bin/env node
/**
 * ArcadeVerse Repository Structure Consolidator
 * - Automatically folds any stray per-issue / numbered boilerplate test scripts
 *   into scripts/tests/issue-regressions.json and removes the redundant JS file.
 * - Generates a compact deterministic inventory at scripts/tests/structure-report.json.
 * Pure Node built-ins (zero external dependencies).
 */
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPTS_DIR = path.join(REPO_ROOT, 'scripts');
const TESTS_DIR = path.join(SCRIPTS_DIR, 'tests');
const MANIFEST_PATH = path.join(TESTS_DIR, 'issue-regressions.json');
const REPORT_PATH = path.join(TESTS_DIR, 'structure-report.json');

const NUMBERED_TEST_RE = /^(?:test-issue-\d+|test-css-\d+|test-hidpi-\d+|test-[a-z0-9-]+-\d+)\.(?:js|mjs)$/;

function countFiles(dirPath, filterFn) {
  if (!fs.existsSync(dirPath)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      count += countFiles(full, filterFn);
    } else if (!filterFn || filterFn(full)) {
      count += 1;
    }
  }
  return count;
}

function parseIssueSpec(fileName, source) {
  const numMatch = source.match(/(?:ISSUE_NUMBER\s*=\s*|Issue\s+#)(\d+)/) || fileName.match(/(\d+)/);
  if (!numMatch) return null;
  const issueNum = Number.parseInt(numMatch[1], 10);

  if (fileName.startsWith('test-hidpi-')) {
    const tf = source.match(/TARGET_FILE\s*=\s*["']([^"']+)["']/);
    if (!tf) return null;
    return { id: fileName, issue: issueNum, family: 'hidpi', targetFiles: [tf[1]] };
  }

  const tfArr = source.match(/(?:TARGET_)?FILES\s*=\s*\[([\s\S]*?)\]/);
  const pathJoinTargets = [
    ...source.matchAll(/path\.join\(\s*(?:REPO_ROOT|ROOT)\s*,\s*["']([^"']+)["']\s*\)/g),
  ].map((m) => m[1].replace(/\\+/g, '/'));
  if (!tfArr && pathJoinTargets.length === 0) return null;
  const targetFiles = tfArr
    ? [...tfArr[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1].replace(/\\+/g, '/'))
    : pathJoinTargets;
  const typeMatch = source.match(/ISSUE_TYPE\s*=\s*["']([^"']+)["']/);
  const requireIssueMarker =
    /assert\.ok\([^;]*includes\(\s*["']Issue #["']\s*\+\s*ISSUE_NUMBER\s*\)/.test(source) ||
    /combined\.includes\(\s*["']Issue #["']\s*\+\s*ISSUE_NUMBER\s*\)/.test(source) ||
    /includes\(\s*["']Issue #\d+["']\s*\)/.test(source);

  let expectedSnippets;
  const snipMatch = source.match(/EXPECTED_SNIPPETS\s*=\s*(\[[\s\S]*?\]);/);
  if (snipMatch) {
    try {
      expectedSnippets = JSON.parse(snipMatch[1]);
    } catch (_) {
      expectedSnippets = undefined;
    }
  }

  const family = fileName.startsWith('test-css-')
    ? 'css'
    : fileName.startsWith('test-issue-')
      ? 'issue'
      : 'pr_named';

  const entry = {
    id: fileName,
    issue: issueNum,
    family,
    targetFiles,
    requireIssueMarker,
    checkNoCdn: /EXTERNAL_CDN_RE/.test(source) && /assert\.ok\(!EXTERNAL_CDN_RE\.test\(read/.test(source),
    checkNoDebugger: family === 'pr_named' && /\\bdebugger\\b/.test(source),
  };
  if (targetFiles.length === 0) entry.allowEmptyTargets = true;
  if (typeMatch) entry.issueType = typeMatch[1];
  if (expectedSnippets !== undefined) entry.expectedSnippets = expectedSnippets;
  return entry;
}

function consolidate(dryRun = false) {
  fs.mkdirSync(TESTS_DIR, { recursive: true });
  const manifest = fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : { version: 1, count: 0, entries: [] };

  const byId = new Map(manifest.entries.map((e) => [e.id, e]));
  const folded = [];

  for (const dir of [SCRIPTS_DIR, TESTS_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !NUMBERED_TEST_RE.test(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      const src = fs.readFileSync(fullPath, 'utf8');
      const spec = parseIssueSpec(entry.name, src);
      if (spec) {
        byId.set(spec.id, spec);
        folded.push(path.relative(REPO_ROOT, fullPath).replace(/\\/g, '/'));
        if (!dryRun) fs.unlinkSync(fullPath);
      }
    }
  }

  const nextEntries = Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
  const nextManifest = { version: 1, count: nextEntries.length, entries: nextEntries };
  const manifestSerialized = JSON.stringify(nextManifest, null, 2);

  if (!dryRun && (!fs.existsSync(MANIFEST_PATH) || fs.readFileSync(MANIFEST_PATH, 'utf8') !== manifestSerialized)) {
    fs.writeFileSync(MANIFEST_PATH, manifestSerialized, 'utf8');
  }

  const featureFolders = fs.existsSync(path.join(REPO_ROOT, 'features'))
    ? fs.readdirSync(path.join(REPO_ROOT, 'features'), { withFileTypes: true }).filter((d) => d.isDirectory()).length
    : 0;
  const gameFolders = fs.existsSync(path.join(REPO_ROOT, 'games'))
    ? fs.readdirSync(path.join(REPO_ROOT, 'games'), { withFileTypes: true }).filter((d) => d.isDirectory()).length
    : 0;

  const report = {
    schemaVersion: 1,
    counts: {
      games: gameFolders,
      features: featureFolders,
      scriptsRootFiles: fs.readdirSync(SCRIPTS_DIR, { withFileTypes: true }).filter((e) => e.isFile()).length,
      scriptsTestFiles: fs.readdirSync(TESTS_DIR, { withFileTypes: true }).filter((e) => e.isFile() && e.name.startsWith('test-')).length,
      consolidatedIssueChecks: nextEntries.length,
      assetsActiveJs: countFiles(path.join(REPO_ROOT, 'assets/js')),
      assetsActiveCss: countFiles(path.join(REPO_ROOT, 'assets/css')),
      assetsStandaloneJs: countFiles(path.join(REPO_ROOT, 'assets/standalone/js')),
      assetsStandaloneCss: countFiles(path.join(REPO_ROOT, 'assets/standalone/css')),
    },
  };
  const reportSerialized = JSON.stringify(report, null, 2);
  if (!dryRun && (!fs.existsSync(REPORT_PATH) || fs.readFileSync(REPORT_PATH, 'utf8') !== reportSerialized)) {
    fs.writeFileSync(REPORT_PATH, reportSerialized, 'utf8');
  }

  return { folded, manifestCount: nextEntries.length, report };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { NUMBERED_TEST_RE, parseIssueSpec, consolidate };
}

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run');
  const res = consolidate(dryRun);
  console.log(
    `[Consolidate Repo] folded=${res.folded.length}, consolidatedIssueChecks=${res.manifestCount}, counts=${JSON.stringify(res.report.counts)}`
  );
}
