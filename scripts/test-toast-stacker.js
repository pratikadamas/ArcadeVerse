const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createToastStacker } = require('../assets/js/toast-stacker.js');

test('bounded toast stacker caps visible notifications and supports pause/resume', () => {
  let clock = 1000;
  let cleared = 0;
  const scheduled = new Map();
  let nextTid = 1;
  const stacker = createToastStacker({
    maxVisible: 2,
    durationMs: 3000,
    now: () => clock,
    setTimeout: (fn, ms) => {
      const id = nextTid++;
      scheduled.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => {
      cleared++;
      scheduled.delete(id);
    }
  });

  const t1 = stacker.push('First toast', 'info');
  const t2 = stacker.push('Second toast', 'success');
  assert.equal(stacker.getItems().length, 2);

  clock = 2200;
  assert.equal(stacker.pause(t2), true);
  assert.equal(stacker.getItems()[1].paused, true);
  assert.ok(cleared >= 1);

  assert.equal(stacker.resume(t2), true);
  const t3 = stacker.push('Third toast', 'warn');
  assert.equal(stacker.getItems().map((t) => t.id).includes(t1), false);
  assert.deepEqual(stacker.getItems().map((t) => t.id), [t2, t3]);

  // Clean up mock timers
  stacker.dismiss(t2);
  stacker.dismiss(t3);
});

test('zero Unicode emojis across toast-stacker files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/toast-stacker.js', '../assets/css/toast-stacker.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
