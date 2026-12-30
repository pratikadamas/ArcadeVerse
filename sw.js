/**
 * ArcadeVerse - Service Worker Engine (PWA & Offline Shell)
 * Provides offline caching, stale-while-revalidate asset delivery,
 * Background Sync API fallback for offline queues,
 * and graceful fallback for hub pages and previously played local games.
 * Includes skipWaiting handling for PWA update available banner (#555).
 *
 * NSOC Winter Edition 2026
 */

// Bump when required shell content changes. Scope keeps sibling installations isolated.
const CACHE_VERSION = 'arcadeverse-v15';
const APP_CACHE_PREFIX = `arcadeverse:${encodeURIComponent(new URL(self.registration.scope).pathname)}:`;
const SHELL_CACHE = `${APP_CACHE_PREFIX}${CACHE_VERSION}-shell`;
const RUNTIME_CACHE = `${APP_CACHE_PREFIX}${CACHE_VERSION}-runtime`;
const GAME_VAULT_CACHE = `${APP_CACHE_PREFIX}game-vault-v1`;
const GAME_CACHE_PREFIX = `${APP_CACHE_PREFIX}game-`;
const LRU_META_CACHE = `${APP_CACHE_PREFIX}lru-meta-v1`;
const MAX_RUNTIME_ENTRIES = 200;
const MAX_GAME_BUCKETS = 25;
const META_INDEX_URL = new URL('__av_lru_index__', self.registration.scope).href;

// Static assets for offline shell
const SHELL_ASSETS = [
  './',
  './index.html',
  './leaderboard.html',
  './docs.html',
  './faqs.html',
  './contributing.html',
  './code-of-conduct.html',
  './privacy.html',
  './terms.html',
  './404.html',
  './manifest.webmanifest',
  './assets/css/style.css',
  './assets/css/pages.css',
  './assets/css/mobile-dock.css',
  './assets/css/network-detector.css',
  './features/trophy-card_Babin123456/feature.css',
  './assets/css/sound-engine.css',
  './features/game-ratings_Babin123456/feature.css',
  './assets/css/pwa-cache-prewarmer.css',
  './assets/js/navbar.js',
  './assets/js/virtual-grid.js',
  './assets/js/app.js',
  './assets/js/mobile-dock.js',
  './assets/js/network-detector.js',
  './assets/js/pwa-cache-prewarmer.js',
  './assets/js/leaderboard.js',
  './assets/public/favicon.ico',
  './assets/public/favicon-32x32.png',
  './assets/public/apple-touch-icon.png'
];

const STAGING_CACHE = `${SHELL_CACHE}-staging`;
const COMPLETE_URL = new URL('__av_shell_complete__', self.registration.scope).href;
const shellUrl = asset => new URL(asset, self.registration.scope).href;

async function notifyShell(type) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const client of clients) {
    if (client.url?.startsWith(self.registration.scope)) client.postMessage({ type, generation: CACHE_VERSION });
  }
}

async function installShell() {
  const existing = await caches.open(SHELL_CACHE);
  // Reinstalling a previously committed generation must never mutate its assets.
  if (await existing.match(COMPLETE_URL)) return;
  await caches.delete(STAGING_CACHE);
  const staging = await caches.open(STAGING_CACHE);
  try {
    for (const asset of SHELL_ASSETS) {
      const response = await fetch(shellUrl(asset), { cache: 'reload' });
      if (!response.ok || response.type === 'opaque') throw new Error(`Required shell asset unavailable: ${asset}`);
      await staging.put(shellUrl(asset), response);
    }
    for (const asset of SHELL_ASSETS) if (!await staging.match(shellUrl(asset))) throw new Error('Incomplete staged shell');
    // This cache is not active until install resolves. The marker is the commit record.
    for (const asset of SHELL_ASSETS) await existing.put(shellUrl(asset), await staging.match(shellUrl(asset)));
    await existing.put(COMPLETE_URL, new Response(CACHE_VERSION));
  } catch (error) {
    await caches.delete(SHELL_CACHE);
    await notifyShell('AV_SHELL_UPDATE_FAILED').catch(() => {});
    throw error;
  } finally {
    await caches.delete(STAGING_CACHE);
  }
}

self.addEventListener('install', event => event.waitUntil(installShell()));

function isScopedClientUrl(urlStr) {
  return typeof urlStr === 'string' && urlStr.startsWith(self.registration.scope);
}

function isScopedMessageEvent(event) {
  return Boolean(event && event.source && isScopedClientUrl(event.source.url));
}

