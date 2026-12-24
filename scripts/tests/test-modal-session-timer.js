'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var mst = require('../../features/modal-session-timer_pratikadamas/feature.js');

test('formatElapsed formats MM:SS and H:MM:SS accurately', function () {
  assert.equal(mst.formatElapsed(0), '00:00');
  assert.equal(mst.formatElapsed(5 * 60 * 1000 + 42 * 1000), '05:42');
  assert.equal(mst.formatElapsed(1 * 3600 * 1000 + 2 * 60 * 1000 + 9 * 1000), '1:02:09');
  assert.equal(mst.formatElapsed(-1500), '00:00');
});

test('Visibility pause and resume logic halts accumulation while tab is hidden', function () {
  var clock = 1000;
  var listeners = {};
  var mockDoc = {
    visibilityState: 'visible',
    addEventListener: function (ev, fn) { listeners[ev] = fn; },
    removeEventListener: function (ev) { delete listeners[ev]; }
  };

  var timer = new mst.ModalSessionTimer({
    now: function () { return clock; },
    document: mockDoc,
    intervalMs: 10000
  });

  timer.start();
  clock += 12000;
  assert.equal(timer.getElapsedMs(), 12000);

  // Switch to hidden tab
  mockDoc.visibilityState = 'hidden';
  listeners.visibilitychange();
  assert.equal(timer.isPaused(), true);

  // Advance clock 30s while hidden -> elapsed should remain frozen at 12000ms
  clock += 30000;
  assert.equal(timer.getElapsedMs(), 12000);

  // Return to visible tab -> resumes from 12000ms
  mockDoc.visibilityState = 'visible';
  listeners.visibilitychange();
  assert.equal(timer.isPaused(), false);
  clock += 5000;
  assert.equal(timer.getElapsedMs(), 17000);

  // Reset cleans up interval and visibility listener
  timer.reset();
  assert.equal(timer.getElapsedMs(), 0);
  assert.equal(timer.isRunning(), false);
  assert.equal(listeners.visibilitychange, undefined);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'modal-session-timer_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'modal-session-timer_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-modal-session-timer.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
