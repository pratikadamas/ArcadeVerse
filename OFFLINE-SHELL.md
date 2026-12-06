# Offline shell generations

Bump CACHE_VERSION whenever required shell contents change. An install fetches all
required assets into staging, verifies them, copies a new generation, and writes a
completion marker last. Download or quota failure rejects installation and retains
the previous worker. An interrupted install may leave partial staging data; retry
rebuilds an uncommitted generation. Never reuse a committed name for changed assets.

Cache ownership includes registration scope. Activation deletes only obsolete owned
shell/runtime generations when no same-scope pages remain. Apply update sends
SKIP_WAITING: all tabs switch worker, only the initiating tab reloads once. Other
pages keep their document and can reload later; old caches remain until a future
activation without open pages. Legacy unscoped caches, game vaults, per-game caches,
and unrelated caches are retained. Failed updates show a retry action.

Run npm run test:sw. Browser smoke: serve over localhost, load online, wait for
installation, then reload offline. Serve a bumped version with one required asset
returning 503; offline reload must retain the previous shell. Restore the asset,
bump the generation, and apply the update with two open tabs. Only the initiating
tab should reload; game caches must remain. This requires no external API keys.
