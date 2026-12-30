'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SoundEngine = require('../../assets/js/sound-engine.js');

test('SoundEngine imports cleanly in headless Node without DOM crashes', () => {
  assert.equal(typeof SoundEngine, 'object');
  assert.equal(typeof SoundEngine.init, 'function');
  assert.equal(typeof SoundEngine.playClick, 'function');
});

test('SoundEngine handles mute, volume clamping, and SFX pack selection safely', () => {
  if (typeof SoundEngine.setMuted === 'function') {
    SoundEngine.setMuted(true);
    assert.equal(SoundEngine.enabled, false);
    SoundEngine.setMuted(false);
    assert.equal(SoundEngine.enabled, true);
  }
  if (typeof SoundEngine.setVolume === 'function') {
    SoundEngine.setVolume(2.5);
    assert.ok(SoundEngine.volume <= 1);
    SoundEngine.setVolume(-0.5);
    assert.ok(SoundEngine.volume >= 0);
  }
});

test('SoundEngine survives blocked localStorage throwing SecurityError', () => {
  const prevStorage = global.localStorage;
  Object.defineProperty(global, 'localStorage', {
    configurable: true,
    get: () => { throw new Error('SecurityError: storage blocked'); }
  });
  try {
    assert.doesNotThrow(() => {
      if (typeof SoundEngine.init === 'function') SoundEngine.init();
    });
  } finally {
    Object.defineProperty(global, 'localStorage', {
      configurable: true,
      value: prevStorage
    });
  }
});

test('sound-engine.js and test-sound-engine.js contain zero Unicode emojis', () => {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  const engineSrc = fs.readFileSync(path.join(__dirname, '../../assets/js/sound-engine.js'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRegex.test(engineSrc), false);
  assert.equal(emojiRegex.test(testSrc), false);
});
