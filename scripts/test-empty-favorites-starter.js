const test = require('node:test');
const assert = require('node:assert');
const EmptyFavoritesStarter = require('../assets/js/empty-favorites-starter.js');

test('EmptyFavoritesStarter exports pickStarterGames and EmptyFavoritesView', () => {
  assert.ok(typeof EmptyFavoritesStarter.pickStarterGames === 'function');
  assert.ok(EmptyFavoritesStarter.EmptyFavoritesView);
});

test('pickStarterGames selects diverse genres deterministically', () => {
  const games = [
    { id: '1', title: 'Space Racer', category: 'Racing' },
    { id: '2', title: 'Speed Drift', category: 'Racing' },
    { id: '3', title: 'Cyber Puzzle', category: 'Puzzle' },
    { id: '4', title: 'Tetra Blocks', category: 'Puzzle' },
    { id: '5', title: 'Neon Blade', category: 'Action' }
  ];

  const picked = EmptyFavoritesStarter.pickStarterGames(games, 3);
  assert.strictEqual(picked.length, 3);

  // Must have 3 distinct IDs
  const idSet = new Set(picked.map(g => g.id));
  assert.strictEqual(idSet.size, 3);

  // Must cover 3 diverse categories: Racing, Puzzle, Action
  const categories = picked.map(g => g.category);
  assert.ok(categories.includes('Racing'));
  assert.ok(categories.includes('Puzzle'));
  assert.ok(categories.includes('Action'));
});

test('pickStarterGames handles small catalogs (< 3 games) gracefully without duplication', () => {
  const smallCatalog = [
    { id: '1', title: 'Only Game 1' },
    { id: '2', title: 'Only Game 2' }
  ];

  const picked = EmptyFavoritesStarter.pickStarterGames(smallCatalog, 3);
  assert.strictEqual(picked.length, 2);
  assert.strictEqual(picked[0].id, '1');
  assert.strictEqual(picked[1].id, '2');

  const emptyPicked = EmptyFavoritesStarter.pickStarterGames([], 3);
  assert.deepStrictEqual(emptyPicked, []);
});

test('EmptyFavoritesView hides container when favorites list has entries', () => {
  let displayStyle = 'flex';
  const mockContainer = {};
  const view = new EmptyFavoritesStarter.EmptyFavoritesView(mockContainer);
  view.element = { style: { display: displayStyle } };

  const result = view.render(['game-1', 'game-2'], []);
  assert.strictEqual(result, null);
  assert.strictEqual(view.element.style.display, 'none');
});
