const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const app = read('assets/js/app.js');

test('shared settings have styles on every navbar page and in the offline shell', () => {
  for (const file of fs.readdirSync(path.join(__dirname, '../..')).filter(f => f.endsWith('.html'))) {
    const html = read(file);
    if (html.includes('assets/js/navbar.js')) {
      assert.match(html, /assets\/css\/hub-navigation\.css/, file);
    }
  }
  assert.match(read('sw.js'), /assets\/css\/hub-navigation\.css/);
});

test('retired effects and duplicate launchers stay out of both loading paths', () => {
  const folders = ['theater-mode', 'cursor-trails', 'ambient-arcade-hall', 'arcade-particles',
    'card-hover-sound', 'roulette-picker', 'catalog-filtered-random'];
  const window = { FEATURES_REGISTRY: folders.map(folder => ({ folder, hasJs: true })) };
  vm.runInNewContext(read('assets/js/features-loader.js'), { window, document: {} });
  for (const folder of folders) {
    assert.ok(!read('index.html').includes('features/' + folder + '_'), folder);
  }
  assert.doesNotMatch(read('assets/js/navbar.js'), /av-top-theme-pill/);
});

test('random launch uses current matches and returns to search for empty results', () => {
  const start = app.indexOf('function launchRandomGame()');
  const end = app.indexOf('\n  }', start);
  assert.ok(start > 0 && end > start);
  const opened = [];
  let focused = false;
  const context = {
    randomPool: [], randomGameBtn: {},
    searchInput: { focus() { focused = true; } },
    openGameModal: game => opened.push(game)
  };
  const launch = vm.runInNewContext(app.slice(start, end + 4) + '\nlaunchRandomGame', context);
  launch();
  assert.equal(focused, true);
  assert.deepEqual(opened, []);
  const match = { path: 'games/example/' };
  context.randomPool.push(match);
  launch();
  assert.deepEqual(opened, [match]);
});
