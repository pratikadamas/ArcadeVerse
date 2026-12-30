'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const lab = require('./feature.js');

function createElement(doc, tag) {
  const listeners = {};
  let ownText = '';
  const values = {};
  return {
    tagName: tag.toUpperCase(),
    ownerDocument: doc,
    parentNode: null,
    children: [],
    attributes: {},
    style: {
      setProperty(name, value) { values[name] = value; },
      getPropertyValue(name) { return values[name] || ''; }
    },
    className: '',
    value: '',
    disabled: false,
    get textContent() {
      return ownText + this.children.map((child) => child.textContent).join('');
    },
    set textContent(value) {
      this.children.forEach((child) => { child.parentNode = null; });
      this.children = [];
      ownText = String(value);
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; },
    removeAttribute(name) { delete this.attributes[name]; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((item) => item !== fn); },
    listeners(type) { return (listeners[type] || []).slice(); },
    fire(type) {
      const event = { type, target: this };
      for (let node = this; node; node = node.parentNode) {
        node.listeners(type).forEach((fn) => fn(event));
      }
    }
  };
}

function createContainer() {
  const doc = {};
  doc.createElement = (tag) => createElement(doc, tag);
  return doc.createElement('div');
}

function findAll(node, predicate, found = []) {
  if (predicate(node)) found.push(node);
  node.children.forEach((child) => findAll(child, predicate, found));
  return found;
}

const byClass = (root, name) => findAll(root, (node) => node.className.split(' ').includes(name));
const one = (root, name) => byClass(root, name)[0];
const inputs = (root) => findAll(root, (node) => node.tagName === 'INPUT');
const steps = (root) => findAll(root, (node) => node.tagName === 'LI');
const button = (root, label) => findAll(root, (node) => node.tagName === 'BUTTON' && node.textContent === label)[0];

function edit(root, index, value) {
  const input = inputs(root)[index];
  input.value = value;
  input.fire('change');
}

const values = (margin) => ({ margin, border: 4, padding: 16, width: 240 });
const margins = (history) => history.entries.map((entry) => entry.values.margin);

function filled(limit, ...list) {
  return list.reduce((history, margin) => lab.push(history, values(margin)), lab.createHistory(values(0), limit));
}

test('a new edit after undo drops only the stale redo branch', () => {
  const undone = lab.undo(lab.undo(filled(10, 1, 2, 3)));
  const next = lab.push(undone, values(9));

  assert.deepEqual(margins(next), [0, 1, 9]);
  assert.equal(next.cursor, 2);
  assert.deepEqual(lab.redo(next), next);
});

test('undo and redo move the cursor and stop at both ends', () => {
  let history = filled(10, 1);

  history = lab.undo(lab.undo(history));
  assert.equal(history.cursor, 0);
  history = lab.redo(lab.redo(history));
  assert.equal(history.cursor, 1);
  assert.deepEqual(margins(history), [0, 1]);
});

test('the stack never grows past its limit and drops the oldest step', () => {
  const history = filled(3, 1, 2, 3, 4);

  assert.deepEqual(margins(history), [2, 3, 4]);
  assert.equal(history.cursor, 2);
});

test('writing the current values again adds nothing and keeps redo', () => {
  const undone = lab.undo(filled(10, 1, 2));

  assert.equal(lab.push(undone, values(1)), undone);
});

test('only whole numbers from 0 to the maximum are accepted', () => {
  assert.equal(lab.parseValue(' 0 '), 0);
  assert.equal(lab.parseValue(String(lab.MAX)), lab.MAX);
  ['', '-1', '1.5', 'ten', '1e2', String(lab.MAX + 1)].forEach((text) => assert.equal(lab.parseValue(text), null, text));
});

test('the list marks the cursor and the redo steps', () => {
  const container = createContainer();
  lab.init(container);
  edit(container, 0, '20');
  edit(container, 2, '8');
  button(container, 'Undo').fire('click');

  const list = steps(container);
  assert.equal(list.length, 3);
  assert.equal(one(container, 'bhs-position').textContent, 'Cursor at step 2 of 3');
  assert.equal(list[1].getAttribute('aria-current'), 'step');
  assert.match(list[1].textContent, /current/);
  assert.match(list[2].textContent, /redo/);
  assert.equal(list[0].getAttribute('aria-current'), null);
  assert.equal(inputs(container)[2].value, '16');
});

test('editing after undo says how many redo steps were dropped', () => {
  const container = createContainer();
  lab.init(container);
  edit(container, 0, '20');
  edit(container, 0, '30');
  button(container, 'Undo').fire('click');
  button(container, 'Undo').fire('click');
  assert.equal(button(container, 'Undo').disabled, true);

  edit(container, 1, '2');

  assert.equal(steps(container).length, 2);
  assert.match(one(container, 'bhs-status').textContent, /Dropped 2 redo steps/);
  assert.equal(button(container, 'Redo').disabled, true);
});

test('a bad value adds no step and restores the field', () => {
  const container = createContainer();
  lab.init(container);
  edit(container, 0, '-5');

  assert.equal(steps(container).length, 1);
  assert.equal(inputs(container)[0].value, '12');
  assert.match(one(container, 'bhs-status').textContent, /whole number/);
});

test('the preview follows the cursor and reset returns to one step', () => {
  const container = createContainer();
  lab.init(container);
  const box = one(container, 'bhs-box');
  edit(container, 0, '20');
  assert.equal(box.style.getPropertyValue('margin'), '20px');

  button(container, 'Undo').fire('click');
  assert.equal(box.style.getPropertyValue('margin'), '12px');

  button(container, 'Reset example').fire('click');
  assert.equal(steps(container).length, 1);
  assert.equal(one(container, 'bhs-position').textContent, 'Cursor at step 1 of 1');
});

test('init replaces an earlier instance and destroy removes it', () => {
  const container = createContainer();
  lab.init(container);
  lab.init(container);
  assert.equal(byClass(container, 'bhs-controls').length, 1);

  lab.destroy(container);
  assert.equal(container.children.length, 0);
  assert.equal(container.className, '');
  assert.equal(lab.init(null), null);
});
