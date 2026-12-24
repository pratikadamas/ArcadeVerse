const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ctp = require('../../assets/standalone/js/controls-tooltip-pill.js');

test('concise control summary formatting from raw tag arrays', () => {
  assert.equal(
    ctp.formatControlSummary({ controls: ['arrows', 'SPACE', 'arrows'], tags: ['touch'] }),
    'Arrows / Space / Touch'
  );
  assert.equal(ctp.formatControlSummary({ tags: ['puzzle', 'arcade'] }), 'Keyboard');
});

test('XSS-safe plain-text escaping', () => {
  const escaped = ctp.escapeText('<img src=x onerror=alert(1)>');
  assert.equal(escaped.includes('<img'), false);
  assert.equal(escaped, '&lt;img src=x onerror=alert(1)&gt;');
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/controls-tooltip-pill.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../features/controls-tooltip-pill_pratikadamas/feature.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
