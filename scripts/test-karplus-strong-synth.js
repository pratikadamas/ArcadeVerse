const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Karplus-Strong synth CSS and JS files exist', (t) => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'karplus-strong-synth.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'karplus-strong-synth.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.ks-studio'), 'Contains studio container style');
  assert.ok(css.includes('.karplus-string-wire'), 'Contains string wire style');
});

test('KarplusStrongSynth legacy class calculates delay length and scale intervals', (t) => {
  const { KarplusStrongSynth } = require('../assets/js/karplus-strong-synth.js');
  const synth = new KarplusStrongSynth({ scale: 'pentatonic' });

  // A4 = 440 Hz at 44100 Hz sample rate should be ~100 samples
  const samples440 = KarplusStrongSynth.calculateDelaySamples(44100, 440);
  assert.strictEqual(samples440, 100);

  const freqs = synth.getFrequencies();
  assert.strictEqual(freqs.length, 6);
  assert.strictEqual(Math.round(freqs[0]), 262); // C4

  // Headless safe execution
  const res = synth.pluckString(0);
  assert.strictEqual(typeof res, 'boolean');
});

test('KarplusStrongString physical modeling delay line period and energy decay', (t) => {
  const { KarplusStrongString } = require('../assets/js/karplus-strong-synth.js');
  
  // 440 Hz at 44100 Hz -> buffer size ~100 samples
  const str = new KarplusStrongString(440, 44100, { damping: 0.5, decay: 0.99 });
  assert.strictEqual(str.bufferSize, 100);
  assert.ok(str.period >= 100 && str.period <= 101);

  // Pluck and verify initial energy is positive
  str.pluck(1.0);
  assert.ok(str.isActive);
  const initialEnergy = str.getEnergy();
  assert.ok(initialEnergy > 0, 'Plucked string must possess non-zero energy');

  // Run 1000 samples of synthesis
  let prevEnergy = initialEnergy;
  for (let step = 0; step < 5; step++) {
    for (let i = 0; i < 200; i++) {
      str.tick();
    }
    const currentEnergy = str.getEnergy();
    // Energy decay must be monotonically non-increasing over macro blocks
    assert.ok(currentEnergy <= prevEnergy + 1e-4, 'String energy must decay monotonically');
    prevEnergy = currentEnergy;
  }
});

test('Damping filter stability and frequency retuning', (t) => {
  const { KarplusStrongString } = require('../assets/js/karplus-strong-synth.js');
  const str = new KarplusStrongString(220, 44100);
  str.pluck(0.8);

  // Run 500 samples, verify output is bounded between [-1.5, 1.5]
  for (let i = 0; i < 500; i++) {
    const s = str.tick();
    assert.ok(!isNaN(s), 'Synthesized sample must be a finite number');
    assert.ok(Math.abs(s) <= 1.5, 'Feedback loop must remain stable');
  }

  // Retune frequency
  str.setFrequency(880);
  assert.strictEqual(str.bufferSize, 50);
});