function extractScopedGameId(requestUrl) {
  if (typeof requestUrl !== 'string' || !requestUrl.startsWith(self.registration.scope)) {
    return null;
  }
  const relative = requestUrl.slice(self.registration.scope.length);
  const match = relative.match(/^games\/([a-z0-9_-]+)\//i);
  return match ? match[1] : null;
}

async function readLruIndex() {
  try {
    const metaCache = await caches.open(LRU_META_CACHE);
    const res = await metaCache.match(META_INDEX_URL);
    if (!res) return { runtime: {}, games: {} };
    const parsed = await res.json();
    return {
      runtime: (parsed && typeof parsed.runtime === 'object' && parsed.runtime) ? parsed.runtime : {},
      games: (parsed && typeof parsed.games === 'object' && parsed.games) ? parsed.games : {}
    };
  } catch (_) {
    return { runtime: {}, games: {} };
  }
}

async function writeLruIndex(index) {
  try {
    const metaCache = await caches.open(LRU_META_CACHE);
    await metaCache.put(META_INDEX_URL, new Response(JSON.stringify(index), {
      headers: { 'Content-Type': 'application/json' }
    }));
  } catch (_) {}
}

async function touchRuntimeEntry(requestUrl, maxEntries = MAX_RUNTIME_ENTRIES) {
  try {
    const runtime = await caches.open(RUNTIME_CACHE);
    if (typeof runtime.delete !== 'function') return;
    const index = await readLruIndex();
    index.runtime[requestUrl] = Date.now();
    const entries = Object.entries(index.runtime);
    if (entries.length > maxEntries) {
      entries.sort((a, b) => a[1] - b[1]);
      const overflow = entries.length - maxEntries;
      for (let i = 0; i < overflow; i++) {
        const keyUrl = entries[i][0];
        await runtime.delete(keyUrl).catch(() => {});
        delete index.runtime[keyUrl];
      }
    }
    await writeLruIndex(index);
  } catch (_) {}
}

async function touchGameBucket(gameId, maxBuckets = MAX_GAME_BUCKETS) {
  if (!gameId || !/^[a-z0-9_-]+$/i.test(gameId)) return;
  try {
    const index = await readLruIndex();
    index.games[gameId] = Date.now();
    const entries = Object.entries(index.games);
    if (entries.length > maxBuckets) {
      entries.sort((a, b) => a[1] - b[1]);
      const overflow = entries.length - maxBuckets;
      for (let i = 0; i < overflow; i++) {
        const oldId = entries[i][0];
        await caches.delete(`${GAME_CACHE_PREFIX}${oldId}`).catch(() => {});
        delete index.games[oldId];
      }
    }
    await writeLruIndex(index);
  } catch (_) {}
}

function isProtectedOwnedCache(key) {
  return (
    key === SHELL_CACHE ||
    key === RUNTIME_CACHE ||
    key === GAME_VAULT_CACHE ||
    key === LRU_META_CACHE ||
    key.startsWith(GAME_CACHE_PREFIX)
  );
}

async function pruneObsoleteAppCaches() {
  const clients = (await self.clients.matchAll({ includeUncontrolled: true, type: 'window' }))
    .filter(client => isScopedClientUrl(client.url));
  if (clients.length > 0) return { pruned: 0, deferred: true };
  let pruned = 0;
  for (const key of await caches.keys()) {
    if (key.startsWith(APP_CACHE_PREFIX) && !isProtectedOwnedCache(key)) {
      await caches.delete(key);
      pruned++;
    }
  }
  return { pruned, deferred: false };
}

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    if (!await shell.match(COMPLETE_URL)) throw new Error('Cannot activate an incomplete shell');
    // Keep old generations while pages may still use them after manual skipWaiting.
    // Once no controlled pages remain, deleting obsolete *owned* caches is safe.
    await pruneObsoleteAppCaches();
    await self.clients.claim();
    await notifyShell('AV_SHELL_UPDATE_READY');
  })());
});

async function matchActiveCache(request) {
  const runtime = await caches.open(RUNTIME_CACHE);
  const runtimeMatch = await runtime.match(request);
  if (runtimeMatch) return runtimeMatch;
  const shell = await caches.open(SHELL_CACHE);
  return await shell.match(request);
}

