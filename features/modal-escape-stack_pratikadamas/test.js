'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  createEscapeStack,
  applyInertToBackground
} = require('./feature.js');

test('LIFO Escape stack pops strictly the topmost dialog and restores focus', () => {
  const stack = createEscapeStack();
  const closedOrder = [];
  let focusedA = 0;
  let focusedB = 0;

  const triggerA = { isConnected: true, focus: () => { focusedA += 1; } };
  const triggerB = { isConnected: true, focus: () => { focusedB += 1; } };

  stack.push({ id: 'modal-a', triggerEl: triggerA, onClose: () => closedOrder.push('a') });
  stack.push({ id: 'modal-b', triggerEl: triggerB, onClose: () => closedOrder.push('b') });
  assert.equal(stack.getStack().length, 2);

  stack.handleEscape();
  assert.deepEqual(closedOrder, ['b']);
  assert.equal(focusedB, 1);
  assert.equal(stack.getStack().length, 1);

  stack.handleEscape();
  assert.deepEqual(closedOrder, ['b', 'a']);
  assert.equal(focusedA, 1);
  assert.equal(stack.getStack().length, 0);
});

test('Disconnected trigger elements are not focused on pop', () => {
  const stack = createEscapeStack();
  let focused = 0;
  stack.push({
    id: 'detached',
    triggerEl: { isConnected: false, focus: () => { focused += 1; } }
  });
  stack.pop();
  assert.equal(focused, 0);
});

test('applyInertToBackground sets and clears aria-hidden and inert', () => {
  const attrs = new Map();
  const rootEl = {
    inert: false,
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (k) => attrs.delete(k)
  };
  const dialogEl = {
    inert: false,
    setAttribute: () => { throw new Error('Should not inert active dialog'); },
    removeAttribute: () => {}
  };

  applyInertToBackground([rootEl, dialogEl], dialogEl, true);
  assert.equal(attrs.get('aria-hidden'), 'true');
  assert.equal(rootEl.inert, true);

  applyInertToBackground([rootEl, dialogEl], dialogEl, false);
  assert.equal(attrs.has('aria-hidden'), false);
  assert.equal(rootEl.inert, false);
});

test('Repeated push/pop/clear cycles do not leak', () => {
  const stack = createEscapeStack();
  for (let i = 0; i < 50; i++) {
    stack.push({ id: 'm-' + i });
    stack.pop();
  }
  assert.equal(stack.getStack().length, 0);
});

test('Invalid inputs throw descriptive errors', () => {
  const stack = createEscapeStack();
  assert.throws(() => stack.push(null));
  assert.throws(() => stack.push({}));
});

test('Feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'feature.css'),
    path.join(__dirname, 'test.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
