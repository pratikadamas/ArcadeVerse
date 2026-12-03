/**
 * scripts/test-piano-roll-sequencer.js
 * Automated unit test for Multi-Track Piano Roll MIDI Sequencer
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const PianoRollSequencer = require('../assets/js/piano-roll-sequencer.js');

test('PianoRollSequencer: MIDI note to frequency conversion', () => {
  // A4 = 69 is exactly 440 Hz
  assert.equal(Math.round(PianoRollSequencer.midiToFreq(69)), 440);

  // A5 = 81 is exactly 880 Hz
  assert.equal(Math.round(PianoRollSequencer.midiToFreq(81)), 880);

  // C4 = 60 is approx 261.63 Hz
  const c4 = PianoRollSequencer.midiToFreq(60);
  assert.ok(Math.abs(c4 - 261.63) < 0.1);

  // Note names
  assert.equal(PianoRollSequencer.midiToNoteName(60), 'C4');
  assert.equal(PianoRollSequencer.midiToNoteName(69), 'A4');
  assert.equal(PianoRollSequencer.isBlackKey(61), true); // C#
  assert.equal(PianoRollSequencer.isBlackKey(60), false); // C
});

test('PianoRollSequencer: Grid quantization snapping', () => {
  assert.equal(PianoRollSequencer.quantizeStep(3.8, 1), 4);
  assert.equal(PianoRollSequencer.quantizeStep(2.3, 0.5), 2.5);
  assert.equal(PianoRollSequencer.quantizeStep(6.2, 2), 6);
});

test('PianoRollSequencer: Multi-track note placement and overlap handling', () => {
  const engine = new PianoRollSequencer.PianoRollEngine();
  assert.equal(engine.tracks.length, 4);

  // Add notes on Lead Track (id 0)
  engine.addNote(60, 0, 4, 0.9, 0);
  assert.equal(engine.tracks[0].notes.length, 1);

  // Adding another note at same pitch & start replaces/updates
  engine.addNote(60, 0, 2, 0.7, 0);
  assert.equal(engine.tracks[0].notes.length, 1);
  assert.equal(engine.tracks[0].notes[0].duration, 2);

  // Delete note
  const deleted = engine.deleteNote(60, 0, 0);
  assert.equal(deleted, true);
  assert.equal(engine.tracks[0].notes.length, 0);
});

test('PianoRollSequencer: JSON serialization round-trip', () => {
  const engine1 = new PianoRollSequencer.PianoRollEngine({ bpm: 135 });
  engine1.addNote(64, 4, 2, 0.8, 0);
  engine1.addNote(48, 0, 8, 0.95, 2);

  const exported = engine1.exportJSON();
  assert.ok(typeof exported === 'string');

  const engine2 = new PianoRollSequencer.PianoRollEngine();
  engine2.importJSON(exported);

  assert.equal(engine2.bpm, 135);
  assert.equal(engine2.tracks[0].notes.length, 1);
  assert.equal(engine2.tracks[0].notes[0].pitch, 64);
  assert.equal(engine2.tracks[2].notes.length, 1);
  assert.equal(engine2.tracks[2].notes[0].pitch, 48);
});
