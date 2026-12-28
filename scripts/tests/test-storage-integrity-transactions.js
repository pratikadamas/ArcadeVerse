/**
 * Automated tests for Web Crypto save-state integrity, differential transactions,
 * multi-tier quota eviction, boundary-aware game key attribution, and safe backups (#6424).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const SDK_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'arcadeverse-sdk.js'), 'utf8');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8');
const MGR_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'storage-manager.js'), 'utf8');

function createMockLocalStorage(opts = {}) {
  const map = new Map();
  let clearCalls = 0;
  const maxBytes = opts.maxBytes || Infinity;
  const failOnKey = opts.failOnKey || null;

  const totalBytes = () => {
    let n = 0;
    for (const [k, v] of map.entries()) n += (k.length + v.length) * 2;
    return n;
  };

  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      const s = String(v);
      if (failOnKey && k.includes(failOnKey)) {
        const err = new Error('Simulated quota error');
        err.name = 'QuotaExceededError';
        throw err;
      }
      const prev = map.has(k) ? (k.length + map.get(k).length) * 2 : 0;
      const next = (k.length + s.length) * 2;
      if (totalBytes() - prev + next > maxBytes) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(k, s);
    },
    removeItem: (k) => { map.delete(k); },
    clear: () => { clearCalls++; map.clear(); },
    _clearCalls: () => clearCalls,
    _raw: map
  };
}

function loadSdkWithStorage(ls) {
  const win = {
    location: { origin: 'https://arcadeverse.example', href: 'https://arcadeverse.example/games/demo/index.html', pathname: '/games/demo/index.html', search: '?gameId=demo' },
    parent: null,
    localStorage: ls,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {}
  };
  win.parent = win;
  const ctx = {
    window: win,
    self: win,
    document: { referrer: '', readyState: 'complete', hidden: false, addEventListener: () => {}, dispatchEvent: () => {}, querySelector: () => null, querySelectorAll: () => [] },
    navigator: { userAgent: 'node-test' },
    URL,
    URLSearchParams,
    TextEncoder,
    Uint8Array,
    crypto: webcrypto,
    localStorage: ls,
    console: { warn: () => {}, log: () => {}, error: () => {} },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    performance: { now: () => 0 }
  };
  ctx.globalThis = ctx;
  return vm.runInNewContext(SDK_SRC + '\nwindow.ArcadeVerse;', ctx);
}

function loadStorageHelpers(ls) {
  const win = {
    localStorage: ls,
    addEventListener: () => {}
  };
  const stubEl = () => ({ setAttribute: () => {}, appendChild: () => {}, addEventListener: () => {}, querySelector: () => null, classList: { add: () => {}, remove: () => {}, contains: () => true }, style: {} });
  const doc = {
    readyState: 'complete',
    getElementById: (id) => (id === 'storage-manager-modal' ? null : stubEl()),
    querySelector: () => null,
    createElement: stubEl,
    body: { appendChild: () => {}, style: {} },
    head: { appendChild: () => {} },
    addEventListener: () => {}
  };
  const ctx = {
    window: win,
    document: doc,
    localStorage: ls,
    Blob,
    URL,
    console: { warn: () => {}, log: () => {}, error: () => {} },
    setTimeout,
    clearTimeout
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(MGR_SRC, ctx);
  return win.ArcadeStorageManagerHelpers;
}

test('ArcadeStorage Web Crypto SHA-256 and HMAC-SHA256 export/import reject tampering', async () => {
  const ls = createMockLocalStorage();
  const sdk = loadSdkWithStorage(ls);
  sdk.storage.setItem('score', '9001');
  sdk.storage.setItem('level', '7');

  const shaEnv = await sdk.storage.exportSignedStateAsync();
  assert.equal(shaEnv.schemaVersion, 2);
  assert.equal(shaEnv.algorithm, 'SHA-256');
  assert.match(shaEnv.signature, /^[0-9a-f]{64}$/);

  const tampered = { ...shaEnv, payload: shaEnv.payload.replace('9001', '9999') };
  const badRes = await sdk.storage.importSignedStateAsync(tampered);
  assert.equal(badRes.success, false);
  assert.equal(badRes.error, 'INVALID_SIGNATURE');

  const hmacEnv = await sdk.storage.exportSignedStateAsync({ secretKey: 'player-secret' });
  assert.equal(hmacEnv.algorithm, 'HMAC-SHA256');
  assert.match(hmacEnv.signature, /^[0-9a-f]{64}$/);

  const wrongKeyRes = await sdk.storage.importSignedStateAsync(hmacEnv, { secretKey: 'wrong-secret' });
  assert.equal(wrongKeyRes.success, false);
  assert.equal(wrongKeyRes.error, 'INVALID_SIGNATURE');

  ls.removeItem('av_demo_score');
  const okRes = await sdk.storage.importSignedStateAsync(hmacEnv, { secretKey: 'player-secret' });
  assert.equal(okRes.success, true);
  assert.equal(sdk.storage.getItem('score'), '9001');
});

test('ArcadeStorage legacy computeChecksum no longer masquerades as hmac_', () => {
  const ls = createMockLocalStorage();
  const sdk = loadSdkWithStorage(ls);
  const sig = sdk.storage.computeChecksum('hello');
  assert.match(sig, /^legacy_[0-9a-f]{16}_\d+$/);
  assert.ok(!sig.startsWith('hmac_'));
});

test('ArcadeStorage.transaction enforces delete-then-set, read-your-writes, and differential rollback without clear()', () => {
  const ls = createMockLocalStorage();
  const sdk = loadSdkWithStorage(ls);
  ls.setItem('unrelated_origin_key', 'keep-me');
  sdk.storage.setItem('a', '1');
  sdk.storage.setItem('keep', 'yes');

  const ok = sdk.storage.transaction((tx) => {
    tx.removeItem('a');
    assert.equal(tx.getItem('a'), null);
    tx.setItem('a', '42');
    assert.equal(tx.getItem('a'), '42');
    tx.setItem('b', '99');
    tx.removeItem('keep');
    assert.equal(tx.getItem('keep'), null);
  });
  assert.equal(ok, true);
  assert.equal(sdk.storage.getItem('a'), '42');
  assert.equal(sdk.storage.getItem('b'), '99');
  assert.equal(sdk.storage.getItem('keep'), null);

  // Mid-commit failure must roll back ONLY touched keys and never call clear()
  const failLs = createMockLocalStorage({ failOnKey: 'boom' });
  const failSdk = loadSdkWithStorage(failLs);
  failLs.setItem('unrelated_key', 'safe');
  failSdk.storage.setItem('existing', 'original');

  const failed = failSdk.storage.transaction((tx) => {
    tx.setItem('existing', 'modified');
    tx.setItem('fresh', 'temp');
    tx.setItem('boom', 'crash');
  });
  assert.equal(failed, false);
  assert.equal(failLs._clearCalls(), 0, 'transaction rollback must never invoke localStorage.clear()');
  assert.equal(failLs.getItem('unrelated_key'), 'safe');
  assert.equal(failSdk.storage.getItem('existing'), 'original');
  assert.equal(failSdk.storage.getItem('fresh'), null);
});

test('safeSetItem escalates across multiple eviction tiers when Tier 1 alone is too small', () => {
  const start = APP_SRC.indexOf('const ArcadeStorageResilience = (function () {');
  const end = APP_SRC.indexOf('window.ArcadeStorageResilience = ArcadeStorageResilience;');
  assert.ok(start > 0 && end > start);

  // Max ~600 bytes; Tier 1 has only a tiny 40-byte key, Tier 2 has a large key freeing enough room
  const ls = createMockLocalStorage({ maxBytes: 700 });
  ls.setItem('av_temp_tiny', 'x');
  ls.setItem('arcadeverse_recently_played_v2', 'L'.repeat(220));
  ls.setItem('arcadeverse_favorite_games', '["demo"]');

  const mod = { exports: null };
  const code = APP_SRC.slice(start, end) + '\nmodule.exports = ArcadeStorageResilience;';
  vm.runInNewContext(code, {
    module: mod,
    localStorage: ls,
    console: { warn: () => {}, error: () => {}, log: () => {} },
    announceToScreenReader: () => {},
    document: { getElementById: () => null, createElement: () => ({ setAttribute: () => {}, querySelector: () => ({ onclick: null }), style: {}, appendChild: () => {}, classList: { add: () => {}, remove: () => {} } }), body: { appendChild: () => {} } },
    setTimeout: () => 0,
    clearTimeout: () => {}
  });

  const saved = mod.exports.safeSetItem('arcadeverse_theme', 'T'.repeat(200));
  assert.equal(saved, true);
  assert.equal(ls.getItem('av_temp_tiny'), null);
  assert.equal(ls.getItem('arcadeverse_recently_played_v2'), null);
  assert.equal(ls.getItem('arcadeverse_favorite_games'), '["demo"]', 'PROTECTED_KEYS must never be evicted');
});

test('storage-manager filters secrets from v2 export, matches game boundaries, and rolls back without clear()', () => {
  const ls = createMockLocalStorage();
  ls.setItem('av_hex-match_score', '500');
  ls.setItem('arcadeverse_theme', 'dark');
  ls.setItem('arcadeverse_gist_token', 'ghp_SECRET');
  ls.setItem('unrelated_site_key', 'ignored');

  const h = loadStorageHelpers(ls);
  assert.equal(h.matchGameKeyBoundary('av_hex-match_score', 'hex'), false);
  assert.equal(h.matchGameKeyBoundary('av_hex-match_score', 'hex-match'), true);
  assert.equal(h.matchGameKeyBoundary('theme_hex_accent', 'hex'), false);

  const env = h.buildExportEnvelope(ls);
  assert.equal(env.format, 'arcadeverse-backup');
  assert.equal(env.schemaVersion, 2);
  assert.equal(env.entries['av_hex-match_score'], '500');
  assert.equal(env.entries['arcadeverse_theme'], 'dark');
  assert.equal(env.entries['arcadeverse_gist_token'], undefined);
  assert.equal(env.entries['unrelated_site_key'], undefined);

  const failLs = createMockLocalStorage({ failOnKey: 'boom' });
  failLs.setItem('keep_me', 'untouched');
  failLs.setItem('av_a', 'old');
  const res = h.applyImportWithDifferentialRollback(failLs, { av_a: 'new', av_b: 'tmp', boom: 'fail' });
  assert.equal(res.ok, false);
  assert.equal(failLs._clearCalls(), 0);
  assert.equal(failLs.getItem('keep_me'), 'untouched');
  assert.equal(failLs.getItem('av_a'), 'old');
  assert.equal(failLs.getItem('av_b'), null);

  assert.doesNotMatch(MGR_SRC, /\.replace\(\/'\/g,\s*'"'\)/);
  assert.doesNotMatch(MGR_SRC, /^\s*localStorage\.clear\(\)/m);
});

test('Zero unicode emojis in #6424 test suite', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(emojiRe.test(fs.readFileSync(__filename, 'utf8')), false);
});
