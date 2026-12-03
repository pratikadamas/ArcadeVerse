const test = require('node:test');
const assert = require('node:assert');
const TabOrderAudit = require('../assets/js/tab-order-audit.js');

test('TabOrderAudit exports expected selector and classes', () => {
  assert.ok(typeof TabOrderAudit.FOCUSABLE_SELECTOR === 'string', 'Should export FOCUSABLE_SELECTOR string');
  assert.ok(typeof TabOrderAudit.sortFocusableSequence === 'function', 'Should export sortFocusableSequence');
  assert.ok(TabOrderAudit.TabOrderAuditEngine, 'Should export TabOrderAuditEngine class');
});

test('sortFocusableSequence prioritizes positive tabindex then DOM order', () => {
  const elA = { id: 'A', getAttribute: (attr) => (attr === 'tabindex' ? '2' : null) };
  const elB = { id: 'B', getAttribute: (attr) => (attr === 'tabindex' ? '1' : null) };
  const elC = { id: 'C', getAttribute: (attr) => (attr === 'tabindex' ? '0' : null) };
  const elD = { id: 'D', getAttribute: (attr) => null }; // default natural 0

  const sorted = TabOrderAudit.sortFocusableSequence([elA, elC, elB, elD]);

  // Order must be: elB (tabindex 1), elA (tabindex 2), elC (tabindex 0), elD (natural 0)
  assert.deepStrictEqual(sorted.map(x => x.id), ['B', 'A', 'C', 'D']);
});

test('sortFocusableSequence filters out negative tabindex (-1)', () => {
  const el1 = { id: '1', getAttribute: (attr) => null };
  const elNegative = { id: 'neg', getAttribute: (attr) => (attr === 'tabindex' ? '-1' : null) };
  const el2 = { id: '2', getAttribute: (attr) => (attr === 'tabindex' ? '0' : null) };

  const sorted = TabOrderAudit.sortFocusableSequence([el1, elNegative, el2]);
  assert.deepStrictEqual(sorted.map(x => x.id), ['1', '2']);
});

test('TabOrderAuditEngine enables, injects attributes, and cleanly disables with zero leftover DOM pollution', () => {
  const mockNode1 = {
    attrs: {},
    getAttribute: function(k) { return this.attrs[k] || null; },
    setAttribute: function(k, v) { this.attrs[k] = v; },
    removeAttribute: function(k) { delete this.attrs[k]; }
  };
  const mockNode2 = {
    attrs: {},
    getAttribute: function(k) { return this.attrs[k] || null; },
    setAttribute: function(k, v) { this.attrs[k] = v; },
    removeAttribute: function(k) { delete this.attrs[k]; }
  };

  const mockRoot = {
    querySelectorAll: (selector) => {
      if (selector === '[data-tab-audit-id]') {
        return [mockNode1, mockNode2].filter(n => n.attrs['data-tab-audit-id']);
      }
      return [mockNode1, mockNode2];
    }
  };

  const engine = new TabOrderAudit.TabOrderAuditEngine(mockRoot);
  assert.strictEqual(engine.isActive, false);

  engine.enableAudit();
  assert.strictEqual(engine.isActive, true);
  assert.strictEqual(mockNode1.attrs['data-tab-audit-id'], '1');
  assert.strictEqual(mockNode2.attrs['data-tab-audit-id'], '2');

  engine.disableAudit();
  assert.strictEqual(engine.isActive, false);
  assert.strictEqual(mockNode1.attrs['data-tab-audit-id'], undefined);
  assert.strictEqual(mockNode2.attrs['data-tab-audit-id'], undefined);
});

test('TabOrderAuditEngine toggleAudit inverts active state cleanly', () => {
  const mockRoot = { querySelectorAll: () => [] };
  const engine = new TabOrderAudit.TabOrderAuditEngine(mockRoot);

  const state1 = engine.toggleAudit();
  assert.strictEqual(state1, true);
  assert.strictEqual(engine.isActive, true);

  const state2 = engine.toggleAudit();
  assert.strictEqual(state2, false);
  assert.strictEqual(engine.isActive, false);
});
