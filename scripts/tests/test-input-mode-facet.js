const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const imf = require('../../assets/standalone/js/input-mode-facet.js');

test('case-insensitive tag normalization', () => {
  const game = { title: 'Test', controls: ['KEYBOARD', '  Mouse '], tags: ['TOUCH'] };
  const modes = imf.extractControlModes(game);
  assert.deepEqual(modes.sort(), ['keyboard', 'mouse', 'touch']);
});

test('deterministic multi-facet intersection filtering (AND across control + search)', () => {
  const games = [
    { title: 'Neon Snake', category: 'Arcade', controls: ['keyboard'] },
    { title: 'Neon Puzzle', category: 'Puzzle', controls: ['mouse', 'touch'] },
    { title: 'Cyber Chess', category: 'Strategy', controls: ['mouse', 'keyboard'] }
  ];

  const mouseAndKeyboard = imf.filterByFacets(games, { modes: ['Mouse', 'KEYBOARD'] });
  assert.equal(mouseAndKeyboard.length, 1);
  assert.equal(mouseAndKeyboard[0].title, 'Cyber Chess');

  const neonMouse = imf.filterByFacets(games, { modes: ['mouse'], query: 'neon' });
  assert.equal(neonMouse.length, 1);
  assert.equal(neonMouse[0].title, 'Neon Puzzle');
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/input-mode-facet.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../features/input-mode-facet_pratikadamas/feature.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
