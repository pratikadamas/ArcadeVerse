/**
 * Automated tests for VirtualGrid dynamic row measurement, focus continuity,
 * dirty-item reconciliation, in-place resize, and scoped hydration (#6427).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { VirtualGrid } = require('../../assets/js/virtual-grid');

function makeNode(tag) {
  const attrs = {};
  const classes = new Set();
  const listeners = new Map();
  const children = [];
  const node = {
    tagName: tag.toUpperCase(),
    style: {},
    clientWidth: 1000,
    parentNode: null,
    children,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c)
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    removeAttribute: (k) => { delete attrs[k]; },
    appendChild: (c) => { c.parentNode = node; children.push(c); return c; },
    removeChild: (c) => {
      const idx = children.indexOf(c);
      if (idx !== -1) children.splice(idx, 1);
      c.parentNode = null;
      return c;
    },
    replaceChild: (next, prev) => {
      const idx = children.indexOf(prev);
      if (idx !== -1) {
        children[idx] = next;
        next.parentNode = node;
        prev.parentNode = null;
      }
      return prev;
    },
    contains: (other) => other === node || children.some((c) => c === other || (c.contains && c.contains(other))),
    querySelector: (sel) => {
      if (sel === '.virtual-grid-spacer') return children.find((c) => c.classList.contains('virtual-grid-spacer')) || null;
      if (sel === '.virtual-grid-items') return children.find((c) => c.classList.contains('virtual-grid-items')) || null;
      return children[0] || null;
    },
    getBoundingClientRect: () => ({ top: node._scrollTopOffset || 0, width: node.clientWidth }),
    addEventListener: (t, fn) => {
      if (!listeners.has(t)) listeners.set(t, []);
      listeners.get(t).push(fn);
    },
    removeEventListener: (t, fn) => {
      const arr = listeners.get(t) || [];
      const i = arr.indexOf(fn);
      if (i !== -1) arr.splice(i, 1);
    },
    _emit: (t, evt) => (listeners.get(t) || []).forEach((fn) => fn(evt)),
    focus: () => { node._focused = true; }
  };
  return node;
}

function makeEnv() {
  let computedStyleCalls = 0;
  let lucideRoots = [];
  let badgeRefreshes = 0;
  let rafQueue = [];
  let nextRaf = 1;
  let observerDisconnects = 0;
  const origWin = global.window;
  const origDoc = global.document;
  const origRaf = global.requestAnimationFrame;
  const origCaf = global.cancelAnimationFrame;
  const origRO = global.ResizeObserver;

  global.document = {
    documentElement: { clientHeight: 800 },
    activeElement: null,
    createElement: makeNode
  };
  global.requestAnimationFrame = (cb) => {
    const id = nextRaf++;
    rafQueue.push({ id, cb });
    return id;
  };
  global.cancelAnimationFrame = (id) => {
    rafQueue = rafQueue.filter((q) => q.id !== id);
  };
  global.window = {
    innerHeight: 800,
    scrollY: 0,
    scrollTo: () => {},
    getComputedStyle: () => {
      computedStyleCalls++;
      return { getPropertyValue: () => '300px' };
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    lucide: { createIcons: (opts) => lucideRoots.push(opts && opts.root ? opts.root : 'FULL_DOC') },
    PWACachePrewarmer: { refreshBadges: () => { badgeRefreshes++; } }
  };
  global.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe() {}
    unobserve() {}
    disconnect() { observerDisconnects++; }
  };

  return {
    getComputedStyleCalls: () => computedStyleCalls,
    getLucideRoots: () => lucideRoots,
    getBadgeRefreshes: () => badgeRefreshes,
    getObserverDisconnects: () => observerDisconnects,
    flushRaf: () => {
      const q = rafQueue.splice(0, rafQueue.length);
      q.forEach((x) => x.cb());
    },
    restore: () => {
      global.window = origWin;
      global.document = origDoc;
      global.requestAnimationFrame = origRaf;
      global.cancelAnimationFrame = origCaf;
      global.ResizeObserver = origRO;
    }
  };
}

test('680-item dataset keeps bounded active DOM nodes and caches getComputedStyle across scroll frames', () => {
  const env = makeEnv();
  try {
    const container = makeNode('div');
    const items = Array.from({ length: 680 }, (_, i) => ({ id: 'g' + i, title: 'Game ' + i }));
    const grid = new VirtualGrid({
      container,
      renderItem: (it) => { const el = makeNode('div'); el.textContent = it.title; return el; }
    });
    grid.init(container, items);
    const afterInitCalls = env.getComputedStyleCalls();
    assert.ok(grid.getActiveNodeCount() < 30, 'Active DOM nodes must remain bounded');

    for (let s = 1; s <= 5; s++) {
      container._scrollTopOffset = -s * 1200;
      grid.render();
    }
    assert.equal(env.getComputedStyleCalls(), afterInitCalls, 'Scroll frames must not call getComputedStyle');
    grid.destroy();
    assert.equal(env.getObserverDisconnects(), 1);
  } finally {
    env.restore();
  }
});

test('dynamic row-height prefix sums and O(log R) binary search handle variable heights', () => {
  const env = makeEnv();
  try {
    const container = makeNode('div');
    const items = Array.from({ length: 12 }, (_, i) => ({ id: 'r' + i }));
    const grid = new VirtualGrid({ container, mode: 'list', bufferRows: 0 });
    grid.init(container, items);
    grid._setRowHeight(0, 300);
    grid._setRowHeight(1, 500);
    grid._rebuildOffsets();
    assert.equal(grid._rowOffsets[0], 0);
    assert.equal(grid._rowOffsets[1], 300);
    assert.equal(grid._rowOffsets[2], 800);
    assert.equal(grid._findRowAtOffset(0), 0);
    assert.equal(grid._findRowAtOffset(299), 0);
    assert.equal(grid._findRowAtOffset(300), 1);
    assert.equal(grid._findRowAtOffset(799), 1);
    assert.equal(grid._findRowAtOffset(800), 2);
    grid.destroy();
  } finally {
    env.restore();
  }
});

test('focus pinning keeps focused card mounted offscreen and unmounts after focusout', () => {
  const env = makeEnv();
  try {
    const container = makeNode('div');
    const items = Array.from({ length: 100 }, (_, i) => ({ id: 'f' + i }));
    const grid = new VirtualGrid({ container, mode: 'list', bufferRows: 0 });
    grid.init(container, items);

    const firstInfo = grid.activeNodes.get('f0');
    assert.ok(firstInfo);
    grid._handleFocusIn({ target: firstInfo.el });

    container._scrollTopOffset = -5000;
    grid.render();
    assert.ok(grid.activeNodes.has('f0'), 'Focused card must stay pinned');
    assert.equal(firstInfo.el.getAttribute('data-virtual-pinned'), 'true');

    grid._handleFocusOut({ relatedTarget: null });
    assert.equal(grid.activeNodes.has('f0'), false, 'Card unmounts once focus leaves');
    grid.destroy();
  } finally {
    env.restore();
  }
});

test('updateItems(preserveScroll) reconciles dirty items and _handleResize repositions in place', () => {
  const env = makeEnv();
  try {
    const container = makeNode('div');
    const updates = [];
    const items = Array.from({ length: 30 }, (_, i) => ({ id: 'u' + i, plays: i }));
    const grid = new VirtualGrid({
      container,
      getItemVersion: (it) => it.plays,
      updateItem: (el, it) => updates.push(it.id + ':' + it.plays),
      renderItem: (it) => { const el = makeNode('div'); el.textContent = String(it.plays); return el; }
    });
    grid.init(container, items);
    const originalEl = grid.activeNodes.get('u0').el;

    const updated = items.slice();
    updated[0] = { id: 'u0', plays: 999 };
    grid.updateItems(updated, true);
    assert.deepEqual(updates, ['u0:999']);
    assert.equal(grid.activeNodes.get('u0').item.plays, 999);

    // Resize must reposition existing DOM node in place rather than clearing and recreating
    container.clientWidth = 650;
    grid.measureLayout({ force: true });
    grid.render({ force: true });
    assert.equal(grid.activeNodes.get('u0').el, originalEl);

    // Hydration must scope lucide.createIcons to newly mounted card roots
    assert.ok(env.getLucideRoots().length > 0);
    assert.ok(env.getLucideRoots().every((r) => r !== 'FULL_DOC'));

    env.flushRaf();
    assert.equal(env.getBadgeRefreshes(), 1);
    grid.destroy();
  } finally {
    env.restore();
  }
});

test('Zero unicode emojis in #6427 test suite', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(emojiRe.test(fs.readFileSync(__filename, 'utf8')), false);
});
