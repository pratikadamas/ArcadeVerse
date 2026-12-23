/**
 * ArcadeVerse - "Embed this game" button and shareable iframe snippet (#1040)
 *
 * Adds an Embed button to every catalog game card. The button opens a small
 * popover with a ready-to-paste <iframe> snippet, a three-way size preset
 * selector and a one-click Copy button. The snippet points at the slim
 * /games/<id>/embed route (embed.html), which renders only the game canvas
 * without the hub navbar, footer or modals.
 *
 * Pure helpers (buildEmbedSnippet, parseEmbedLocation, ...) are exported for
 * node --test. Vanilla JS, no external libraries, no emojis.
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ArcadeEmbed = api;
    if (root.document) {
      var start = function () { api.init(); };
      if (root.document.readyState === 'loading') {
        root.document.addEventListener('DOMContentLoaded', start);
      } else {
        start();
      }
    }
  }
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';

  var SIZE_PRESETS = [
    { id: 'small', label: 'Small', width: 480, height: 360 },
    { id: 'medium', label: 'Medium', width: 640, height: 480 },
    { id: 'large', label: 'Large', width: 960, height: 720 }
  ];
  var DEFAULT_SIZE = 'medium';
  var ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
  var EMBED_PATH = /(^|\/)games\/([^\/?#]+)\/embed\/?$/;
  var SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups';

  function isValidGameId(id) {
    return typeof id === 'string' && ID_PATTERN.test(id);
  }

  function getSizePreset(sizeId) {
    for (var i = 0; i < SIZE_PRESETS.length; i++) {
      if (SIZE_PRESETS[i].id === sizeId) return SIZE_PRESETS[i];
    }
    return null;
  }

  function escapeAttr(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /** Absolute URL of the slim embed route for a game, or '' for a bad id. */
  function buildEmbedUrl(baseUrl, gameId) {
    if (!isValidGameId(gameId)) return '';
    try {
      return new URL('games/' + encodeURIComponent(gameId) + '/embed', baseUrl).href;
    } catch (e) {
      return '';
    }
  }

  /** Pre-formatted iframe snippet for a game at a size preset ('' on bad input). */
  function buildEmbedSnippet(opts) {
    var o = opts || {};
    var preset = getSizePreset(o.size || DEFAULT_SIZE);
    var url = buildEmbedUrl(o.baseUrl, o.gameId);
    if (!preset || !url) return '';
    var title = (o.title ? String(o.title) : 'ArcadeVerse game') + ' - ArcadeVerse';
    return '<iframe src="' + escapeAttr(url) + '"' +
      ' width="' + preset.width + '" height="' + preset.height + '"' +
      ' title="' + escapeAttr(title) + '"' +
      ' style="border:0;max-width:100%"' +
      ' loading="lazy" allowfullscreen' +
      ' allow="fullscreen; gamepad; autoplay"></iframe>';
  }

  /** Game id from /games/<id>/embed (preferred) or ?game=<id>; '' if none. */
  function parseEmbedLocation(pathname, search) {
    var m = EMBED_PATH.exec(pathname || '');
    var id = '';
    if (m) {
      try { id = decodeURIComponent(m[2]); } catch (e) { id = ''; }
    } else {
      var q = /[?&]game=([^&#]*)/.exec(search || '');
      if (q) {
        try { id = decodeURIComponent(q[1]); } catch (e) { id = ''; }
      }
    }
    return isValidGameId(id) ? id : '';
  }

  /** Directory prefix that the site is served from, so relative assets resolve. */
  function computeBasePath(pathname) {
    var p = String(pathname || '/');
    var m = EMBED_PATH.exec(p);
    if (m) return p.slice(0, m.index + m[1].length) || '/';
    return p.replace(/[^\/]*$/, '') || '/';
  }

  function findGame(registry, gameId) {
    if (!Array.isArray(registry) || !isValidGameId(gameId)) return null;
    for (var i = 0; i < registry.length; i++) {
      if (registry[i] && registry[i].id === gameId) return registry[i];
    }
    return null;
  }

  /** Game page URL used by the embed view; keeps the hub's ?gameId= storage namespace. */
  function buildGameFrameUrl(game) {
    if (!game || typeof game.path !== 'string' || !game.path) return '';
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(game.path) || game.path.indexOf('..') !== -1) return '';
    return game.path + (game.path.indexOf('?') === -1 ? '?' : '&') + 'gameId=' + encodeURIComponent(game.id);
  }

  /* ------------------------------------------------------------------ */
  /* Browser UI                                                         */
  /* ------------------------------------------------------------------ */

  var ICON =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>';

  var pop = null;
  var popState = { game: null, size: DEFAULT_SIZE, trigger: null };

  function baseUrl() {
    return root.document.baseURI || root.location.href;
  }

  function currentSnippet() {
    return buildEmbedSnippet({
      baseUrl: baseUrl(),
      gameId: popState.game && popState.game.id,
      title: popState.game && popState.game.title,
      size: popState.size
    });
  }

  function refreshSnippet() {
    if (!pop) return;
    pop.querySelector('.embed-snippet').value = currentSnippet();
    var status = pop.querySelector('.embed-copy-status');
    status.textContent = '';
    status.classList.remove('is-error');
    pop.querySelector('.embed-copy-btn .embed-copy-label').textContent = 'Copy snippet';
  }

  function selectSnippet() {
    var ta = pop.querySelector('.embed-snippet');
    ta.focus();
    ta.select();
  }

  function copyText(text) {
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      return root.navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        selectSnippet();
        if (root.document.execCommand('copy')) resolve(); else reject(new Error('copy failed'));
      } catch (e) {
        reject(e);
      }
    });
  }

  function onCopy() {
    var status = pop.querySelector('.embed-copy-status');
    var label = pop.querySelector('.embed-copy-btn .embed-copy-label');
    var text = currentSnippet();
    copyText(text).then(function () {
      status.classList.remove('is-error');
      status.textContent = 'Embed code copied to clipboard.';
      label.textContent = 'Copied';
    }, function () {
      selectSnippet();
      status.classList.add('is-error');
      status.textContent = 'Copy is blocked here. The code is selected: press Ctrl+C.';
    });
  }

  function positionPopover() {
    var t = popState.trigger;
    if (!pop || !t) return;
    var vw = root.innerWidth;
    var vh = root.innerHeight;
    if (vw <= 560) {
      pop.style.left = '';
      pop.style.top = '';
      pop.classList.add('is-sheet');
      return;
    }
    pop.classList.remove('is-sheet');
    var r = t.getBoundingClientRect();
    var w = pop.offsetWidth;
    var h = pop.offsetHeight;
    var left = Math.min(Math.max(8, r.left), vw - w - 8);
    var top = r.bottom + 8;
    if (top + h > vh - 8) top = Math.max(8, r.top - h - 8);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function buildPopover() {
    var doc = root.document;
    var el = doc.createElement('div');
    el.className = 'embed-popover';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-labelledby', 'embed-popover-title');
    el.hidden = true;
    var radios = SIZE_PRESETS.map(function (p) {
      return '<label class="embed-size-opt"><input type="radio" name="embed-size" value="' + p.id + '"' +
        (p.id === DEFAULT_SIZE ? ' checked' : '') + '><span>' + p.label +
        '<small>' + p.width + ' x ' + p.height + '</small></span></label>';
    }).join('');
    el.innerHTML =
      '<div class="embed-popover-head">' +
        '<h3 id="embed-popover-title" class="embed-popover-title">Embed this game</h3>' +
        '<button type="button" class="embed-close-btn" aria-label="Close embed dialog">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
          '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>' +
      '</div>' +
      '<fieldset class="embed-sizes"><legend>Size</legend>' + radios + '</fieldset>' +
      '<label class="embed-snippet-label" for="embed-snippet-box">Paste this into your page</label>' +
      '<textarea id="embed-snippet-box" class="embed-snippet" rows="6" readonly spellcheck="false"></textarea>' +
      '<div class="embed-actions">' +
        '<button type="button" class="embed-copy-btn">' + ICON + '<span class="embed-copy-label">Copy snippet</span></button>' +
        '<a class="embed-preview-link" target="_blank" rel="noopener">Open embed view</a>' +
      '</div>' +
      '<p class="embed-copy-status" role="status" aria-live="polite"></p>';
    doc.body.appendChild(el);

    el.querySelector('.embed-close-btn').addEventListener('click', closePopover);
    el.querySelector('.embed-copy-btn').addEventListener('click', onCopy);
    el.querySelector('.embed-snippet').addEventListener('focus', function () { this.select(); });
    Array.prototype.forEach.call(el.querySelectorAll('input[name="embed-size"]'), function (r) {
      r.addEventListener('change', function () {
        popState.size = r.value;
        refreshSnippet();
      });
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closePopover();
      }
    });
    return el;
  }

  function onOutside(e) {
    if (!pop || pop.hidden) return;
    if (pop.contains(e.target) || (popState.trigger && popState.trigger.contains(e.target))) return;
    closePopover();
  }

  function closePopover() {
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    root.document.removeEventListener('pointerdown', onOutside, true);
    root.removeEventListener('resize', positionPopover);
    var t = popState.trigger;
    if (t) {
      t.setAttribute('aria-expanded', 'false');
      if (t.isConnected) t.focus();
    }
    popState.trigger = null;
  }

  function openPopover(game, trigger) {
    if (!pop) pop = buildPopover();
    if (!pop.hidden) closePopover();
    popState.game = game;
    popState.size = DEFAULT_SIZE;
    popState.trigger = trigger;
    pop.querySelector('input[value="' + DEFAULT_SIZE + '"]').checked = true;
    pop.querySelector('.embed-popover-title').textContent = 'Embed ' + (game.title || 'this game');
    pop.querySelector('.embed-preview-link').href = buildEmbedUrl(baseUrl(), game.id);
    refreshSnippet();
    pop.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    positionPopover();
    root.document.addEventListener('pointerdown', onOutside, true);
    root.addEventListener('resize', positionPopover);
    pop.querySelector('input[name="embed-size"]:checked').focus();
  }

  /** Adds the Embed button to the action strip (footer) of one catalog card. */
  function bindCard(card, game) {
    if (!card || !game || !isValidGameId(game.id)) return;
    var footer = card.querySelector('.game-card-footer');
    if (!footer || footer.querySelector('.btn-card-embed')) return;
    var btn = root.document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-card-embed';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Embed ' + (game.title || 'this game') + ' on your site');
    btn.title = 'Embed this game';
    btn.innerHTML = ICON + '<span class="btn-card-embed-text">Embed</span>';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (pop && !pop.hidden && popState.trigger === btn) closePopover(); else openPopover(game, btn);
    });
    var play = footer.querySelector('.btn-play-trigger');
    if (play) footer.insertBefore(btn, play); else footer.appendChild(btn);
  }

  /* ------------------------------------------------------------------ */
  /* Slim embed view (embed.html)                                       */
  /* ------------------------------------------------------------------ */

  function mountEmbedPage() {
    var doc = root.document;
    var stage = doc.getElementById('embed-stage');
    if (!stage) return;
    var id = parseEmbedLocation(root.location.pathname, root.location.search);
    var registry = typeof GAMES_REGISTRY !== 'undefined' ? GAMES_REGISTRY : null; // eslint-disable-line no-undef
    var game = findGame(registry, id);
    var src = buildGameFrameUrl(game);
    if (!game || !src) {
      stage.innerHTML = '<p class="embed-message" role="alert">This game could not be found.</p>';
      doc.title = 'Game not found - ArcadeVerse';
      return;
    }
    doc.title = game.title + ' - ArcadeVerse';
    var frame = doc.createElement('iframe');
    frame.className = 'embed-frame';
    frame.title = game.title + ' - ArcadeVerse game';
    frame.setAttribute('sandbox', SANDBOX);
    frame.setAttribute('allow', 'fullscreen; gamepad; autoplay');
    frame.src = src;
    stage.appendChild(frame);
    var credit = doc.getElementById('embed-credit');
    if (credit) {
      credit.href = new URL('./', baseUrl()).href;
      credit.hidden = false;
    }
  }

  var inited = false;
  function init() {
    if (inited || !root || !root.document) return;
    inited = true;
    if (root.document.getElementById('embed-stage')) mountEmbedPage();
  }

  return {
    SIZE_PRESETS: SIZE_PRESETS,
    DEFAULT_SIZE: DEFAULT_SIZE,
    isValidGameId: isValidGameId,
    getSizePreset: getSizePreset,
    buildEmbedUrl: buildEmbedUrl,
    buildEmbedSnippet: buildEmbedSnippet,
    parseEmbedLocation: parseEmbedLocation,
    computeBasePath: computeBasePath,
    findGame: findGame,
    buildGameFrameUrl: buildGameFrameUrl,
    bindCard: bindCard,
    openPopover: openPopover,
    closePopover: closePopover,
    mountEmbedPage: mountEmbedPage,
    init: init
  };
});

/* Issue #4375: Async Clipboard API Copy Utility */
(function initClipboardHelper_4375() {
  async function copyTextSafe(text) {
    const str = String(text == null ? "" : text);
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(str);
      return { ok: true, method: "clipboard-api" };
    }
    return { ok: false, method: "unavailable" };
  }
  if (typeof globalThis !== "undefined") globalThis.__avCopyTextSafe_4375 = copyTextSafe;
})();
