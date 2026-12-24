'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var jvr = require('../../features/jazz-voicing-rhodes_pratikadamas/feature.js');

test('Exact pitch-class sets for extended and altered jazz chords', function () {
  assert.equal(Object.keys(jvr.CHORD_QUALITIES).length, 14);

  // Cmaj9 close root position: C4(60), E4(64), G4(67), B4(71), D5(74)
  assert.deepEqual(jvr.buildVoicing(0, 'maj9', 0, 'close', 4), [60, 64, 67, 71, 74]);
  // C7#9 close root position: C4(60), E4(64), G4(67), Bb4(70), D#5(75)
  assert.deepEqual(jvr.buildVoicing(0, '7#9', 0, 'close', 4), [60, 64, 67, 70, 75]);
  // Cm11 close root position: C4(60), Eb4(63), G4(67), Bb4(70), D5(74), F5(77)
  assert.deepEqual(jvr.buildVoicing(0, 'm11', 0, 'close', 4), [60, 63, 67, 70, 74, 77]);
});

test('Drop-2 and Drop-3 octave-drop transformation correctness', function () {
  // Cmaj7 close: [60, 64, 67, 71]
  // Drop-2 drops 2nd highest (67 -> 55): [55, 60, 64, 71]
  assert.deepEqual(jvr.buildVoicing(0, 'maj7', 0, 'drop2', 4), [55, 60, 64, 71]);
  // Drop-3 drops 3rd highest (64 -> 52): [52, 60, 67, 71]
  assert.deepEqual(jvr.buildVoicing(0, 'maj7', 0, 'drop3', 4), [52, 60, 67, 71]);
  // Rootless A Cmaj7: [E4(64), G4(67), B4(71), D5(74)]
  assert.deepEqual(jvr.buildVoicing(0, 'maj7', 0, 'rootlessA', 4), [64, 67, 71, 74]);
});

test('Enharmonic note spelling', function () {
  assert.equal(jvr.midiToNoteName(60, true), 'C4');
  assert.equal(jvr.midiToNoteName(61, true), 'Db4');
  assert.equal(jvr.midiToNoteName(61, false), 'C#4');
  assert.equal(jvr.midiToNoteName(70, true), 'Bb4');
});

test('Minimum-distance voice-leading selection on ii-V-I progression', function () {
  var solved = jvr.solveProgressionVoicings(jvr.PROGRESSIONS['ii-V-I'], 'drop2');
  assert.equal(solved.length, 3);
  // Dm9 -> G13 -> Cmaj9 should have smooth voice-leading distance (<= 14 semitones total)
  assert.ok(solved[1].distance <= 14, 'Expected smooth ii->V voice leading, got ' + solved[1].distance);
  assert.ok(solved[2].distance <= 14, 'Expected smooth V->I voice leading, got ' + solved[2].distance);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'jazz-voicing-rhodes_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'jazz-voicing-rhodes_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-jazz-voicing-rhodes.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
