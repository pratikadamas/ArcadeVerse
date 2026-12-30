'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const NAVBAR_PATH = path.join(__dirname, '../../assets/js/navbar.js');

test('navbar.js exposes ArcadeNavbarLifecycle with idempotent init() and 10x leak-free destroy()', () => {
  const code = fs.readFileSync(NAVBAR_PATH, 'utf8');
  let activeListeners = 0;
  let activeObservers = 0;

  const mockTarget = {
    addEventListener: () => { activeListeners += 1; },
    removeEventListener: () => { activeListeners = Math.max(0, activeListeners - 1); }
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    AbortController,
    document: {
      documentElement: { setAttribute: () => {}, getAttribute: () => null },
      addEventListener: () => {},
      getElementById: () => null,
      querySelector: () => null
    },
    window: {
      addEventListener: () => {},
      location: { hostname: 'localhost', protocol: 'http:' }
    },
    navigator: {},
    module: { exports: {} },
    globalThis: null
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const lifecycle = sandbox.ArcadeNavbarLifecycle.createNavbarLifecycle();

  for (let cycle = 0; cycle < 10; cycle++) {
    const first = lifecycle.init((reg) => {
      reg.trackListener(mockTarget, 'scroll', () => {});
      reg.trackListener(mockTarget, 'keydown', () => {});
      reg.trackObserver({ disconnect: () => { activeObservers = Math.max(0, activeObservers - 1); } });
      activeObservers += 1;
    });
    assert.equal(first.state, 'INITIALIZED');
    assert.equal(first.alreadyInitialized, false);

    // Idempotent second init() must not stack duplicate listeners
    const second = lifecycle.init(() => {
      throw new Error('Should not re-run setup when already INITIALIZED');
    });
    assert.equal(second.alreadyInitialized, true);
    assert.equal(activeListeners, 2);
    assert.equal(activeObservers, 1);

    const destroyed = lifecycle.destroy();
    assert.equal(destroyed.state, 'DESTROYED');
    assert.equal(activeListeners, 0);
    assert.equal(activeObservers, 0);
    const counts = lifecycle.getCounts();
    assert.equal(counts.state, 'DESTROYED');
    assert.equal(counts.listeners, 0);
    assert.equal(counts.timers, 0);
    assert.equal(counts.observers, 0);
  }
});
