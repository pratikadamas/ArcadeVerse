/**
 * Automated tests for Service Worker scope isolation, vault SWR revalidation,
 * bounded LRU eviction, authenticated lifecycle messages, deferred cleanup,
 * and XSS-safe diagnostic rendering (#6423).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const SW_SRC = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const DIAG_PATH = path.join(ROOT, 'assets', 'js', 'sw-cache-diagnostic.js');

function createWorker(scope = 'https://example.test/arcade/', options = {}) {
  const buckets = new Map();
  const handlers = {};
  const fetches = [];
  let skipWaitingCalls = 0;
  let liveClients = options.live || [];

  const keyOf = (req) => (typeof req === 'string' ? req : req.url);
  const caches = {
    async open(name) {
      if (!buckets.has(name)) buckets.set(name, new Map());
      const map = buckets.get(name);
      return {
        async match(req) {
          const hit = map.get(keyOf(req));
          return hit ? hit.clone() : undefined;
        },
        async put(req, res) {
          map.set(keyOf(req), res.clone());
        },
        async delete(req) {
          return map.delete(keyOf(req));
        },
        async keys() {
          return [...map.keys()].map((url) => ({ url }));
        }
      };
    },
    async delete(name) {
      return buckets.delete(name);
    },
    async keys() {
      return [...buckets.keys()];
    }
  };

  const self = {
    registration: { scope },
    location: { origin: new URL(scope).origin },
    clients: {
      matchAll: async () => liveClients,
      claim: async () => {}
    },
    skipWaiting: async () => { skipWaitingCalls++; },
    addEventListener: (type, fn) => { handlers[type] = fn; }
  };

  const fetchImpl = async (req, init) => {
    const url = keyOf(req);
    fetches.push({ url, init });
    if (options.onFetch) return options.onFetch(url, init);
    return new Response('net:' + url, { status: 200, headers: { 'ETag': '"v2"' } });
  };

  const ctx = vm.createContext({ self, caches, URL, Response, console, fetch: fetchImpl, Date });
  vm.runInContext(SW_SRC, ctx);

  const meta = vm.runInContext(
    '({ APP_CACHE_PREFIX, SHELL_CACHE, RUNTIME_CACHE, GAME_VAULT_CACHE, GAME_CACHE_PREFIX, LRU_META_CACHE, extractScopedGameId, touchRuntimeEntry, touchGameBucket, pruneObsoleteAppCaches })',
    ctx
  );

  return {
    buckets,
    handlers,
    fetches,
    meta,
    caches,
    setLiveClients: (list) => { liveClients = list; },
    skipWaitingCalls: () => skipWaitingCalls,
    async dispatchMessage(event) {
      const waits = [];
      handlers.message({ ...event, waitUntil: (p) => waits.push(p) });
      await Promise.all(waits);
    },
    async dispatchFetch(url, mode = 'cors') {
      let responded = null;
      const waits = [];
      handlers.fetch({
        request: { url, method: 'GET', mode },
        respondWith: (p) => { responded = p; },
        waitUntil: (p) => waits.push(p)
      });
      const res = responded ? await responded : undefined;
      await Promise.all(waits);
      return res;
    }
  };
}

test('sibling subpath deployments receive isolated GAME_VAULT_CACHE and GAME_CACHE_PREFIX', () => {
  const a = createWorker('https://example.test/app-a/');
  const b = createWorker('https://example.test/app-b/');

  assert.ok(a.meta.GAME_VAULT_CACHE.startsWith(a.meta.APP_CACHE_PREFIX));
  assert.ok(b.meta.GAME_VAULT_CACHE.startsWith(b.meta.APP_CACHE_PREFIX));
  assert.notEqual(a.meta.GAME_VAULT_CACHE, b.meta.GAME_VAULT_CACHE);
  assert.notEqual(a.meta.GAME_CACHE_PREFIX, b.meta.GAME_CACHE_PREFIX);
});

test('fetch handler ignores /games/<id>/ paths outside registration scope', async () => {
  const w = createWorker('https://example.test/arcade/');
  assert.equal(w.meta.extractScopedGameId('https://example.test/other/games/demo/index.html'), null);
  assert.equal(w.meta.extractScopedGameId('https://example.test/arcade/games/demo_user/index.html'), 'demo_user');

  const outsideRes = await w.dispatchFetch('https://example.test/other/games/demo/index.html');
  assert.equal(outsideRes, undefined, 'Out-of-scope game request must not be hijacked into game bucket');
  assert.equal(w.buckets.has(w.meta.GAME_CACHE_PREFIX + 'demo'), false);
});

test('GAME_VAULT_CACHE serves cached asset immediately and refreshes via background revalidation', async () => {
  const w = createWorker('https://example.test/arcade/', {
    onFetch: async () => new Response('fresh-v2', { status: 200, headers: { ETag: '"v2"' } })
  });
  const url = 'https://example.test/arcade/games/demo/game.js';
  const vault = await w.caches.open(w.meta.GAME_VAULT_CACHE);
  await vault.put(url, new Response('cached-v1', { status: 200, headers: { ETag: '"v1"' } }));

  const firstRes = await w.dispatchFetch(url);
  assert.equal(await firstRes.text(), 'cached-v1');
  assert.equal(w.fetches.length, 1);
  assert.equal(w.fetches[0].init.headers['If-None-Match'], '"v1"');

  const refreshed = await vault.match(url);
  assert.equal(await refreshed.text(), 'fresh-v2');
});

test('RUNTIME_CACHE and game bucket LRU caps evict oldest entries', async () => {
  const w = createWorker('https://example.test/arcade/');
  const rt = await w.caches.open(w.meta.RUNTIME_CACHE);
  for (let i = 1; i <= 4; i++) {
    const u = `https://example.test/arcade/asset-${i}.png`;
    await rt.put(u, new Response('img' + i));
    await w.meta.touchRuntimeEntry(u, 2);
  }
  const remaining = [...w.buckets.get(w.meta.RUNTIME_CACHE).keys()];
  assert.equal(remaining.length, 2);
  assert.deepEqual(remaining, [
    'https://example.test/arcade/asset-3.png',
    'https://example.test/arcade/asset-4.png'
  ]);

  for (let i = 1; i <= 3; i++) {
    const id = 'g' + i;
    await w.caches.open(w.meta.GAME_CACHE_PREFIX + id);
    await w.meta.touchGameBucket(id, 2);
  }
  assert.equal(w.buckets.has(w.meta.GAME_CACHE_PREFIX + 'g1'), false);
  assert.equal(w.buckets.has(w.meta.GAME_CACHE_PREFIX + 'g2'), true);
  assert.equal(w.buckets.has(w.meta.GAME_CACHE_PREFIX + 'g3'), true);
});

test('message handler rejects out-of-scope SKIP_WAITING and eviction commands', async () => {
  const w = createWorker('https://example.test/arcade/');
  await w.caches.open(w.meta.GAME_CACHE_PREFIX + 'demo');

  await w.dispatchMessage({ source: null, data: { type: 'SKIP_WAITING' } });
  await w.dispatchMessage({ source: { url: 'https://example.test/other/index.html' }, data: { type: 'SKIP_WAITING' } });
  await w.dispatchMessage({
    source: { url: 'https://example.test/other/index.html' },
    data: { type: 'AV_EVICT_GAME_CACHES', evictList: ['demo'] }
  });
  assert.equal(w.skipWaitingCalls(), 0);
  assert.equal(w.buckets.has(w.meta.GAME_CACHE_PREFIX + 'demo'), true);

  await w.dispatchMessage({ source: { url: 'https://example.test/arcade/index.html' }, data: { type: 'SKIP_WAITING' } });
  assert.equal(w.skipWaitingCalls(), 1);
});

test('deferred obsolete generation pruning executes once clients close', async () => {
  const w = createWorker('https://example.test/arcade/', {
    live: [{ url: 'https://example.test/arcade/index.html' }]
  });
  const oldShell = w.meta.APP_CACHE_PREFIX + 'old-shell';
  await w.caches.open(oldShell);
  await w.caches.open(w.meta.GAME_VAULT_CACHE);

  const first = await w.meta.pruneObsoleteAppCaches();
  assert.equal(first.deferred, true);
  assert.equal(w.buckets.has(oldShell), true);

  w.setLiveClients([]);
  await w.dispatchMessage({
    source: { url: 'https://example.test/arcade/index.html' },
    data: { type: 'AV_PRUNE_OBSOLETE_SHELLS' }
  });
  assert.equal(w.buckets.has(oldShell), false);
  assert.equal(w.buckets.has(w.meta.GAME_VAULT_CACHE), true);
});

test('sw-cache-diagnostic renders malicious bucket names safely without innerHTML injection', async () => {
  const diag = require(DIAG_PATH);
  const evilName = 'bucket"><img src=x onerror=alert(1)>';
  const created = [];
  function makeEl(tag) {
    const attrs = {};
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      innerHTML: '',
      children,
      appendChild: (c) => children.push(c),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      querySelector: (sel) => {
        if (!el._sub) el._sub = {};
        if (!el._sub[sel]) {
          el._sub[sel] = makeEl('div');
          el._sub[sel].className = sel.replace(/^\./, '');
        }
        return el._sub[sel];
      },
      addEventListener: () => {}
    };
    created.push(el);
    return el;
  }

  const origDoc = global.document;
  global.document = { createElement: makeEl };
  try {
    const container = makeEl('div');
    const mockCaches = {
      keys: async () => [evilName],
      open: async () => ({ keys: async () => [{ url: '/a' }] }),
      delete: async () => true
    };
    const instance = diag.mount(container, { caches: mockCaches, activeVersion: 'v15' });
    await instance.render();
    const listEl = created.find((e) => e.className === 'scd-list');
    assert.ok(listEl);
    assert.equal(listEl.innerHTML, '', 'Diagnostic list must not use raw HTML string injection');
    const btn = created.find((e) => e.tagName === 'BUTTON' && e.textContent === 'Purge');
    assert.ok(btn);
    assert.equal(btn.getAttribute('data-purge'), evilName);
  } finally {
    global.document = origDoc;
  }
});

test('Zero unicode emojis in #6423 test suite', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(emojiRe.test(fs.readFileSync(__filename, 'utf8')), false);
});
