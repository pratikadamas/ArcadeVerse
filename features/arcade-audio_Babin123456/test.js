'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ArcadeAudio = require('./feature.js');

test('arcade-audio imports cleanly in headless Node and exports full API', () => {
  assert.equal(typeof ArcadeAudio, 'object');
  assert.equal(typeof ArcadeAudio.init, 'function');
  assert.equal(typeof ArcadeAudio.setVolume, 'function');
  assert.equal(typeof ArcadeAudio.setMuted, 'function');
  assert.equal(typeof ArcadeAudio.setPreset, 'function');
  assert.equal(typeof ArcadeAudio.playJump, 'function');
  assert.equal(typeof ArcadeAudio.stopBGM, 'function');
});

test('ArcadeAudio handles mute, volume, presets, and headless SFX calls without AudioContext', () => {
  assert.doesNotThrow(() => {
    ArcadeAudio.setMuted(true);
    ArcadeAudio.setMuted(false);
    ArcadeAudio.setVolume(0.75);
    ArcadeAudio.setPreset('retro');
    ArcadeAudio.playJump();
    ArcadeAudio.playLaser();
    ArcadeAudio.stopBGM();
  });
});

test('ArcadeAudio survives blocked localStorage throwing SecurityError', () => {
  const prevStorage = global.localStorage;
  Object.defineProperty(global, 'localStorage', {
    configurable: true,
    get: () => { throw new Error('SecurityError: storage blocked'); }
  });
  try {
    assert.doesNotThrow(() => {
      ArcadeAudio.setMuted(false);
    });
  } finally {
    Object.defineProperty(global, 'localStorage', {
      configurable: true,
      value: prevStorage
    });
  }
});

test('Feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'test.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
