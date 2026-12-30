'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FEATURE_PATH = path.join(__dirname, '../../features/playlist-share-engine_pratikadamas/feature.js');

test('playlist-share-engine exposes idempotent init() and 10x leak-free destroy()', () => {
  const code = fs.readFileSync(FEATURE_PATH, 'utf8');
  let activeListeners = 0;

  const trackAdd = (_t, _h, opts) => {
    activeListeners += 1;
    if (opts && opts.signal) {
      opts.signal.addEventListener('abort', () => {
        activeListeners = Math.max(0, activeListeners - 1);
      }, { once: true });
    }
  };

  const sandbox = {
    console,
    AbortController,
    document: {
      addEventListener: trackAdd,
      removeEventListener: () => { activeListeners = Math.max(0, activeListeners - 1); },
      getElementById: () => null
    },
    window: {
      addEventListener: trackAdd,
      removeEventListener: () => { activeListeners = Math.max(0, activeListeners - 1); },
      location: { hash: '' }
    },
    module: { exports: {} },
    globalThis: null
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const engine = sandbox.module.exports;
  // Auto-init ran on load; destroy first to start clean cycle
  assert.equal(engine.getLifecycleState(), 'INITIALIZED');
  assert.equal(activeListeners, 2);
  engine.destroy();
  assert.equal(activeListeners, 0);

  for (let i = 0; i < 10; i++) {
    const r1 = engine.init();
    assert.equal(r1.state, 'INITIALIZED');
    assert.equal(r1.alreadyInitialized, false);
    assert.equal(activeListeners, 2);

    const r2 = engine.init();
    assert.equal(r2.alreadyInitialized, true);
    assert.equal(activeListeners, 2);

    const d = engine.destroy();
    assert.equal(d.state, 'DESTROYED');
    assert.equal(activeListeners, 0);
  }
});
