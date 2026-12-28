/**
 * Isolated fixture-based tests for registry SHA-256 verification, orphan/ghost detection,
 * duplicate IDs, traversal hardening, feature validation, and BOM checks (#6426).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { verifyRegistryIntegrity, isPathContained, hasUtf8Bom } = require('../verify-registry-integrity');
const { validateFeatureFolder, validateAllFeatures } = require('../validate-features');

function makeFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'av-integrity-'));
  const gamesDir = path.join(root, 'games');
  const featuresDir = path.join(root, 'features');
  const registryFile = path.join(root, 'games-registry.js');
  fs.mkdirSync(path.join(gamesDir, 'alpha_dev'), { recursive: true });
  fs.writeFileSync(path.join(gamesDir, 'alpha_dev', 'index.html'), '<html><title>Alpha</title></html>');
  fs.writeFileSync(path.join(gamesDir, 'alpha_dev', 'game.json'), JSON.stringify({
    id: 'alpha_dev',
    title: 'Alpha',
    category: 'Arcade',
    description: 'Alpha game',
    author: 'Dev One',
    github: 'devone',
    tags: ['Arcade'],
    lucideIcon: 'gamepad-2'
  }));
  fs.mkdirSync(path.join(featuresDir, 'cool-tool_devone'), { recursive: true });
  fs.writeFileSync(path.join(featuresDir, 'cool-tool_devone', 'feature.json'), JSON.stringify({
    title: 'Cool Tool',
    category: 'Tools',
    description: 'Tool desc',
    author: 'Dev One',
    github: 'devone',
    target: 'hub',
    enabled: true,
    autoload: true
  }));
  fs.writeFileSync(path.join(featuresDir, 'cool-tool_devone', 'feature.js'), 'window.CoolTool = { ok: true };');

  const writeRegistry = (games, features, bom = false) => {
    const content = `const GAMES_REGISTRY = ${JSON.stringify(games, null, 2)};\n\nconst FEATURES_REGISTRY = ${JSON.stringify(features, null, 2)};\n`;
    const buf = bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(content, 'utf8')]) : Buffer.from(content, 'utf8');
    fs.writeFileSync(registryFile, buf);
  };

  const validGame = {
    id: 'alpha_dev',
    title: 'Alpha',
    category: 'Arcade',
    lucideIcon: 'gamepad-2',
    description: 'Alpha game',
    author: 'Dev One',
    github: 'devone',
    path: 'games/alpha_dev/index.html',
    tags: ['Arcade']
  };
  const validFeature = {
    id: 'cool-tool_devone',
    title: 'Cool Tool',
    category: 'Tools',
    description: 'Tool desc',
    author: 'Dev One',
    github: 'devone',
    target: 'hub',
    enabled: true,
    path: 'features/cool-tool_devone',
    autoload: true,
    hasCss: false,
    hasJs: true
  };
  writeRegistry([validGame], [validFeature]);
  return { root, gamesDir, featuresDir, registryFile, validGame, validFeature, writeRegistry };
}

test('passes cleanly when on-disk game and feature manifests match compiled registry', () => {
  const fx = makeFixture();
  try {
    const r = verifyRegistryIntegrity({ gamesDir: fx.gamesDir, featuresDir: fx.featuresDir, registryFile: fx.registryFile, quiet: true });
    assert.equal(r.verified, 1);
    assert.equal(r.featuresVerified, 1);
    assert.equal(r.mismatches, 0);
    assert.equal(r.missing, 0);
    assert.equal(r.orphans, 0);
    assert.equal(r.duplicates, 0);
    assert.equal(r.bomErrors, 0);
  } finally {
    fs.rmSync(fx.root, { recursive: true, force: true });
  }
});

test('detects tampered author, github, description, and missing/orphan/duplicate entries', () => {
  const fx = makeFixture();
  try {
    fx.writeRegistry([{ ...fx.validGame, author: 'Spoofed Author' }], [fx.validFeature]);
    assert.equal(verifyRegistryIntegrity({ gamesDir: fx.gamesDir, featuresDir: fx.featuresDir, registryFile: fx.registryFile, quiet: true }).mismatches, 1);

    fx.writeRegistry([], [fx.validFeature]);
    assert.equal(verifyRegistryIntegrity({ gamesDir: fx.gamesDir, featuresDir: fx.featuresDir, registryFile: fx.registryFile, quiet: true }).missing, 1);

    fx.writeRegistry([fx.validGame, { ...fx.validGame, id: 'ghost_game' }], [fx.validFeature]);
    assert.equal(verifyRegistryIntegrity({ gamesDir: fx.gamesDir, featuresDir: fx.featuresDir, registryFile: fx.registryFile, quiet: true }).orphans, 1);

    fx.writeRegistry([fx.validGame, { ...fx.validGame }], [fx.validFeature]);
    assert.equal(verifyRegistryIntegrity({ gamesDir: fx.gamesDir, featuresDir: fx.featuresDir, registryFile: fx.registryFile, quiet: true }).duplicates, 1);

    fx.writeRegistry([fx.validGame], [{ ...fx.validFeature, hasJs: false }]);
    assert.equal(verifyRegistryIntegrity({ gamesDir: fx.gamesDir, featuresDir: fx.featuresDir, registryFile: fx.registryFile, quiet: true }).mismatches, 1);

    fx.writeRegistry([fx.validGame], [fx.validFeature, { ...fx.validFeature, id: 'orphan-feat_dev' }]);
    assert.equal(verifyRegistryIntegrity({ gamesDir: fx.gamesDir, featuresDir: fx.featuresDir, registryFile: fx.registryFile, quiet: true }).orphans, 1);

    fx.writeRegistry([fx.validGame], [fx.validFeature], true);
    assert.equal(verifyRegistryIntegrity({ gamesDir: fx.gamesDir, featuresDir: fx.featuresDir, registryFile: fx.registryFile, quiet: true }).bomErrors, 1);
  } finally {
    fs.rmSync(fx.root, { recursive: true, force: true });
  }
});

test('isPathContained rejects traversal, encoded traversal, backslashes, and missing target files', () => {
  const fx = makeFixture();
  try {
    assert.equal(isPathContained('games/alpha_dev/index.html', fx.gamesDir), true);
    assert.equal(isPathContained('games/alpha_dev/missing.html', fx.gamesDir), false);
    assert.equal(isPathContained('games/../secret.js', fx.gamesDir), false);
    assert.equal(isPathContained('games/%2e%2e/secret.js', fx.gamesDir), false);
    assert.equal(isPathContained('games\\alpha_dev\\index.html', fx.gamesDir), false);
    assert.equal(isPathContained('https://evil.test/index.html', fx.gamesDir), false);
    assert.equal(hasUtf8Bom(Buffer.from([0xef, 0xbb, 0xbf, 0x7b])), true);
    assert.equal(hasUtf8Bom(Buffer.from('{}')), false);
  } finally {
    fs.rmSync(fx.root, { recursive: true, force: true });
  }
});

test('validate-features catches invalid target, empty autoload bundle, JS syntax errors, and BOM in feature.json', () => {
  const fx = makeFixture();
  try {
    const badDir = path.join(fx.featuresDir, 'bad-tool_dev');
    fs.mkdirSync(badDir, { recursive: true });
    fs.writeFileSync(
      path.join(badDir, 'feature.json'),
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(JSON.stringify({
        title: 'Bad', category: 'Tools', description: 'Bad', author: 'Dev', github: 'dev', target: 'mars', autoload: true
      }))])
    );
    fs.writeFileSync(path.join(badDir, 'feature.js'), 'function broken( {');
    const errs = validateFeatureFolder(badDir);
    assert.ok(errs.some((e) => e.includes('UTF-8 BOM')));
    assert.ok(errs.some((e) => e.includes('Invalid target')));
    assert.ok(errs.some((e) => e.includes('syntax error')));

    const emptyAutoDir = path.join(fx.featuresDir, 'empty-auto_dev');
    fs.mkdirSync(emptyAutoDir, { recursive: true });
    fs.writeFileSync(path.join(emptyAutoDir, 'feature.json'), JSON.stringify({
      title: 'Empty', category: 'Tools', description: 'Empty', author: 'Dev', github: 'dev', target: 'hub', autoload: true
    }));
    assert.ok(validateFeatureFolder(emptyAutoDir).some((e) => e.includes('must ship feature.js or feature.css')));
    assert.ok(validateAllFeatures(fx.featuresDir).errors.length >= 4);
  } finally {
    fs.rmSync(fx.root, { recursive: true, force: true });
  }
});

test('Zero unicode emojis in #6426 test suite', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(emojiRe.test(fs.readFileSync(__filename, 'utf8')), false);
});