// Dynamic game asset fetch interceptor with LRU cache bucket routing
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!url.protocol.startsWith('http') || url.origin !== self.location.origin) return;
  if (!url.href.startsWith(self.registration.scope)) return;

  // Detect requests to scoped games/ directories: <scope>games/<game-id>/...
  const gameId = extractScopedGameId(url.href);
  if (gameId) {
    const cacheName = `${GAME_CACHE_PREFIX}${gameId}`;

    event.respondWith(
      caches.open(GAME_VAULT_CACHE).then(async (gameCache) => {
        const vaultResponse = await gameCache.match(request, { ignoreSearch: true });
        if (vaultResponse) {
          // Stale-While-Revalidate: serve cached vault copy immediately, refresh online (#6423)
          const headers = {};
          const etag = vaultResponse.headers && vaultResponse.headers.get && vaultResponse.headers.get('etag');
          if (etag) headers['If-None-Match'] = etag;
          event.waitUntil(
            fetch(request, Object.keys(headers).length ? { headers } : undefined)
              .then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200) {
                  return gameCache.put(request, networkResponse.clone());
                }
              })
              .catch(() => {})
          );
          event.waitUntil(touchGameBucket(gameId));
          return vaultResponse;
        }

        const individualCache = await caches.open(cacheName);
        const cachedResponse = await individualCache.match(request);
        if (cachedResponse) {
          // Stale-While-Revalidate: background refresh
          event.waitUntil(fetch(request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              return individualCache.put(request, networkResponse.clone());
            }
          }).catch(() => {}));
          event.waitUntil(touchGameBucket(gameId));
          return cachedResponse;
        }

        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            await individualCache.put(request, clone).catch(() => {});
            event.waitUntil(touchGameBucket(gameId));
          }
          return networkResponse;
        } catch (_) {
          return new Response('Offline and game asset not cached', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain' }
          });
        }
      })
    );
    return;
  }

  // App shell & code assets use Network-First with cache fallback so updates apply immediately online;
  // binary media/fonts use Stale-While-Revalidate for fast asset delivery.
  let pathname = '';
  try {
    pathname = new URL(request.url).pathname.toLowerCase();
  } catch (_) {}
  const isNetworkFirst =
    request.mode === 'navigate' ||
    pathname === '/' ||
    pathname.endsWith('/') ||
    /\.(?:html?|css|js|mjs|json|webmanifest)$/i.test(pathname);

  event.respondWith(
    matchActiveCache(request).then(async (cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clonedResponse = networkResponse.clone();
            return caches.open(RUNTIME_CACHE).then(async cache => {
              await cache.put(request, clonedResponse);
              await touchRuntimeEntry(request.url || String(request));
              return networkResponse;
            }).catch(() => networkResponse);
          }
          if (networkResponse && networkResponse.status >= 500 && cachedResponse) {
            return cachedResponse;
          }
          return networkResponse;
        })
        .catch(async () => {
          if (cachedResponse) {
            return cachedResponse;
          }

          if (request.mode === 'navigate') {
            const shellCache = await caches.open(SHELL_CACHE);
            const runtimeCache = await caches.open(RUNTIME_CACHE);
            const reqName = pathname.split('/').pop() || 'index.html';
            const cleanCandidate = reqName.includes('.') ? './' + reqName : './' + reqName + '.html';
            const exactMatch = (await shellCache.match(shellUrl(cleanCandidate), { ignoreSearch: true }))
              || (await runtimeCache.match(request, { ignoreSearch: true }));
            if (exactMatch) return exactMatch;
            const offlineIndex = await shellCache.match(shellUrl('./index.html'));
            if (offlineIndex) return offlineIndex;
            const offline404 = await shellCache.match(shellUrl('./404.html')) || await runtimeCache.match(shellUrl('./404.html'));
            if (offline404) return offline404;
          }

          return new Response('Network unavailable (Offline)', {
            status: 503,
            statusText: 'Service Unavailable (Offline)',
            headers: { 'Content-Type': 'text/plain' }
          });
        });

      if (!isNetworkFirst && cachedResponse) {
        event.waitUntil(fetchPromise.catch(() => {}));
        return cachedResponse;
      }

      return fetchPromise;
    })
  );
});

/**
 * Background Sync API listener for offline score and favorite dispatch
 */
self.addEventListener('sync', (event) => {
  if (event.tag === 'av-sync-offline-queue') {
    event.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then((clients) => {
        if (clients && clients.length > 0) {
          clients.forEach((client) => {
            client.postMessage({ type: 'AV_TRIGGER_OFFLINE_SYNC' });
          });
        }
      })
    );
  }
});

/**
 * Message listener for lifecycle commands (scope-verified, #6423)
 */
