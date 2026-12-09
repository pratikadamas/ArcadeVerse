const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const DurationSort = require('../assets/js/catalog-duration-sort.js');

function loadRegistry() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'games-registry.js'), 'utf8');
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(src + '\n;this.__registry = GAMES_REGISTRY;', sandbox);
  return sandbox.__registry;
}

test('exports the documented API', () => {
  ['estimateMinutes', 'tierForMinutes', 'getTier', 'compareByDuration', 'sortByDuration', 'formatBadge', 'countTiers']
    .forEach((name) => assert.strictEqual(typeof DurationSort[name], 'function', name));
  assert.deepStrictEqual(DurationSort.TIERS.map((t) => t.label), ['Quick', 'Standard', 'Deep']);
});

test('tierForMinutes uses Quick <3m, Standard 3-10m, Deep >10m with exact boundaries', () => {
  const id = (m) => DurationSort.tierForMinutes(m).id;
  assert.strictEqual(id(0.5), 'quick');
  assert.strictEqual(id(2.99), 'quick');
  assert.strictEqual(id(3), 'standard');
  assert.strictEqual(id(10), 'standard');
  assert.strictEqual(id(10.01), 'deep');
  assert.strictEqual(id(45), 'deep');
});

test('explicit minutes win over keywords; invalid values fall back to the heuristic', () => {
  assert.strictEqual(DurationSort.getTier({ title: 'Story Quest', estimatedMinutes: 2 }).id, 'quick');
  assert.strictEqual(DurationSort.getTier({ title: 'Quick Tap', playtimeMinutes: 25 }).id, 'deep');
  assert.strictEqual(DurationSort.getTier({ title: 'Quick Tap', estimatedMinutes: 'abc' }).id, 'quick');
  assert.strictEqual(DurationSort.getTier({ title: 'Quick Tap', estimatedMinutes: -4 }).id, 'quick');
});

test('keyword heuristic buckets deterministically', () => {
  assert.strictEqual(DurationSort.getTier({ title: 'Endless Runner', tags: ['Arcade'] }).id, 'quick');
  assert.strictEqual(DurationSort.getTier({ title: 'Crypt', description: 'A horror escape story' }).id, 'deep');
  assert.strictEqual(DurationSort.getTier({ title: 'Plain Puzzle', category: 'Puzzle' }).id, 'standard');
  // Both quick and deep signals cancel out to Standard
  assert.strictEqual(DurationSort.getTier({ title: 'Quick Survival' }).id, 'standard');
  // Whole words only: "fastener" must not match "fast"
  assert.strictEqual(DurationSort.getTier({ title: 'Fastener Lab' }).id, 'standard');
  assert.strictEqual(DurationSort.getTier(null).id, 'standard');
  assert.strictEqual(DurationSort.getTier({ title: 'Endless Runner' }).id, DurationSort.getTier({ title: 'Endless Runner' }).id);
});

test('comparator orders quick first and is stable and total', () => {
  const games = [
    { id: 'd', title: 'Zed', estimatedMinutes: 20 },
    { id: 'b', title: 'Beta', estimatedMinutes: 6 },
    { id: 'a2', title: 'Alpha', estimatedMinutes: 6 },
    { id: 'q2', title: 'Quickie', estimatedMinutes: 2 },
    { id: 'q1', title: 'Blip', estimatedMinutes: 1 },
    { id: 'a1', title: 'Alpha', estimatedMinutes: 6 }
  ];
  const sorted = DurationSort.sortByDuration(games);
  assert.deepStrictEqual(sorted.map((g) => g.id), ['q1', 'q2', 'a1', 'a2', 'b', 'd']);
  const reversed = DurationSort.sortByDuration(games.slice().reverse());
  assert.deepStrictEqual(reversed.map((g) => g.id), sorted.map((g) => g.id));
  assert.strictEqual(DurationSort.compareByDuration(games[0], games[0]), 0);
  assert.ok(DurationSort.compareByDuration(games[3], games[0]) < 0);
  assert.ok(DurationSort.compareByDuration(games[0], games[3]) > 0);
});

test('sortByDuration does not mutate its input and tolerates bad input', () => {
  const games = [{ id: 'x', title: 'X', estimatedMinutes: 30 }, { id: 'y', title: 'Y', estimatedMinutes: 1 }];
  const snapshot = JSON.stringify(games);
  DurationSort.sortByDuration(games);
  assert.strictEqual(JSON.stringify(games), snapshot);
  assert.deepStrictEqual(DurationSort.sortByDuration(null), []);
});

test('formatBadge returns tier pill text and an accessible label', () => {
  const quick = DurationSort.formatBadge({ title: 'A', estimatedMinutes: 1 });
  assert.strictEqual(quick.tier, 'quick');
  assert.strictEqual(quick.text, 'Quick <3m');
  assert.strictEqual(quick.ariaLabel, 'Estimated playtime: quick, under 3 minutes');
  assert.strictEqual(DurationSort.formatBadge({ title: 'A', estimatedMinutes: 5 }).text, 'Standard 3-10m');
  const deep = DurationSort.formatBadge({ title: 'A', estimatedMinutes: 30 });
  assert.strictEqual(deep.text, 'Deep >10m');
  assert.strictEqual(deep.ariaLabel, 'Estimated playtime: deep, over 10 minutes');
});

test('real GAMES_REGISTRY sorts quick-first without being mutated', () => {
  const registry = loadRegistry();
  assert.ok(registry.length > 100);
  const before = JSON.stringify(registry);
  const sorted = DurationSort.sortByDuration(registry);
  assert.strictEqual(JSON.stringify(registry), before);
  assert.strictEqual(sorted.length, registry.length);
  const rank = { quick: 0, standard: 1, deep: 2 };
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(rank[DurationSort.getTier(sorted[i - 1]).id] <= rank[DurationSort.getTier(sorted[i]).id], 'tier order at ' + i);
  }
  const counts = DurationSort.countTiers(registry);
  assert.strictEqual(counts.quick + counts.standard + counts.deep, registry.length);
  assert.ok(counts.quick > 0 && counts.standard > 0 && counts.deep > 0, JSON.stringify(counts));
});
