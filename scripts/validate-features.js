#!/usr/bin/env node
/**
 * ArcadeVerse Feature Validator (#4302)
 * Validates standalone feature modules inside features/<slug>_<github>/
 */
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const FEATURES_DIR = path.join(ROOT_DIR, 'features');
const REQUIRED_FIELDS = ['title', 'category', 'description', 'author', 'github', 'target'];
const ALLOWED_FILES = new Set(['feature.json', 'feature.js', 'feature.css', 'feature.html', 'test.js']);
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const CDN_RE = /https?:\/\/(?:cdn\.|unpkg\.com|fonts\.googleapis\.com|cdnjs\.)/i;
// The loader never loads these slugs, so a folder using one would be dead code.
const CORE_SLUGS = new Set(
  require('./contributor-overrides.json').coreModules.map((entry) => entry.slug)
);

function validateFeatureFolder(folderPath) {
  const name = path.basename(folderPath);
  const errors = [];

  if (!/^[a-z0-9-]+_[A-Za-z0-9-]+$/.test(name)) {
    errors.push(`Folder name "${name}" must match <feature-slug>_<github-username>.`);
  }

  const slug = name.split('_')[0];
  if (CORE_SLUGS.has(slug)) {
    errors.push(`"${slug}" is a core module. Edit assets/js/${slug}.js instead of adding features/${name}.`);
  }

  const entries = fs.readdirSync(folderPath);
  for (const file of entries) {
    if (!ALLOWED_FILES.has(file)) {
      errors.push(`Unexpected file "${file}" in ${name}. Allowed: ${Array.from(ALLOWED_FILES).join(', ')}.`);
    }
  }

  const metaPath = path.join(folderPath, 'feature.json');
  if (!fs.existsSync(metaPath)) {
    errors.push(`Missing required feature.json in ${name}.`);
    return errors;
  }

  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${name}/feature.json: ${err.message}`);
    return errors;
  }

  for (const field of REQUIRED_FIELDS) {
    if (!meta[field] || typeof meta[field] !== 'string' || !meta[field].trim()) {
      errors.push(`Missing or invalid required field "${field}" in ${name}/feature.json.`);
    }
  }

  for (const optBool of ['enabled', 'autoload']) {
    if (meta[optBool] !== undefined && typeof meta[optBool] !== 'boolean') {
      errors.push(`Optional field "${optBool}" must be a boolean in ${name}/feature.json.`);
    }
  }

  for (const file of entries) {
    if (file === 'feature.js' || file === 'feature.css' || file === 'feature.html' || file === 'test.js') {
      const content = fs.readFileSync(path.join(folderPath, file), 'utf8');
      if (CDN_RE.test(content)) {
        errors.push(`External CDN URL detected in ${name}/${file}. Keep features offline-safe.`);
      }
      if (EMOJI_RE.test(content)) {
        errors.push(`Unicode emoji detected in ${name}/${file}. Use SVG/Lucide icons only.`);
      }
    }
  }

  return errors;
}

function validateAllFeatures(baseDir = FEATURES_DIR) {
  if (!fs.existsSync(baseDir)) {
    console.log('[Validate Features] No features/ directory found. 0 errors.');
    return { count: 0, errors: [] };
  }
  const entries = fs.readdirSync(baseDir, { withFileTypes: true }).filter(e => e.isDirectory());
  const allErrors = [];
  for (const entry of entries) {
    const errs = validateFeatureFolder(path.join(baseDir, entry.name));
    allErrors.push(...errs);
  }
  if (allErrors.length > 0) {
    console.error(`[Validate Features] Found ${allErrors.length} error(s):`);
    for (const err of allErrors) console.error('  - ' + err);
  } else {
    console.log(`[Validate Features] OK — ${entries.length} feature folder(s) validated with 0 errors.`);
  }
  return { count: entries.length, errors: allErrors };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { validateFeatureFolder, validateAllFeatures, REQUIRED_FIELDS, ALLOWED_FILES };
}

if (require.main === module) {
  const result = validateAllFeatures();
  if (result.errors.length > 0) process.exit(1);
}
