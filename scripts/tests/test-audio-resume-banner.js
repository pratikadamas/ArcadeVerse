'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var arb = require('../../features/audio-resume-banner_pratikadamas/feature.js');

test('Suspended-state detection respects audioEnabled flag', function () {
  var listeners = {};
  var mockDoc = {
    addEventListener: function (ev, fn) { listeners[ev] = fn; },
    removeEventListener: function (ev) { delete listeners[ev]; }
  };

  var ctrl = new arb.AudioResumeController({ document: mockDoc, audioEnabled: true });
  var fakeCtx = {
    state: 'suspended',
    resume: function () {
      fakeCtx.state = 'running';
      return Promise.resolve();
    }
  };

  assert.equal(ctrl.registerContext(fakeCtx), true);
  assert.equal(ctrl.isBannerVisible(), true);
  assert.ok(listeners.pointerdown && listeners.keydown, 'Unlock listeners must be attached');

  // Disabling audio hides banner and cleans up listeners
  ctrl.setAudioEnabled(false);
  assert.equal(ctrl.isBannerVisible(), false);
  assert.equal(listeners.pointerdown, undefined);
  assert.equal(listeners.keydown, undefined);
});

test('Resume promise resolution unlocks AudioContext and cleans up listeners', async function () {
  var listeners = {};
  var mockDoc = {
    addEventListener: function (ev, fn) { listeners[ev] = fn; },
    removeEventListener: function (ev) { delete listeners[ev]; }
  };

  var ctrl = new arb.AudioResumeController({ document: mockDoc, audioEnabled: true });
  var resumeCalls = 0;
  var fakeCtx = {
    state: 'suspended',
    resume: function () {
      resumeCalls++;
      fakeCtx.state = 'running';
      return Promise.resolve();
    }
  };

  ctrl.registerContext(fakeCtx);
  assert.equal(ctrl.isBannerVisible(), true);

  var allRunning = await ctrl.resumeAll();
  assert.equal(allRunning, true);
  assert.equal(resumeCalls, 1);
  assert.equal(ctrl.isBannerVisible(), false);
  assert.equal(listeners.pointerdown, undefined);
  assert.equal(listeners.keydown, undefined);
});

test('Cleanly handles environments without AudioContext support', function () {
  assert.equal(arb.hasAudioContextSupport({}), false);
  var ctrl = new arb.AudioResumeController({});
  assert.equal(ctrl.registerContext(null), false);
  assert.equal(ctrl.isBannerVisible(), false);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'audio-resume-banner_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'audio-resume-banner_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-audio-resume-banner.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
