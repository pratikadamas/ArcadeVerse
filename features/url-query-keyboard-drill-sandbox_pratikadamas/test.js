'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  createDrillEngine,
  init,
  destroy
} = require('./feature.js');

describe('URL Query Keyboard Drill Sandbox', () => {
  it('supports keyboard shortcuts (A, S, D, R, ArrowUp, ArrowDown) with live ARIA status announcements', () => {
    const engine = createDrillEngine();
    assert.equal(engine.getState().queryString, '?mode=arcade&sort=asc');

    const added = engine.handleKey('a');
    assert.equal(added.params.length, 3);
    assert.match(added.announcement, /Added tag1=v2/);

    const toggled = engine.handleKey('S');
    assert.match(toggled.queryString, /sort=desc/);
    assert.match(toggled.announcement, /Toggled sort to desc/);

    const moved = engine.handleKey('ArrowUp');
    assert.equal(moved.selectedIndex, 1);
    assert.match(moved.announcement, /Selected sort=desc/);

    const removed = engine.handleKey('d');
    assert.equal(removed.params.length, 2);
    assert.match(removed.announcement, /Removed sort/);

    const resetState = engine.handleKey('r');
    assert.equal(resetState.queryString, '?mode=arcade&sort=asc');
    assert.match(resetState.announcement, /Reset to default fixture/);
  });

  it('activates controls cleanly via init() and tears down via destroy()', () => {
    const instance = init(null);
    assert.ok(instance);
    assert.equal(instance.engine.getState().params.length, 2);
    destroy();
  });
});
