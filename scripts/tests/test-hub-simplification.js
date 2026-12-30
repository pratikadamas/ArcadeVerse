const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function read(file) {
  return fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
}

const app = read('assets/js/app.js');

test('registry cannot re-enable retired hub features alongside active features', () => {
  const loaded = [];
  const folders = [
    'weekly-quest-board', 'achievement-engine', 'achievement-medallion-vault',
    'playtime-tracker', 'playtime-heatmap', 'play-milestones', 'daily-challenge',
    'arcade-punchcard', 'arcade-token-dispenser', 'arcade-ticket-dispenser',
    'prize-counter', 'pwa-cache-prewarmer', 'example'
  ];
  const window = {
    FEATURES_REGISTRY: folders.map(name => ({
      folder: 'features/' + name + '_author', hasCss: true, hasJs: true
    }))
  };
  const document = {
    body: { getAttribute: () => 'hub', appendChild: node => loaded.push(node.src) },
    querySelector: () => null,
    createElement: () => ({}),
    head: { appendChild: node => loaded.push(node.href || node.src) }
  };
  vm.runInNewContext(read('assets/js/features-loader.js'), { window, document });
  assert.deepEqual(loaded, [
    'features/example_author/feature.css', 'features/example_author/feature.js'
  ]);
});

test('legacy archive filter preserves game-specific progress and preferences', () => {
  const start = app.indexOf('const retiredHubKeys');
  const end = app.indexOf('function exportSaveStateBackup', start);
  assert.ok(start >= 0 && end > start);
  const retired = vm.runInNewContext(app.slice(start, end) + '\nisRetiredHubKey');
  for (const key of ['av_current_streak_days', 'av_arcade_tokens', 'arcadeverse_game_plays_42']) {
    assert.equal(retired(key), true, key);
  }
  for (const key of ['av_score_42', 'av_favorites', 'av_theme', 'av_game_streak', 'av_game_tokens']) {
    assert.equal(retired(key), false, key);
  }
  assert.match(app, /!isRetiredHubKey\(key\)/);
  assert.match(app, /if \(isRetiredHubKey\(sanitizedKey\)\) continue/);
});

test('hub keeps worker registration without forcing activation or reload on update', () => {
  assert.equal(app.match(/serviceWorker\.register\(/g)?.length, 1);
  assert.doesNotMatch(app, /controllerchange|SKIP_WAITING|A complete offline update is ready|pwa-cache-prewarmer/);
  for (const file of ['index.html', 'leaderboard.html']) {
    assert.doesNotMatch(read(file), /daily-challenge|arcade-punchcard|playtime-tracker|playtime-heatmap|play-milestones|Your Play Activity/);
  }
  const dock = read('assets/js/mobile-dock.js');
  assert.match(dock, /location\.assign\('leaderboard\.html'\)/);
  assert.doesNotMatch(dock, /dock-streak/);
});
