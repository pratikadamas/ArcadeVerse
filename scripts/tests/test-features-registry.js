const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validateFeatureFolder } = require('../validate-features.js');

function makeTempFeature(name, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'av-feat-'));
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, file), content, 'utf8');
  }
  return { root, dir };
}

test('validateFeatureFolder accepts a valid standalone feature folder', () => {
  const { root, dir } = makeTempFeature('quick-pill_testuser', {
    'feature.json': JSON.stringify({
      title: 'Quick Pill',
      category: 'UI',
      description: 'Adds a clean quick pill.',
      author: 'Test User',
      github: 'testuser',
      target: 'hub',
      enabled: true
    }),
    'feature.js': 'module.exports = { init: function () {} };\n'
  });
  const errors = validateFeatureFolder(dir);
  assert.deepEqual(errors, []);
  fs.rmSync(root, { recursive: true, force: true });
});

test('validateFeatureFolder rejects missing required metadata fields', () => {
  const { root, dir } = makeTempFeature('bad-meta_testuser', {
    'feature.json': JSON.stringify({ title: 'Incomplete' })
  });
  const errors = validateFeatureFolder(dir);
  assert.ok(errors.length >= 4);
  fs.rmSync(root, { recursive: true, force: true });
});

test('validateFeatureFolder rejects unexpected files and external CDNs', () => {
  const { root, dir } = makeTempFeature('cdn-check_testuser', {
    'feature.json': JSON.stringify({
      title: 'CDN Check',
      category: 'UI',
      description: 'Test',
      author: 'Test User',
      github: 'testuser',
      target: 'hub'
    }),
    'feature.js': 'const url = "https://unpkg.com/lucide@latest";\n',
    'extra.txt': 'not allowed'
  });
  const errors = validateFeatureFolder(dir);
  assert.ok(errors.some(e => e.includes('Unexpected file')));
  assert.ok(errors.some(e => e.includes('External CDN')));
  fs.rmSync(root, { recursive: true, force: true });
});
