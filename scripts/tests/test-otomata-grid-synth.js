'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var otm = require('../../features/otomata-grid-synth_pratikadamas/feature.js');

test('Simultaneous multi-cell collision rotates each cell 90 degrees clockwise', function () {
  // Cell A at (2, 3) moving East -> (3, 3)
  // Cell B at (3, 2) moving South -> (3, 3)
  var res = otm.stepGrid(
    [
      { x: 2, y: 3, dir: 'E' },
      { x: 3, y: 2, dir: 'S' }
    ],
    8
  );

  assert.equal(res.triggers.length, 0);
  assert.deepEqual(res.cells, [
    { x: 3, y: 3, dir: 'S' }, // E -> S (CW)
    { x: 3, y: 3, dir: 'W' }  // S -> W (CW)
  ]);
});

test('Boundary bounce reversals and note trigger event generation', function () {
  var res = otm.stepGrid(
    [
      { x: 1, y: 4, dir: 'W' },
      { x: 6, y: 2, dir: 'E' }
    ],
    8
  );

  assert.equal(res.triggers.length, 2);
  assert.equal(res.triggers[0].edge, 'W');
  assert.equal(res.triggers[0].noteIndex, 4);
  assert.equal(res.cells[0].dir, 'E');

  assert.equal(res.triggers[1].edge, 'E');
  assert.equal(res.triggers[1].noteIndex, 2);
  assert.equal(res.cells[1].dir, 'W');
});

test('Scale-degree MIDI-to-Hz tuning accuracy', function () {
  // C3 (48) Major Pentatonic: [48, 50, 52, 55, 57, 60]
  assert.equal(otm.scaleDegreeToMidi(48, 'majorPent', 0), 48);
  assert.equal(otm.scaleDegreeToMidi(48, 'majorPent', 4), 57);
  assert.equal(otm.scaleDegreeToMidi(48, 'majorPent', 5), 60);
  assert.ok(Math.abs(otm.midiToFreq(69) - 440) < 1e-9);
});

test('Pattern JSON serialization round-trip', function () {
  var cfg = {
    gridSize: 10,
    scale: 'hirajoshi',
    rootMidi: 50,
    bpm: 136,
    cells: [
      { x: 1, y: 2, dir: 'N' },
      { x: 8, y: 7, dir: 'W' }
    ]
  };
  var json = otm.serializePattern(cfg);
  var restored = otm.deserializePattern(json);
  assert.deepEqual(restored, cfg);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'otomata-grid-synth_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'otomata-grid-synth_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-otomata-grid-synth.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
