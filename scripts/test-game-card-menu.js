const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeId, createMenuController } = require('../assets/js/game-card-menu.js');

test('Game card menu enforces single-open-menu tracking and sanitizes IDs', () => {
  assert.equal(sanitizeId('game-1<script>'), 'game-1script');
  const ctrl = createMenuController();
  assert.equal(ctrl.getOpenId(), null);
  assert.equal(ctrl.toggle('snake_01'), 'snake_01');
  assert.equal(ctrl.toggle('tetris_02'), 'tetris_02');
  assert.equal(ctrl.getOpenId(), 'tetris_02');
  assert.equal(ctrl.toggle('tetris_02'), null);
});
