/**
 * Unified Data-Driven Issue & CSS Regression Test Suite
 * Consolidates 219 standalone issue/CSS/HiDPI boilerplate test scripts into
 * a single deterministic runner backed by scripts/tests/issue-regressions.json.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const MANIFEST_PATH = path.join(__dirname, 'issue-regressions.json');
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const EXTERNAL_CDN_RE = /https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/i;

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function stripLineComments(src) {
  return src
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

function countBraces(src) {
  let open = 0;
  let close = 0;
  for (let i = 0; i < src.length; i += 1) {
    if (src[i] === '{') open += 1;
    else if (src[i] === '}') close += 1;
  }
  return { open, close, delta: open - close };
}

function hasUnresolvedConflict(text) {
  return /^<{7}\s|^>{7}\s|^={7}$/m.test(text);
}

function hasBalancedParens(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str[i] === '(') depth += 1;
    else if (str[i] === ')') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

describe('Consolidated Issue & Hygiene Regressions', () => {
  it('verifies issue-regressions.json manifest integrity and unique IDs', () => {
    assert.ok(Array.isArray(manifest.entries) && manifest.entries.length > 0);
    assert.equal(manifest.count, manifest.entries.length);
    assert.ok(fs.existsSync(path.join(REPO_ROOT, 'package.json')));
    const ids = new Set(manifest.entries.map((e) => e.id));
    assert.equal(ids.size, manifest.entries.length, 'Duplicate entry IDs in issue-regressions.json');
    assert.deepEqual(countBraces('.a { color: red; }'), { open: 1, close: 1, delta: 0 });
    assert.equal(hasBalancedParens('calc(100% - 1rem)'), true);
    assert.equal(hasBalancedParens('calc(100% - 1rem'), false);
  });

  for (const entry of manifest.entries) {
    it(`${entry.id} (Issue #${entry.issue}, ${entry.family})`, () => {
      assert.ok(Array.isArray(entry.targetFiles), `${entry.id}: invalid targetFiles`);
      if (entry.allowEmptyTargets && entry.targetFiles.length === 0) {
        const pkg = JSON.parse(readRepoFile('package.json'));
        assert.ok(pkg && typeof pkg.scripts === 'object');
        return;
      }

      assert.ok(entry.targetFiles.length >= 1, `${entry.id}: empty targetFiles`);
      assert.equal(new Set(entry.targetFiles).size, entry.targetFiles.length, `${entry.id}: duplicate targetFiles`);
      assert.ok(!entry.targetFiles.includes('assets/js/games-registry.js'), `${entry.id}: must not touch games-registry.js`);

      const contents = entry.targetFiles.map((relPath) => {
        const fullPath = path.join(REPO_ROOT, relPath);
        assert.ok(fs.existsSync(fullPath), `${entry.id}: missing target file ${relPath}`);
        assert.ok(fs.statSync(fullPath).size > 0, `${entry.id}: empty target file ${relPath}`);
        const text = readRepoFile(relPath);
        assert.ok(!text.includes('\u0000'), `${entry.id}: null byte in ${relPath}`);
        assert.ok(!hasUnresolvedConflict(text), `${entry.id}: git conflict marker in ${relPath}`);

        if (relPath.endsWith('.css')) {
          const stats = countBraces(stripCssComments(text));
          assert.equal(stats.delta, 0, `${entry.id}: unbalanced CSS braces in ${relPath}`);
        } else if (relPath.endsWith('.js') && entry.checkNoDebugger) {
          assert.ok(!/\bdebugger\b/.test(stripLineComments(text)), `${entry.id}: debugger found in ${relPath}`);
        }

        if (entry.checkNoCdn && !relPath.endsWith('.html')) {
          assert.ok(!EXTERNAL_CDN_RE.test(text), `${entry.id}: external CDN in ${relPath}`);
        }
        return text;
      });

      const combined = contents.join('\n');

      if (entry.family === 'hidpi') {
        const gameJs = contents[0];
        const gameDir = path.dirname(path.join(REPO_ROOT, entry.targetFiles[0]));
        assert.equal(fs.readdirSync(gameDir).length, 4, `${entry.id}: expected 4 files in game folder`);
        for (const token of ['devicePixelRatio', 'setTransform', `Issue #${entry.issue}`, 'AV_RESIZE', 'ARCADEVERSE_TEARDOWN', 'requestAnimationFrame', 'passive: true']) {
          assert.ok(gameJs.includes(token), `${entry.id}: missing HiDPI token ${token}`);
        }
        return;
      }

      if (entry.family === 'special') {
        for (const s of entry.mustInclude || []) {
          assert.ok(combined.includes(s), `${entry.id}: missing required string ${s}`);
        }
        for (const s of entry.mustNotInclude || []) {
          assert.ok(!combined.includes(s), `${entry.id}: forbidden string ${s} found`);
        }
        for (const text of contents) {
          for (const s of entry.perFileMustInclude || []) {
            assert.ok(text.includes(s), `${entry.id}: missing per-file string ${s}`);
          }
          for (const rx of entry.mustNotMatchRegex || []) {
            assert.ok(!new RegExp(rx, 'i').test(text), `${entry.id}: forbidden regex ${rx}`);
          }
        }
        if (entry.noDocumentWrite) {
          assert.ok(!/document\.write\s*\(/i.test(combined.replace(/\/\*[\s\S]*?\*\//g, '')));
        }
        if (entry.uniqueHeadStylesheets) {
          const head = combined.split('</head>')[0] || '';
          const hrefs = [...head.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/gi)].map((m) => m[1]);
          assert.equal(new Set(hrefs).size, hrefs.length, `${entry.id}: duplicate stylesheet links`);
        }
        for (const rc of entry.exactRegexCounts || []) {
          const matches = combined.match(new RegExp(rc.pattern, 'g')) || [];
          assert.equal(matches.length, rc.count, `${entry.id}: expected ${rc.count} matches for ${rc.pattern}`);
        }
        return;
      }

      if (entry.requireIssueMarker) {
        assert.ok(combined.includes(`Issue #${entry.issue}`), `${entry.id}: missing Issue #${entry.issue} marker`);
      }

      for (const snippet of entry.expectedSnippets || []) {
        assert.ok(!EXTERNAL_CDN_RE.test(snippet), `${entry.id}: CDN in snippet`);
        assert.ok(!EMOJI_RE.test(snippet), `${entry.id}: emoji in snippet`);
        assert.ok(combined.includes(snippet), `${entry.id}: expected snippet missing: ${snippet}`);
      }
    });
  }
});

describe('Core Favorites & Card Controls Regressions', () => {
  function bootAppInVm(relScriptPath, initialFavorites) {
    const html = readRepoFile('index.html');
    const allIds = [...new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))];
    function makeClassList() {
      const set = new Set();
      return {
        add: (...cls) => cls.forEach((c) => set.add(c)),
        remove: (...cls) => cls.forEach((c) => set.delete(c)),
        toggle: (c, force) => {
          const next = force === undefined ? !set.has(c) : Boolean(force);
          if (next) set.add(c);
          else set.delete(c);
          return next;
        },
        contains: (c) => set.has(c),
        toString: () => Array.from(set).join(' ')
      };
    }
    function makeEl(tag, id) {
      const listeners = new Map();
      const attrs = new Map();
      if (id) attrs.set('id', id);
      let rawHtml = '';
      const virtualKids = new Map();
      const el = {
        tagName: String(tag || 'div').toUpperCase(),
        id: id || '',
        style: { setProperty: () => {}, removeProperty: () => {} },
        dataset: {},
        children: [],
        parentNode: null,
        get innerHTML() { return rawHtml; },
        set innerHTML(v) {
          rawHtml = String(v);
          virtualKids.clear();
          const favM = rawHtml.match(/class="btn-card-favorite\s*([^"]*)"[^>]*data-id="([^"]+)"[^>]*aria-pressed="([^"]+)"/);
          if (favM) {
            const b = makeEl('button');
            favM[1].split(/\s+/).filter(Boolean).forEach((c) => b.classList.add(c));
            b.classList.add('btn-card-favorite');
            b.setAttribute('data-id', favM[2]);
            b.setAttribute('aria-pressed', favM[3]);
            virtualKids.set('.btn-card-favorite', b);
          }
          if (rawHtml.includes('btn-play-trigger')) {
            const p = makeEl('button');
            p.classList.add('btn-play-trigger');
            virtualKids.set('.btn-play-trigger', p);
          }
        },
        textContent: '',
        value: '',
        hidden: false,
        classList: makeClassList(),
        setAttribute: (k, v) => { attrs.set(k, String(v)); },
        getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
        hasAttribute: (k) => attrs.has(k),
        removeAttribute: (k) => attrs.delete(k),
        addEventListener: (t, fn) => {
          if (!listeners.has(t)) listeners.set(t, []);
          listeners.get(t).push(fn);
        },
        removeEventListener: () => {},
        dispatchEvent: (ev) => {
          (listeners.get(ev.type) || []).forEach((fn) => fn(ev));
          return true;
        },
        click: () => el.dispatchEvent({ type: 'click', preventDefault: () => {}, stopPropagation: () => {}, target: el }),
        appendChild: (ch) => { ch.parentNode = el; el.children.push(ch); return ch; },
        removeChild: (ch) => { const idx = el.children.indexOf(ch); if (idx >= 0) el.children.splice(idx, 1); ch.parentNode = null; return ch; },
        insertAdjacentHTML: () => {},
        remove: () => { if (el.parentNode) el.parentNode.removeChild(el); },
        focus: () => {},
        contains: () => false,
        closest: () => null,
        querySelector: (sel) => virtualKids.get(sel) || null,
        querySelectorAll: (sel) => {
          if (sel === '.btn-card-favorite') return el.children.map((c) => c.querySelector('.btn-card-favorite')).filter(Boolean);
          if (sel === '.game-card') return el.children;
          return [];
        },
        getBoundingClientRect: () => ({ width: 1200, height: 800, top: 0, left: 0, right: 1200, bottom: 800 }),
        getContext: () => ({
          clearRect: () => {}, fillRect: () => {}, beginPath: () => {}, arc: () => {}, fill: () => {},
          stroke: () => {}, moveTo: () => {}, lineTo: () => {}, closePath: () => {},
          createRadialGradient: () => ({ addColorStop: () => {} }),
          createLinearGradient: () => ({ addColorStop: () => {} }),
          save: () => {}, restore: () => {}, translate: () => {}, rotate: () => {}, scale: () => {}
        }),
        clientWidth: 1200,
        clientHeight: 800,
        offsetWidth: 300,
        offsetHeight: 300
      };
      return el;
    }

    const byId = new Map(allIds.map((id) => [id, makeEl('div', id)]));
    const gridEl = byId.get('games-grid');
    const docListeners = new Map();
    const winListeners = new Map();
    const store = new Map();
    if (initialFavorites) {
      store.set('arcadeverse_favorite_games', JSON.stringify(initialFavorites));
    }
    const localStorageMock = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
      key: (i) => Array.from(store.keys())[i] || null,
      get length() { return store.size; }
    };
    const ctx = {
      console: { log: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      setTimeout,
      clearTimeout,
      setInterval: () => 0,
      clearInterval: () => {},
      requestAnimationFrame: () => 0,
      cancelAnimationFrame: () => {},
      MutationObserver: function () { return { observe: () => {}, disconnect: () => {} }; },
      IntersectionObserver: function () { return { observe: () => {}, disconnect: () => {} }; },
      innerWidth: 1280,
      innerHeight: 800,
      devicePixelRatio: 1,
      URL,
      URLSearchParams,
      CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
      Event: function (type) { this.type = type; },
      GAMES_REGISTRY: [
        { id: 'snake-classic', title: 'Snake', category: 'Arcade', description: 'Snake game', path: 'games/snake/index.html', tags: ['arcade'] },
        { id: 'tetris-neon', title: 'Tetris', category: 'Puzzle', description: 'Blocks', path: 'games/tetris/index.html', tags: ['puzzle'] }
      ],
      localStorage: localStorageMock,
      navigator: { onLine: true, maxTouchPoints: 0, userAgent: 'node' },
      document: {
        readyState: 'complete',
        baseURI: 'https://example.com/',
        currentScript: { src: 'https://example.com/' + relScriptPath },
        documentElement: makeEl('html'),
        body: makeEl('body'),
        head: makeEl('head'),
        getElementById: (id) => byId.get(id) || null,
        querySelector: () => null,
        querySelectorAll: (sel) => (sel === '.btn-card-favorite' ? gridEl.querySelectorAll('.btn-card-favorite') : []),
        createElement: (t) => makeEl(t),
        createTextNode: (t) => ({ nodeType: 3, textContent: t }),
        addEventListener: (t, fn) => {
          if (!docListeners.has(t)) docListeners.set(t, []);
          docListeners.get(t).push(fn);
        },
        dispatchEvent: (ev) => (docListeners.get(ev.type) || []).forEach((fn) => fn(ev))
      },
      location: { href: 'https://example.com/', origin: 'https://example.com', pathname: '/', search: '', hash: '' },
      history: { replaceState: () => {}, pushState: () => {} },
      matchMedia: () => ({ matches: false, addEventListener: () => {} })
    };
    ctx.window = ctx;
    ctx.self = ctx;
    ctx.window.addEventListener = (t, fn) => {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    };
    ctx.window.dispatchEvent = (ev) => (winListeners.get(ev.type) || []).forEach((fn) => fn(ev));
    ctx.window.GAMES_REGISTRY = ctx.GAMES_REGISTRY;

    vm.createContext(ctx);
    vm.runInContext(readRepoFile(relScriptPath), ctx);
    (docListeners.get('DOMContentLoaded') || []).forEach((fn) => fn());
    return { ctx, byId, gridEl, store };
  }

  for (const relPath of ['assets/js/app.js']) {
    it(`supports adding, persisting, and unfavoriting games via card heart buttons in ${relPath}`, () => {
      const { ctx, byId, gridEl, store } = bootAppInVm(relPath, ['tetris-neon']);
      assert.equal(typeof ctx.window.ArcadeStorageResilience.safeGetItem, 'function');
      assert.deepEqual(JSON.parse(ctx.window.ArcadeStorageResilience.safeGetItem('av_favorites')), ['tetris-neon']);

      const snakeCard = gridEl.children.find((c) => c.getAttribute('data-game-id') === 'snake-classic');
      const snakeFavBtn = snakeCard.querySelector('.btn-card-favorite');
      assert.equal(snakeFavBtn.classList.contains('favorited'), false);

      snakeFavBtn.click();
      assert.equal(snakeFavBtn.classList.contains('favorited'), true);
      assert.equal(snakeFavBtn.getAttribute('aria-pressed'), 'true');
      assert.equal(ctx.window.ArcadeFavorites.count(), 2);
      assert.equal(byId.get('favorites-count-badge').textContent, 2);

      snakeFavBtn.click();
      assert.equal(snakeFavBtn.classList.contains('favorited'), false);
      assert.equal(snakeFavBtn.getAttribute('aria-pressed'), 'false');
      assert.equal(ctx.window.ArcadeFavorites.isFavorite('snake-classic'), false);
      assert.equal(ctx.window.ArcadeFavorites.isFavorite('tetris-neon'), true);
      assert.equal(ctx.window.ArcadeFavorites.count(), 1);
      assert.equal(byId.get('favorites-count-badge').textContent, 1);

      const tetrisCard = gridEl.children.find((c) => c.getAttribute('data-game-id') === 'tetris-neon');
      tetrisCard.querySelector('.btn-card-favorite').click();
      assert.equal(ctx.window.ArcadeFavorites.count(), 0);
      assert.deepEqual(JSON.parse(store.get('av_favorites')), []);

      store.set('av_favorites', JSON.stringify(['tetris-neon']));
      ctx.window.dispatchEvent(new ctx.CustomEvent('arcadeverse:storage-restored', { detail: {} }));
      assert.equal(ctx.window.ArcadeFavorites.count(), 1);
    });
  }

  it('prevents unflipped card back face interception and styles card compare overlay cleanly', () => {
    const flipCss = readRepoFile('assets/css/card-flip-manual.css');
    const styleCss = readRepoFile('assets/css/style.css');
    assert.ok(flipCss.includes('.game-card:not(.is-flipped) .game-card-back'));
    assert.ok(flipCss.includes('pointer-events: none;'));
    assert.ok(styleCss.includes('.card-options-top'));
    assert.ok(styleCss.includes('.game-compare-label'));
    assert.ok(styleCss.includes('.game-compare-drawer.visible'));
  });
});

describe('Footer & Cross-Page Navigation Regressions', () => {
  const ROOT_HTML_PAGES = [
    'index.html',
    'leaderboard.html',
    'docs.html',
    'faqs.html',
    'contributing.html',
    'code-of-conduct.html',
    'privacy.html',
    'terms.html',
    '404.html'
  ];

  it('gives every root page a complete footer whose internal links point to local HTML pages', () => {
    for (const page of ROOT_HTML_PAGES) {
      const html = readRepoFile(page);
      const footerMatch = html.match(/<footer\s+class="footer"[\s\S]*?<\/footer>/i);
      assert.ok(footerMatch, `${page}: missing <footer class="footer">`);
      const footerHtml = footerMatch[0];

      assert.ok(footerHtml.includes('<div class="footer-bottom-links">'), `${page}: missing .footer-bottom-links`);
      assert.ok(footerHtml.includes('id="footer-synth-studio-btn"'), `${page}: missing #footer-synth-studio-btn`);
      assert.ok(footerHtml.includes('href="index.html?open=synth-studio"'), `${page}: #footer-synth-studio-btn must link to index.html?open=synth-studio`);
      assert.ok(footerHtml.includes('id="footer-storage-manager-btn"'), `${page}: missing #footer-storage-manager-btn`);
      assert.ok(footerHtml.includes('href="contributing.html"'), `${page}: missing local contributing.html link`);
      assert.ok(footerHtml.includes('href="code-of-conduct.html"'), `${page}: missing local code-of-conduct.html link`);
      assert.ok(!/href="[^"]*\/(CONTRIBUTING|CODE_OF_CONDUCT)\.md"/i.test(footerHtml), `${page}: external Markdown doc link found in footer`);
      assert.ok(!/href="#"/i.test(footerHtml), `${page}: dead href="#" found in footer`);

      const hrefMatches = [...footerHtml.matchAll(/href="([^"]+)"/gi)].map((m) => m[1]);
      for (const href of hrefMatches) {
        if (/^https?:\/\//i.test(href)) continue;
        const cleanFile = href.split(/[?#]/)[0];
        assert.ok(cleanFile && fs.existsSync(path.join(REPO_ROOT, cleanFile)), `${page}: broken internal footer target "${href}"`);
      }
    }
  });

  it('clears mobile dock overlap over footers and wires footer action & hub transitions cleanly', () => {
    const mobileDockCss = readRepoFile('assets/css/mobile-dock.css');
    const styleCss = readRepoFile('assets/css/style.css');
    const pagesCss = readRepoFile('assets/css/pages.css');
    const navbarJs = readRepoFile('assets/js/navbar.js');
    const crtJs = readRepoFile('features/crt-page-transitions_pratikadamas/feature.js');
    const swJs = readRepoFile('sw.js');

    assert.ok(mobileDockCss.includes('padding-bottom: calc(6.75rem + env(safe-area-inset-bottom, 0px));'));
    assert.ok(styleCss.includes('padding: 3rem 1rem calc(6.75rem + env(safe-area-inset-bottom, 0px));'));
    assert.ok(pagesCss.includes('.docs-content-pane .footer'));

    for (const js of [navbarJs]) {
      assert.ok(js.includes('footer-synth-studio-btn'));
      assert.ok(js.includes('footer-storage-manager-btn'));
      assert.ok(js.includes("'code-of-conduct.html'"));
      assert.ok(js.includes('pagehide'));
    }

    assert.ok(crtJs.includes("'code-of-conduct.html'"));
    assert.ok(crtJs.includes("'404.html'"));
    assert.ok(crtJs.includes('normalizeHubPage'));
    assert.ok(crtJs.includes("link.id === 'footer-synth-studio-btn'"));

    for (const page of ROOT_HTML_PAGES) {
      assert.ok(swJs.includes(`'./${page}'`), `sw.js SHELL_ASSETS missing ./${page}`);
    }
  });
});
