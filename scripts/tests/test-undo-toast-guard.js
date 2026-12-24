'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var utg = require('../../features/undo-toast-guard_pratikadamas/feature.js');

function createMockTimers() {
  var nextId = 1;
  var queue = {};
  return {
    setTimer: function (fn) {
      var id = nextId++;
      queue[id] = fn;
      return id;
    },
    clearTimer: function (id) {
      delete queue[id];
    },
    fireAll: function () {
      var ids = Object.keys(queue);
      for (var i = 0; i < ids.length; i++) {
        var fn = queue[ids[i]];
        delete queue[ids[i]];
        if (fn) fn();
      }
    },
    pendingCount: function () {
      return Object.keys(queue).length;
    }
  };
}

test('Timer-based commit executes onCommit after grace window expires', function () {
  var timers = createMockTimers();
  var guard = new utg.UndoToastGuardController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer
  });

  var committed = false;
  var undone = false;
  guard.scheduleAction({
    label: 'Favorites cleared',
    snapshot: ['game1', 'game2'],
    durationMs: 5000,
    onCommit: function () { committed = true; },
    onUndo: function () { undone = true; }
  });

  assert.equal(guard.hasPending(), true);
  assert.equal(committed, false);

  timers.fireAll();
  assert.equal(committed, true);
  assert.equal(undone, false);
  assert.equal(guard.hasPending(), false);
});

test('Immediate undo restores deep-cloned snapshot and cancels timer', function () {
  var timers = createMockTimers();
  var guard = new utg.UndoToastGuardController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer
  });

  var favorites = ['tetris', 'snake'];
  var restored = null;
  var committed = false;

  guard.scheduleAction({
    label: 'Favorites cleared',
    snapshot: favorites,
    durationMs: 5000,
    onCommit: function () { committed = true; },
    onUndo: function (snap) { restored = snap; }
  });

  // Mutate original array after scheduling
  favorites.length = 0;

  assert.equal(guard.undo(), true);
  assert.deepEqual(restored, ['tetris', 'snake']);
  assert.equal(timers.pendingCount(), 0);
  timers.fireAll();
  assert.equal(committed, false);
});

test('Overlapping destructive action flushes previous pending commit safely', function () {
  var timers = createMockTimers();
  var guard = new utg.UndoToastGuardController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer
  });

  var commitLog = [];
  guard.scheduleAction({
    label: 'Favorites cleared',
    snapshot: ['fav1'],
    onCommit: function () { commitLog.push('favorites'); }
  });

  guard.scheduleAction({
    label: 'History cleared',
    snapshot: ['hist1'],
    onCommit: function () { commitLog.push('history'); }
  });

  // First action must have flushed immediately when second was scheduled
  assert.deepEqual(commitLog, ['favorites']);

  timers.fireAll();
  assert.deepEqual(commitLog, ['favorites', 'history']);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'undo-toast-guard_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'undo-toast-guard_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-undo-toast-guard.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
