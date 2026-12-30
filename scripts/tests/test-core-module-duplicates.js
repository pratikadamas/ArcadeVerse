/**
 * Issue #5588: core modules live in assets/, never as copies in features/,
 * and their authors keep the credit the folders used to earn.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { validateFeatureFolder } = require('../validate-features.js');
const { loadContributorOverrides, addCoreModuleCredits } = require('../build-registry.js');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
const { coreModules = [] } = JSON.parse(read('scripts/contributor-overrides.json'));
const coreSlugs = coreModules.map((entry) => entry.slug);

function loaderSkipList() {
  const source = read('assets/js/features-loader.js');
  const body = source.match(/CORE_SKIP = new Set\(\[([\s\S]*?)\]\)/)[1];
  return Array.from(body.matchAll(/["']([^"']+)["']/g), (match) => match[1]);
}

function featureErrors(folderName) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'av-core-'));
  const dir = path.join(root, folderName);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'feature.json'), JSON.stringify({
    title: 'T', category: 'UI', description: 'D', author: 'A', github: 'a', target: 'hub'
  }));
  try {
    return validateFeatureFolder(dir);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe('core module list', () => {
  it('records who wrote each core module', () => {
    assert.equal(coreSlugs.length, 18);
    assert.equal(new Set(coreSlugs).size, 18);
    for (const entry of coreModules) {
      for (const field of ['slug', 'title', 'author', 'github']) {
        assert.ok(entry[field] && entry[field].trim(), `${entry.slug}: missing ${field}`);
      }
    }
  });

  it('matches the slugs the features loader skips', () => {
    assert.deepEqual(loaderSkipList().sort(), [...coreSlugs].sort());
  });

  it('only lists modules that have live code in assets/js', () => {
    for (const slug of coreSlugs) {
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'assets', 'js', `${slug}.js`)), slug);
    }
  });
});

describe('features/ folder', () => {
  it('holds no copy of a core module', () => {
    const copies = fs.readdirSync(path.join(REPO_ROOT, 'features'))
      .filter((name) => coreSlugs.includes(name.split('_')[0]));
    assert.deepEqual(copies, []);
  });

  it('is rejected by the validator when a core slug comes back', () => {
    const errors = featureErrors('navbar_someone');
    assert.equal(errors.length, 1);
    assert.match(errors[0], /core module.*assets\/js\/navbar\.js/);
  });

  it('still accepts a feature whose name only starts like a core one', () => {
    assert.deepEqual(featureErrors('navbar-extras_someone'), []);
  });
});

describe('contributor credit', () => {
  it('counts one feature for each core module, merging name variants', () => {
    const byUser = new Map([['babin123456', 2]]);
    const users = new Set();
    addCoreModuleCredits(
      [{ github: 'Babin123456' }, { github: 'babin123456' }, { github: 'SumitTiwari' }],
      byUser,
      users
    );
    assert.equal(byUser.get('babin123456'), 4);
    assert.equal(byUser.get('sumittiwari'), 1);
    assert.deepEqual([...users].sort(), ['babin123456', 'sumittiwari']);
  });

  it('loads the list with the other overrides', () => {
    assert.deepEqual(loadContributorOverrides().coreModules, coreModules);
  });

  it('stops the build on a broken entry instead of dropping the credit', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'av-overrides-'));
    const file = path.join(root, 'overrides.json');
    const script = `require(${JSON.stringify(path.join(REPO_ROOT, 'scripts', 'build-registry.js'))})`
      + `.loadContributorOverrides(${JSON.stringify(file)})`;
    try {
      for (const coreModules of [[{ slug: 'app', title: 'App', author: 'A' }], { app: 'A' }, [null]]) {
        fs.writeFileSync(file, JSON.stringify({ version: '1.0.0', profiles: {}, coreModules }));
        const run = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8' });
        assert.equal(run.status, 1, JSON.stringify(coreModules));
        assert.match(run.stderr, /coreModules/);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
