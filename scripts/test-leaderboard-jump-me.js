const test = require('node:test');
const assert = require('node:assert');
const LeaderboardJumpMe = require('../assets/js/leaderboard-jump-me.js');

test('LeaderboardJumpMe exports expected functions and class', () => {
  assert.strictEqual(LeaderboardJumpMe.STORAGE_KEY, 'arcadeverse_my_gh_handle');
  assert.strictEqual(LeaderboardJumpMe.HIGHLIGHT_CLASS, 'is-my-rank-highlight');
  assert.ok(typeof LeaderboardJumpMe.normalizeHandle === 'function');
  assert.ok(typeof LeaderboardJumpMe.findContributorRank === 'function');
  assert.ok(LeaderboardJumpMe.LeaderboardJumpController);
});

test('normalizeHandle strips leading @, trims, and normalizes case', () => {
  assert.strictEqual(LeaderboardJumpMe.normalizeHandle('@OctoCat'), 'octocat');
  assert.strictEqual(LeaderboardJumpMe.normalizeHandle('  @@Babin123456  '), 'babin123456');
  assert.strictEqual(LeaderboardJumpMe.normalizeHandle('simpleuser'), 'simpleuser');
  assert.strictEqual(LeaderboardJumpMe.normalizeHandle(''), '');
  assert.strictEqual(LeaderboardJumpMe.normalizeHandle(null), '');
});

test('findContributorRank locates matching entry by handle or username', () => {
  const mockEntries = [
    { handle: 'alice', points: 500 },
    { username: 'bob', points: 400 },
    { name: 'Charlie', points: 300 }
  ];

  const foundAlice = LeaderboardJumpMe.findContributorRank(mockEntries, '@Alice');
  assert.strictEqual(foundAlice.found, true);
  assert.strictEqual(foundAlice.rank, 1);
  assert.strictEqual(foundAlice.index, 0);

  const foundBob = LeaderboardJumpMe.findContributorRank(mockEntries, 'BOB');
  assert.strictEqual(foundBob.found, true);
  assert.strictEqual(foundBob.rank, 2);

  const notFound = LeaderboardJumpMe.findContributorRank(mockEntries, 'unknownUser');
  assert.strictEqual(notFound.found, false);
  assert.strictEqual(notFound.rank, -1);
});

test('LeaderboardJumpController persists handle in storage and updates highlight state', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };

  const controller = new LeaderboardJumpMe.LeaderboardJumpController({
    storage: mockStorage,
    entries: [{ handle: 'octocat', points: 100 }]
  });

  controller.saveHandle('@NewUser');
  assert.strictEqual(store[LeaderboardJumpMe.STORAGE_KEY], 'newuser');
  assert.strictEqual(controller.savedHandle, 'newuser');

  const res = controller.applyHighlight('octocat', false);
  assert.strictEqual(res.found, true);
  assert.strictEqual(res.rank, 1);
});
