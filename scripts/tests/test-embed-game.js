'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../../assets/js/embed-game.js');

const BASE = 'https://arcadeverse-web.vercel.app/';

describe('size presets', () => {
  it('offers exactly three distinct sizes with a medium default', () => {
    assert.equal(E.SIZE_PRESETS.length, 3);
    assert.equal(new Set(E.SIZE_PRESETS.map(p => p.id)).size, 3);
    assert.ok(E.getSizePreset(E.DEFAULT_SIZE));
    assert.equal(E.getSizePreset('huge'), null);
  });
});

describe('buildEmbedUrl', () => {
  it('builds the /games/<id>/embed route', () => {
    assert.equal(E.buildEmbedUrl(BASE, 'acoustic-echo'), BASE + 'games/acoustic-echo/embed');
  });
  it('keeps a sub-path deployment', () => {
    assert.equal(E.buildEmbedUrl('https://x.github.io/ArcadeVerse/index.html', 'a_b'),
      'https://x.github.io/ArcadeVerse/games/a_b/embed');
  });
  it('rejects unsafe ids', () => {
    for (const bad of ['', '../x', 'a/b', 'a b', 'a"b', '<script>', null, undefined, 'x'.repeat(101)]) {
      assert.equal(E.buildEmbedUrl(BASE, bad), '', String(bad));
    }
  });
});

describe('buildEmbedSnippet', () => {
  it('uses the chosen preset dimensions', () => {
    for (const p of E.SIZE_PRESETS) {
      const s = E.buildEmbedSnippet({ baseUrl: BASE, gameId: 'snake', title: 'Snake', size: p.id });
      assert.ok(s.includes('width="' + p.width + '"'));
      assert.ok(s.includes('height="' + p.height + '"'));
      assert.ok(s.includes('src="' + BASE + 'games/snake/embed"'));
      assert.ok(s.startsWith('<iframe ') && s.endsWith('></iframe>'));
    }
  });
  it('defaults to medium', () => {
    const s = E.buildEmbedSnippet({ baseUrl: BASE, gameId: 'snake', title: 'Snake' });
    assert.ok(s.includes('width="640"'));
  });
  it('escapes the title so it cannot break out of the attribute', () => {
    const s = E.buildEmbedSnippet({ baseUrl: BASE, gameId: 'snake', title: '"><script>alert(1)</script>' });
    assert.ok(!s.includes('<script>'));
    assert.ok(s.includes('&quot;&gt;&lt;script&gt;'));
  });
  it('returns an empty string for a bad id or size', () => {
    assert.equal(E.buildEmbedSnippet({ baseUrl: BASE, gameId: '../x' }), '');
    assert.equal(E.buildEmbedSnippet({ baseUrl: BASE, gameId: 'snake', size: 'huge' }), '');
    assert.equal(E.buildEmbedSnippet(), '');
  });
});

describe('parseEmbedLocation and computeBasePath', () => {
  it('reads the id from the route', () => {
    assert.equal(E.parseEmbedLocation('/games/snake/embed', ''), 'snake');
    assert.equal(E.parseEmbedLocation('/games/snake/embed/', ''), 'snake');
    assert.equal(E.parseEmbedLocation('/ArcadeVerse/games/a_b/embed', ''), 'a_b');
  });
  it('falls back to ?game=', () => {
    assert.equal(E.parseEmbedLocation('/embed.html', '?game=snake'), 'snake');
    assert.equal(E.parseEmbedLocation('/embed.html', '?x=1&game=snake'), 'snake');
  });
  it('rejects bad or missing ids', () => {
    assert.equal(E.parseEmbedLocation('/embed.html', ''), '');
    assert.equal(E.parseEmbedLocation('/embed.html', '?game=..%2Fx'), '');
    assert.equal(E.parseEmbedLocation('/games/%E0%A4%A/embed', ''), '');
  });
  it('derives the site root', () => {
    assert.equal(E.computeBasePath('/games/snake/embed'), '/');
    assert.equal(E.computeBasePath('/ArcadeVerse/games/snake/embed'), '/ArcadeVerse/');
    assert.equal(E.computeBasePath('/embed.html'), '/');
    assert.equal(E.computeBasePath('/ArcadeVerse/embed.html'), '/ArcadeVerse/');
  });
});

describe('registry lookup and frame URL', () => {
  const reg = [{ id: 'snake', title: 'Snake', path: 'games/snake_x/index.html' }];
  it('finds a game by id', () => {
    assert.equal(E.findGame(reg, 'snake').title, 'Snake');
    assert.equal(E.findGame(reg, 'nope'), null);
    assert.equal(E.findGame(null, 'snake'), null);
  });
  it('adds the gameId namespace and refuses off-site paths', () => {
    assert.equal(E.buildGameFrameUrl(reg[0]), 'games/snake_x/index.html?gameId=snake');
    assert.equal(E.buildGameFrameUrl({ id: 'a', path: 'https://evil.example/x' }), '');
    assert.equal(E.buildGameFrameUrl({ id: 'a', path: '//evil.example/x' }), '');
    assert.equal(E.buildGameFrameUrl({ id: 'a', path: 'javascript:alert(1)' }), '');
    assert.equal(E.buildGameFrameUrl({ id: 'a', path: 'games/../../x' }), '');
    assert.equal(E.buildGameFrameUrl(null), '');
  });
});

describe('wiring', () => {
  const root = path.join(__dirname, '../..');
  it('rewrites /games/:id/embed to embed.html', () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    assert.ok(cfg.rewrites.some(r => r.source === '/games/:id/embed' && r.destination === '/embed.html'));
  });
  it('every registry game resolves to a real embed id', () => {
    const src = fs.readFileSync(path.join(root, 'assets/js/games-registry.js'), 'utf8');
    const reg = new Function(src + '; return GAMES_REGISTRY;')();
    assert.ok(reg.length > 0);
    const bad = reg.filter(g => !E.isValidGameId(g.id) || !E.buildGameFrameUrl(g));
    assert.deepEqual(bad.map(g => g.id), []);
  });
});
