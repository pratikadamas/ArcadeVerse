const test = require('node:test');
const assert = require('node:assert/strict');
const { inferKeycaps, createControlsStripState } = require('../assets/js/modal-controls-strip.js');

test('inferKeycaps maps categories and dismissal persists', () => {
  assert.deepEqual(inferKeycaps({ category: 'Puzzle' }), ['Mouse', 'Click / Drag']);
  assert.deepEqual(inferKeycaps({ category: 'Racing' }), ['Arrows / WASD', 'Shift']);

  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
  const st = createControlsStripState({ storage: mockStorage });
  assert.equal(st.isDismissed(), false);
  st.setDismissed(true);
  assert.equal(st.isDismissed(), true);
});
