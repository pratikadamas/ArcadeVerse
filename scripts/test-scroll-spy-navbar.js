const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const spy = require('../assets/js/scroll-spy-navbar.js');

test('computeActiveSectionId selects the deepest section above scroll + offset', () => {
  const sections = [
    { id: 'hero', top: 0 },
    { id: 'catalog', top: 420 },
    { id: 'leaderboard', top: 1200 }
  ];
  assert.equal(spy.computeActiveSectionId(sections, 0, 100), 'hero');
  assert.equal(spy.computeActiveSectionId(sections, 350, 100), 'catalog');
  assert.equal(spy.computeActiveSectionId(sections, 1150, 100), 'leaderboard');
  assert.equal(spy.computeActiveSectionId([], 0, 100), null);
});

test('applyActiveNavState toggles is-active and aria-current accurately', () => {
  const mkLink = (href) => {
    const cls = new Set();
    const attrs = { href };
    return {
      getAttribute: (k) => attrs[k] || null,
      setAttribute: (k, v) => { attrs[k] = v; },
      removeAttribute: (k) => { delete attrs[k]; },
      classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) },
      _attrs: attrs,
      _cls: cls
    };
  };
  const links = [mkLink('#hero'), mkLink('#catalog')];
  assert.equal(spy.applyActiveNavState(links, 'catalog'), 1);
  assert.equal(links[0]._attrs['aria-current'], undefined);
  assert.equal(links[1]._attrs['aria-current'], 'page');
  assert.equal(links[1]._cls.has('is-active'), true);
});

test('zero Unicode emojis across scroll-spy-navbar files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/scroll-spy-navbar.js', '../assets/css/scroll-spy-navbar.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
