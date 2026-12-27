'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FEATURE_PATH = path.join(__dirname, '../../features/hardware-arcade-bridge_pratikadamas/feature.js');

test('hardware-arcade-bridge exposes idempotent init() and 10x leak-free destroy()', () => {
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
      readyState: 'loading',
      addEventListener: trackAdd,
      removeEventListener: () => { activeListeners = Math.max(0, activeListeners - 1); },
      getElementById: () => null,
      querySelector: () => null
    },
    window: {
      addEventListener: trackAdd,
      removeEventListener: () => { activeListeners = Math.max(0, activeListeners - 1); }
    },
    navigator: {},
    module: { exports: {} },
    globalThis: null
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const bridge = sandbox.module.exports;
  assert.equal(bridge.getLifecycleState(), 'INITIALIZED');
  assert.equal(activeListeners, 1);
  bridge.destroy();
  assert.equal(activeListeners, 0);

  for (let i = 0; i < 10; i++) {
    const r1 = bridge.init();
    assert.equal(r1.state, 'INITIALIZED');
    assert.equal(r1.alreadyInitialized, false);
    assert.equal(activeListeners, 1);

    const r2 = bridge.init();
    assert.equal(r2.alreadyInitialized, true);
    assert.equal(activeListeners, 1);

    const d = bridge.destroy();
    assert.equal(d.state, 'DESTROYED');
    assert.equal(activeListeners, 0);
  }
});
