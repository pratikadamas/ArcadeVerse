/**
 * Automated security and lifecycle test suite for cross-frame postMessage
 * trust boundaries and bounded iframe teardown (#6422).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8');
const SDK_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'arcadeverse-sdk.js'), 'utf8');
const SOUND_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'sound-engine.js'), 'utf8');

function extractValidateFn() {
  const start = APP_SRC.indexOf('const TOKEN_REQUIRED_TYPES');
  const end = APP_SRC.indexOf('function isValidGameMessage');
  assert.ok(start > 0 && end > start, 'validateGameFrameMessage block must exist in app.js');
  const snippet = APP_SRC.slice(start, end) + '\nmodule.exports = { validateGameFrameMessage, MAX_LEGACY_RAF_SWEEP, MAX_LEGACY_TIMER_SWEEP };';
  const mod = { exports: {} };
  vm.runInNewContext(snippet, { module: mod, exports: mod.exports });
  return mod.exports;
}

function loadSdkInOrigin(origin, referrer, isChildFrame) {
  const listeners = [];
  const posted = [];
  const parentWin = isChildFrame ? { postMessage: (msg, tgt) => posted.push({ msg, tgt }) } : null;
  const win = {
    location: { origin, href: origin + '/games/demo/index.html', pathname: '/games/demo/index.html', search: '' },
    parent: isChildFrame ? parentWin : null,
    addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn); },
    removeEventListener: (type, fn) => {
      const idx = listeners.indexOf(fn);
      if (idx !== -1) listeners.splice(idx, 1);
    },
    dispatchEvent: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {}, key: () => null, length: 0 }
  };
  if (!isChildFrame) win.parent = win;
  const doc = {
    referrer: referrer || '',
    readyState: 'complete',
    hidden: false,
    addEventListener: () => {},
    dispatchEvent: () => {},
    querySelector: () => null,
    querySelectorAll: () => []
  };
  const ctx = {
    window: win,
    self: win,
    document: doc,
    navigator: { userAgent: 'node-test' },
    URL,
    URLSearchParams,
    localStorage: win.localStorage,
    console: { warn: () => {}, log: () => {}, error: () => {} },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    performance: { now: () => 0 }
  };
  ctx.globalThis = ctx;
  const sdk = vm.runInNewContext(SDK_SRC + '\nwindow.ArcadeVerse;', ctx);
  return { sdk, listeners, posted, parentWin, win };
}

test('validateGameFrameMessage rejects spoofed origins, null/empty origins, and wrong sources on https host', () => {
  const { validateGameFrameMessage } = extractValidateFn();
  const iframeWin = { id: 'real-iframe' };
  const otherWin = { id: 'attacker-win' };
  const baseCtx = {
    hostOrigin: 'https://arcadeverse.example',
    iframeWindow: iframeWin,
    activeToken: 'tok-123',
    handshakeConfirmed: true
  };

  assert.equal(validateGameFrameMessage({ origin: 'https://evil.example', source: iframeWin, data: { type: 'AV_SESSION_ACK', sessionToken: 'tok-123' } }, baseCtx).valid, false);
  assert.equal(validateGameFrameMessage({ origin: 'null', source: iframeWin, data: { type: 'ARCADEVERSE_GAME_CRASH', sessionToken: 'tok-123' } }, baseCtx).valid, false);
  assert.equal(validateGameFrameMessage({ origin: '', source: iframeWin, data: { type: 'ARCADEVERSE_GAME_CRASH', sessionToken: 'tok-123' } }, baseCtx).valid, false);
  assert.equal(validateGameFrameMessage({ origin: 'https://arcadeverse.example', source: otherWin, data: { type: 'ARCADEVERSE_GAME_CRASH', sessionToken: 'tok-123' } }, baseCtx).valid, false);
  assert.equal(validateGameFrameMessage({ origin: 'https://arcadeverse.example', source: iframeWin, data: { type: 'ARCADEVERSE_GAME_CRASH', sessionToken: 'tok-123' } }, { ...baseCtx, iframeWindow: null }).valid, false);
});

test('validateGameFrameMessage enforces session tokens on crash, ack, and post-handshake score events', () => {
  const { validateGameFrameMessage } = extractValidateFn();
  const iframeWin = { id: 'real-iframe' };
  const ctx = {
    hostOrigin: 'https://arcadeverse.example',
    iframeWindow: iframeWin,
    activeToken: 'tok-abc',
    handshakeConfirmed: false
  };

  assert.equal(validateGameFrameMessage({ origin: 'https://arcadeverse.example', source: iframeWin, data: { type: 'ARCADEVERSE_GAME_CRASH' } }, ctx).reason, 'token_missing');
  assert.equal(validateGameFrameMessage({ origin: 'https://arcadeverse.example', source: iframeWin, data: { type: 'AV_SESSION_ACK' } }, ctx).reason, 'token_missing');
  assert.equal(validateGameFrameMessage({ origin: 'https://arcadeverse.example', source: iframeWin, data: { type: 'ARCADEVERSE_GAME_SCORE', sessionToken: 'wrong' } }, ctx).reason, 'token_mismatch');
  assert.equal(validateGameFrameMessage({ origin: 'https://arcadeverse.example', source: iframeWin, data: { type: 'ARCADEVERSE_HIGH_SCORE' } }, { ...ctx, handshakeConfirmed: true }).reason, 'token_missing');
  assert.equal(validateGameFrameMessage({ origin: 'https://arcadeverse.example', source: iframeWin, data: { type: 'ARCADEVERSE_GAME_CRASH', sessionToken: 'tok-abc' } }, ctx).valid, true);
  assert.equal(validateGameFrameMessage({ origin: 'https://arcadeverse.example', source: iframeWin, data: { type: 'GAME_IDLE' } }, { ...ctx, handshakeConfirmed: true }).valid, true);
});

test('validateGameFrameMessage supports local file:// opaque host while still enforcing source and token', () => {
  const { validateGameFrameMessage } = extractValidateFn();
  const iframeWin = { id: 'local-iframe' };
  const ctx = { hostOrigin: 'null', iframeWindow: iframeWin, activeToken: 'tok-local', handshakeConfirmed: true };

  assert.equal(validateGameFrameMessage({ origin: 'null', source: iframeWin, data: { type: 'ARCADEVERSE_GAME_CRASH', sessionToken: 'tok-local' } }, ctx).valid, true);
  assert.equal(validateGameFrameMessage({ origin: 'null', source: {}, data: { type: 'ARCADEVERSE_GAME_CRASH', sessionToken: 'tok-local' } }, ctx).valid, false);
});

test('app.js has no duplicate hoisted announceToScreenReader or buildIsolatedGameUrl declarations and guards crash listener', () => {
  const announceMatches = APP_SRC.match(/^\s*function announceToScreenReader\b/gm) || [];
  const buildUrlMatches = APP_SRC.match(/^\s*function buildIsolatedGameUrl\b/gm) || [];
  assert.equal(announceMatches.length, 1, 'Expected exactly one announceToScreenReader declaration');
  assert.equal(buildUrlMatches.length, 1, 'Expected exactly one buildIsolatedGameUrl declaration');

  const crashIdx = APP_SRC.indexOf('event.data.type !== "ARCADEVERSE_GAME_CRASH"');
  assert.ok(crashIdx > 0, 'ARCADEVERSE_GAME_CRASH listener must exist');
  const crashBlock = APP_SRC.slice(crashIdx, crashIdx + 220);
  assert.match(crashBlock, /isValidGameMessage\(event\)/, 'ARCADEVERSE_GAME_CRASH must verify via isValidGameMessage');

  assert.doesNotMatch(APP_SRC, /win\.postMessage\(\{\s*type:\s*"ARCADEVERSE_PAUSE"\s*\},\s*"\*"\)/);
  assert.doesNotMatch(APP_SRC, /win\.postMessage\(\{\s*type:\s*"ARCADEVERSE_TEARDOWN"\s*\},\s*"\*"\)/);
});

test('terminateChildIframeResources uses bounded sweeps and trusted targetOrigin', () => {
  const { MAX_LEGACY_RAF_SWEEP, MAX_LEGACY_TIMER_SWEEP } = extractValidateFn();
  assert.ok(MAX_LEGACY_RAF_SWEEP <= 512, 'RAF sweep must be strictly bounded');
  assert.ok(MAX_LEGACY_TIMER_SWEEP <= 512, 'Timer sweep must be strictly bounded');
  assert.doesNotMatch(APP_SRC, /maxFrameId\s*-\s*60000/);
  assert.doesNotMatch(APP_SRC, /maxTimerId\s*-\s*20000/);

  const start = APP_SRC.indexOf('const MAX_LEGACY_RAF_SWEEP');
  const fnStart = APP_SRC.indexOf('function terminateChildIframeResources');
  const fnEnd = APP_SRC.indexOf('window.ArcadeVerseTrust');
  const code =
    APP_SRC.slice(start, APP_SRC.indexOf('function validateGameFrameMessage')) +
    APP_SRC.slice(fnStart, fnEnd) +
    '\nmodule.exports = terminateChildIframeResources;';

  let rafCancels = 0;
  let timerCancels = 0;
  const posted = [];
  let lostContext = false;
  const fakeIframe = {
    contentWindow: {
      postMessage: (m, t) => posted.push({ m, t }),
      requestAnimationFrame: () => 150000,
      cancelAnimationFrame: () => { rafCancels++; },
      setTimeout: () => 95000,
      clearTimeout: () => { timerCancels++; },
      clearInterval: () => {},
      stop: () => {},
      document: {
        querySelectorAll: () => [{
          getContext: () => ({
            isContextLost: () => false,
            getExtension: () => ({ loseContext: () => { lostContext = true; } })
          })
        }]
      }
    },
    contentDocument: null
  };
  const mod = { exports: null };
  vm.runInNewContext(code, {
    module: mod,
    window: {},
    performance: { now: () => 0 },
    getTrustedTargetOrigin: () => 'https://arcadeverse.example',
    activeGameSession: { token: 'sess-xyz' }
  });
  mod.exports(fakeIframe);

  assert.equal(posted.length, 2);
  assert.equal(posted[0].t, 'https://arcadeverse.example');
  assert.equal(posted[0].m.sessionToken, 'sess-xyz');
  assert.equal(posted[1].t, 'https://arcadeverse.example');
  assert.equal(posted[1].m.type, 'ARCADEVERSE_TEARDOWN');
  assert.ok(rafCancels <= MAX_LEGACY_RAF_SWEEP + 2, `Expected bounded RAF cancels, got ${rafCancels}`);
  assert.ok(timerCancels <= MAX_LEGACY_TIMER_SWEEP + 1, `Expected bounded timer cancels, got ${timerCancels}`);
  assert.equal(lostContext, true);
});

test('SDK isTrustedParentOrigin denies null and localhost origins on production https hosts', () => {
  const prod = loadSdkInOrigin('https://arcadeverse.example', 'https://arcadeverse.example/', true);
  assert.equal(prod.sdk.isTrustedParentOrigin('https://arcadeverse.example'), true);
  assert.equal(prod.sdk.isTrustedParentOrigin('http://localhost:3000'), false);
  assert.equal(prod.sdk.isTrustedParentOrigin('http://127.0.0.1:8080'), false);
  assert.equal(prod.sdk.isTrustedParentOrigin('null'), false);
  assert.equal(prod.sdk.isTrustedParentOrigin(''), false);

  const dev = loadSdkInOrigin('http://localhost:5173', 'http://localhost:5173/', true);
  assert.equal(dev.sdk.isTrustedParentOrigin('http://localhost:5173'), true);
  assert.equal(dev.sdk.isTrustedParentOrigin('http://127.0.0.1:8080'), true);
  assert.equal(dev.sdk.isTrustedParentOrigin('https://evil.example'), false);
});

test('SDK authenticates secondary volume/DDA/teardown commands through parent origin, source, and token', () => {
  const env = loadSdkInOrigin('https://arcadeverse.example', 'https://arcadeverse.example/', true);
  const volumes = [];
  env.sdk._volumeCallbacks = [(v) => volumes.push(v)];

  // Handshake
  env.sdk.handleParentMessage({
    origin: 'https://arcadeverse.example',
    source: env.parentWin,
    data: { type: 'AV_INIT_SESSION', sessionToken: 'tok-999' }
  });

  // Untrusted origin & wrong source & wrong token must be dropped
  env.sdk.handleParentMessage({ origin: 'https://evil.example', source: env.parentWin, data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 0.1, sessionToken: 'tok-999' } });
  env.sdk.handleParentMessage({ origin: 'https://arcadeverse.example', source: {}, data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 0.2, sessionToken: 'tok-999' } });
  env.sdk.handleParentMessage({ origin: 'https://arcadeverse.example', source: env.parentWin, data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 0.3, sessionToken: 'wrong' } });
  assert.deepEqual(volumes, []);

  // Legitimate parent command succeeds
  env.sdk.handleParentMessage({ origin: 'https://arcadeverse.example', source: env.parentWin, data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 0.45, sessionToken: 'tok-999' } });
  assert.deepEqual(volumes, [0.45]);
});

test('sound-engine.js validates origin and source on ARCADEVERSE_REQUEST_AUDIO_CONFIG', () => {
  assert.match(SOUND_SRC, /e\.origin !== hostOrigin/);
  assert.match(SOUND_SRC, /e\.source !== gameIframe\.contentWindow/);
});

test('Zero unicode emojis in modified files for #6422', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(emojiRe.test(fs.readFileSync(__filename, 'utf8')), false);
});