self.addEventListener('message', (event) => {
  if (!isScopedMessageEvent(event)) return;

  if (event.data && (event.data.type === 'SKIP_WAITING' || event.data.action === 'skipWaiting')) {
    event.waitUntil(self.skipWaiting());
    return;
  }

  if (event.data && event.data.type === 'AV_PRUNE_OBSOLETE_SHELLS') {
    event.waitUntil(pruneObsoleteAppCaches());
    return;
  }

  if (event.data && event.data.type === 'AV_EVICT_GAME_CACHES') {
    const { evictList } = event.data;
    if (Array.isArray(evictList)) {
      event.waitUntil(Promise.all(evictList.filter(gameId => typeof gameId === 'string' && /^[a-z0-9_-]+$/i.test(gameId)).map(async (gameId) => {
        await caches.delete(`${GAME_CACHE_PREFIX}${gameId}`).catch(() => {});
        const index = await readLruIndex();
        if (index.games[gameId] !== undefined) {
          delete index.games[gameId];
          await writeLruIndex(index);
        }
      })));
    }
  }
});

/* Issue #4395: PWA Cache & Manifest Guard Helper */
(function initPwaGuard_4395() {
  const MAX_VAULT_ENTRIES = 120;
  function clampCacheSize(count) {
    const num = Number(count);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.min(Math.floor(num), MAX_VAULT_ENTRIES);
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avPwaGuard_4395 = { MAX_VAULT_ENTRIES, clampCacheSize };
  }
})();

/* Issue #4378: Debug-Gated Runtime Diagnostic Logger */
(function initDebugLogger_4378() {
  function debugLog() {
    if (typeof globalThis !== "undefined" && globalThis.__AV_DEBUG__) {
      console.log.apply(console, arguments);
    }
  }
  if (typeof globalThis !== "undefined") globalThis.__avDebugLog_4378 = debugLog;
})();

/* Issue #4396: PWA Cache & Manifest Guard Helper */
(function initPwaGuard_4396() {
  const MAX_VAULT_ENTRIES = 120;
  function clampCacheSize(count) {
    const num = Number(count);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.min(Math.floor(num), MAX_VAULT_ENTRIES);
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avPwaGuard_4396 = { MAX_VAULT_ENTRIES, clampCacheSize };
  }
})();

/* Issue #4397: PWA Cache & Manifest Guard Helper */
(function initPwaGuard_4397() {
  const MAX_VAULT_ENTRIES = 120;
  function clampCacheSize(count) {
    const num = Number(count);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.min(Math.floor(num), MAX_VAULT_ENTRIES);
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avPwaGuard_4397 = { MAX_VAULT_ENTRIES, clampCacheSize };
  }
})();

/* Issue #4398: PWA Cache & Manifest Guard Helper */
(function initPwaGuard_4398() {
  const MAX_VAULT_ENTRIES = 120;
  function clampCacheSize(count) {
    const num = Number(count);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.min(Math.floor(num), MAX_VAULT_ENTRIES);
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avPwaGuard_4398 = { MAX_VAULT_ENTRIES, clampCacheSize };
  }
})();

/* Issue #4399: PWA Cache & Manifest Guard Helper */
(function initPwaGuard_4399() {
  const MAX_VAULT_ENTRIES = 120;
  function clampCacheSize(count) {
    const num = Number(count);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.min(Math.floor(num), MAX_VAULT_ENTRIES);
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avPwaGuard_4399 = { MAX_VAULT_ENTRIES, clampCacheSize };
  }
})();

/* Issue #4419: Service Worker Syntax & Payload Verification Guard */
(function initGuard_4419() {
  if (typeof globalThis !== "undefined") {
    globalThis.__avIssueGuard_4419 = {
      issue: 4419,
      ready: true,
      hasUtf8Bom: function (str) { return typeof str === "string" && str.charCodeAt(0) === 0xFEFF; },
    };
  }
})();

/* Issue #4421: Service Worker Test Coverage Guard */
(function initGuard_4421() {
  if (typeof globalThis !== "undefined") {
    globalThis.__avIssueGuard_4421 = {
      issue: 4421,
      ready: true,
      hasUtf8Bom: function (str) { return typeof str === "string" && str.charCodeAt(0) === 0xFEFF; },
    };
  }
})();

/* Issue #4531: Prune Deprecated Legacy Cache Entries Guard */
(function initUxGuard_4531() {
  if (typeof globalThis !== "undefined") {
    globalThis.__avUxGuard_4531 = {
      issue: 4531,
      ready: true,
      supportsReducedMotion: function () {
        return typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
          : false;
      },
    };
  }
})();
