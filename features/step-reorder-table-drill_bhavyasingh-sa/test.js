'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const lab = require('./feature.js');

function createElement(doc, tag) {
  const listeners = {};
  let ownText = '';
  const el = {
    tagName: tag.toUpperCase(),
    ownerDocument: doc,
    parentNode: null,
    children: [],
    attributes: {},
    className: '',
    get textContent() {
      return ownText + this.children.map((child) => child.textContent).join('');
    },
    set textContent(value) {
      this.children.slice().forEach((child) => this.removeChild(child));
      ownText = String(value);
    },
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      // Browsers drop focus when the focused node leaves the document, even briefly.
      for (let node = doc.activeElement; node; node = node.parentNode) {
        if (node === child) doc.activeElement = null;
      }
      this.children.splice(this.children.indexOf(child), 1);
      child.parentNode = null;
      return child;
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((item) => item !== fn); },
    listeners(type) { return (listeners[type] || []).slice(); },
    click() {
      const event = { type: 'click', target: this };
      for (let node = this; node; node = node.parentNode) {
        node.listeners('click').forEach((fn) => fn(event));
      }
    },
    focus() { doc.activeElement = this; }
  };
  return el;
}

function createContainer() {
  const doc = { activeElement: null };
  doc.createElement = (tag) => createElement(doc, tag);
  return doc.createElement('div');
}

function findAll(node, predicate, found = []) {
  if (predicate(node)) found.push(node);
  node.children.forEach((child) => findAll(child, predicate, found));
  return found;
}

const byClass = (root, name) => findAll(root, (node) => node.className.split(' ').includes(name))[0];
const button = (root, label) => findAll(root, (node) => node.getAttribute('aria-label') === label)[0];
const resetButton = (root) => findAll(root, (node) => node.textContent === 'Reset example' && node.tagName === 'BUTTON')[0];
const rows = (root) => findAll(root, (node) => node.tagName === 'TBODY')[0].children;
const stepNames = (root) => rows(root).map((row) => row.children[1].textContent);
const positions = (root) => rows(root).map((row) => row.children[0].textContent);

function press(element) {
  element.focus();
  element.click();
}

const START = ['Install packages', 'Run lint', 'Run tests', 'Build app', 'Deploy'];

test('moveItem swaps with the neighbour and ignores moves off either end', () => {
  assert.deepEqual(lab.moveItem(['a', 'b', 'c'], 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(lab.moveItem(['a', 'b', 'c'], 1, 1), ['a', 'c', 'b']);
  assert.deepEqual(lab.moveItem(['a', 'b', 'c'], 0, -1), ['a', 'b', 'c']);
  assert.deepEqual(lab.moveItem(['a', 'b', 'c'], 2, 1), ['a', 'b', 'c']);
});

test('the example starts in order with the end controls marked unavailable', () => {
  const container = createContainer();
  lab.init(container);

  assert.deepEqual(stepNames(container), START);
  assert.equal(button(container, 'Move up: Install packages').getAttribute('aria-disabled'), 'true');
  assert.equal(button(container, 'Move down: Deploy').getAttribute('aria-disabled'), 'true');
  assert.equal(button(container, 'Move up: Run tests').getAttribute('aria-disabled'), 'false');
});

test('moving a row leaves focus on that row\'s reorder control', () => {
  const container = createContainer();
  lab.init(container);
  const up = button(container, 'Move up: Run tests');

  press(up);

  assert.deepEqual(stepNames(container), ['Install packages', 'Run tests', 'Run lint', 'Build app', 'Deploy']);
  assert.deepEqual(positions(container), ['1', '2', '3', '4', '5']);
  assert.equal(container.ownerDocument.activeElement, up);
});

test('focus stays on the control when the row reaches the end', () => {
  const container = createContainer();
  lab.init(container);
  const down = button(container, 'Move down: Build app');

  press(down);

  assert.equal(stepNames(container)[4], 'Build app');
  assert.equal(down.getAttribute('aria-disabled'), 'true');
  assert.equal(down.getAttribute('disabled'), null);
  assert.equal(container.ownerDocument.activeElement, down);
});

test('a move announces the step and its new position only', () => {
  const container = createContainer();
  lab.init(container);

  press(button(container, 'Move down: Run lint'));

  assert.equal(byClass(container, 'srt-live').textContent, 'Run lint moved down to position 3 of 5.');
  assert.match(byClass(container, 'srt-focus-note').textContent, /Move down.*Run lint/);
  assert.match(byClass(container, 'srt-skipped-note').textContent, /whole table is not read/);
});

test('pressing an end control changes nothing and says why', () => {
  const container = createContainer();
  lab.init(container);
  const up = button(container, 'Move up: Install packages');

  press(up);

  assert.deepEqual(stepNames(container), START);
  assert.equal(byClass(container, 'srt-live').textContent, 'Install packages is already first.');
  assert.equal(container.ownerDocument.activeElement, up);
});

test('only the last moved row is highlighted', () => {
  const container = createContainer();
  lab.init(container);

  press(button(container, 'Move down: Run lint'));
  press(button(container, 'Move up: Deploy'));

  const moved = rows(container).filter((row) => row.className === 'srt-moved');
  assert.deepEqual(moved.map((row) => row.children[1].textContent), ['Deploy']);
});

test('reset restores the starting order and clears the notes', () => {
  const container = createContainer();
  lab.init(container);
  press(button(container, 'Move down: Run lint'));

  press(resetButton(container));

  assert.deepEqual(stepNames(container), START);
  assert.equal(byClass(container, 'srt-live').textContent, 'Order reset.');
  assert.equal(rows(container).filter((row) => row.className === 'srt-moved').length, 0);
  assert.match(byClass(container, 'srt-focus-note').textContent, /Reset example/);
});

test('starting twice does not duplicate the table, and destroy removes it', () => {
  const container = createContainer();
  lab.init(container);
  lab.init(container);
  assert.equal(findAll(container, (node) => node.tagName === 'TABLE').length, 1);

  const body = findAll(container, (node) => node.tagName === 'TBODY')[0];
  lab.destroy(container);

  assert.equal(container.children.length, 0);
  assert.equal(body.listeners('click').length, 0);
});

test('init without a container does nothing', () => {
  assert.equal(lab.init(null), null);
});
