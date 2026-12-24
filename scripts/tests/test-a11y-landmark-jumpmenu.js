const test = require('node:test');
const assert = require('node:assert/strict');
const jumpMenu = require('../../assets/standalone/js/a11y-landmark-jumpmenu.js');

test('landmark jump menu extracts ordered landmarks with fallback labels and focuses target', () => {
  const list = jumpMenu.extractLandmarks([
    { tagName: 'HEADER', ariaLabel: 'Top Navigation' },
    { tagName: 'MAIN', id: 'games' },
    { tagName: 'FOOTER' }
  ]);
  assert.equal(list.length, 3);
  assert.equal(list[0].label, 'Top Navigation');
  assert.equal(list[1].label, 'games');
  let focused = false;
  const ok = jumpMenu.focusLandmark({ setAttribute: () => {}, focus: () => { focused = true; } });
  assert.equal(ok, true);
  assert.equal(focused, true);
});
