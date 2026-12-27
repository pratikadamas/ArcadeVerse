#!/usr/bin/env node
/**
 * Finds stylesheets in assets/css that nothing loads, and pages or service
 * worker entries that point at a stylesheet which does not exist.
 *
 * Usage: node scripts/audit-stylesheets.js
 */
const fs = require('node:fs');
const path = require('node:path');

const STYLE_DIR = 'assets/css';
const SOURCE_RE = /\.(html|css|js|mjs|json|webmanifest)$/;
const SKIP_DIRS = new Set(['.git', 'node_modules']);
// Tests and reports name files without loading them for visitors.
const IGNORED_PREFIX = 'scripts/';

// Each of these styles a script in assets/js that no page loads yet. Remove an
// entry when its feature is connected or deleted. Do not add new ones.
const NOT_WIRED_YET = [
  'assets/css/active-filter-trail.css',
  'assets/css/author-spotlight-filter.css',
  'assets/css/catalog-compare-drawer.css',
  'assets/css/compact-sticky-navbar.css',
  'assets/css/mini-resume-dock.css',
  'assets/css/mobile-footer-accordion.css',
  'assets/css/session-break-timer.css',
  'assets/css/sw-cache-diagnostic.css',
  'assets/css/tag-boolean-pills.css',
  'assets/css/token-autocomplete-engine.css',
  'assets/css/vfx-crackle-tessellation.css',
  'assets/css/vfx-glyph-wave-field.css',
  'assets/css/vfx-photoelastic-stress.css',
  'assets/css/vfx-prism-dispersion.css',
  'assets/css/vfx-slit-diffraction.css'
];

function stripComments(source) {
  return source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

function findStylesheetReferences(source) {
  const code = stripComments(source);
  const patterns = [
    /["'`]([^"'`\s<>]+?\.css)(?:\?[^"'`\s]*)?["'`]/g,
    /url\(\s*([^"'`\s()]+?\.css)(?:\?[^\s()]*)?\s*\)/g,
    /href=([^"'`\s<>]+?\.css)(?:\?[^\s<>]*)?(?=[\s>])/g
  ];
  return patterns.flatMap((pattern) => Array.from(code.matchAll(pattern), (match) => match[1]));
}

function listFiles(root, dir = '') {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = dir ? `${dir}/${entry.name}` : entry.name;
    if (!entry.isDirectory()) return [relative];
    return SKIP_DIRS.has(entry.name) ? [] : listFiles(root, relative);
  });
}

// A reference may be relative to the file that holds it, or to the site root.
function candidatePaths(from, reference) {
  if (/^([a-z]+:)?\/\//i.test(reference)) return [];
  const fromRoot = path.posix.normalize(reference.replace(/^\/+/, ''));
  if (reference.startsWith('/')) return [fromRoot];
  return [path.posix.join(path.posix.dirname(from), reference), fromRoot];
}

function auditStylesheets(root, notWired = []) {
  const files = listFiles(root);
  const existing = new Set(files);
  const imports = new Map();
  const reached = new Set();
  const missing = [];

  for (const file of files) {
    if (!SOURCE_RE.test(file) || file.startsWith(IGNORED_PREFIX)) continue;
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const targets = [];

    for (const reference of findStylesheetReferences(source)) {
      const candidates = candidatePaths(file, reference);
      const found = candidates.find((candidate) => existing.has(candidate));
      if (found) {
        targets.push(found);
      } else if (candidates.length && (file.endsWith('.html') || file === 'sw.js')) {
        const inStyleDir = candidates.find((candidate) => candidate.startsWith(`${STYLE_DIR}/`));
        if (inStyleDir) missing.push({ from: file, file: inStyleDir });
      }
    }

    // A shared stylesheet only counts if a page or script leads to it.
    if (file.startsWith(`${STYLE_DIR}/`)) imports.set(file, targets);
    else targets.forEach((target) => reached.add(target));
  }

  // A Set keeps growing while it is being looped over, so imports are followed.
  for (const file of reached) {
    for (const target of imports.get(file) || []) reached.add(target);
  }

  const unused = files
    .filter((file) => file.startsWith(`${STYLE_DIR}/`) && file.endsWith('.css'))
    .filter((file) => !reached.has(file))
    .sort();
  const orphaned = unused.filter((file) => !notWired.includes(file));
  const stale = notWired.filter((file) => !unused.includes(file));

  return { orphaned, missing, stale };
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const { orphaned, missing, stale } = auditStylesheets(root, NOT_WIRED_YET);
  for (const file of orphaned) console.error(`Unused stylesheet: ${file}`);
  for (const { from, file } of missing) console.error(`${from} points at a missing file: ${file}`);
  for (const file of stale) console.error(`Remove from NOT_WIRED_YET: ${file}`);
  if (orphaned.length || missing.length || stale.length) process.exit(1);
  console.log(`[Audit Stylesheets] OK: no unused stylesheets (${NOT_WIRED_YET.length} still waiting to be wired).`);
}

module.exports = { findStylesheetReferences, auditStylesheets, NOT_WIRED_YET };
