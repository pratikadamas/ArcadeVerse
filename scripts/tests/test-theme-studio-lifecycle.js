'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const STUDIO_PATH = path.join(__dirname, '../../assets/js/theme-studio.js');

test('theme-studio.js exposes idempotent init() and 10x leak-free destroy()', () => {
  const code = fs.readFileSync(STUDIO_PATH, 'utf8');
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
    module: { exports: {} },
    globalThis: null
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const studio = sandbox.module.exports;
  assert.equal(studio.getLifecycleState(), 'INITIALIZED');
  const baseline = activeListeners - 1;
  studio.destroy();
  assert.equal(activeListeners, baseline);

  for (let i = 0; i < 10; i++) {
    const r1 = studio.init();
    assert.equal(r1.state, 'INITIALIZED');
    assert.equal(r1.alreadyInitialized, false);
    assert.equal(activeListeners, baseline + 1);

    const r2 = studio.init();
    assert.equal(r2.alreadyInitialized, true);
    assert.equal(activeListeners, baseline + 1);

    const d = studio.destroy();
    assert.equal(d.state, 'DESTROYED');
    assert.equal(activeListeners, baseline);
  }
});
