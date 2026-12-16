const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cgl = require('../assets/js/copy-game-link.js');

test('URL parameter encoding and sanitization of game IDs', () => {
  assert.equal(cgl.sanitizeGameId('  neon-snake_01!@#  '), 'neon-snake_01');
  assert.equal(cgl.sanitizeGameId('***'), '');

  const url = cgl.buildShareUrl('https://arcadeverse.example.com/index.html?foo=1#top', '  cyber-pong_2 ');
  assert.equal(url, 'https://arcadeverse.example.com/index.html?game=cyber-pong_2');
  assert.equal(cgl.buildShareUrl('https://arcadeverse.example.com/', '   '), null);
});

test('copyShareLink uses clipboard API when available', async () => {
  let copiedText = null;
  const res = await cgl.copyShareLink('retro-dash', {
    baseUrl: 'https://arcadeverse.example.com/',
    navigator: {
      clipboard: {
        writeText: async (txt) => { copiedText = txt; }
      }
    }
  });
  assert.equal(res.ok, true);
  assert.equal(copiedText, 'https://arcadeverse.example.com/?game=retro-dash');
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/copy-game-link.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/copy-game-link.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
