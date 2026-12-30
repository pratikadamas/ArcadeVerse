'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const lab = require('./feature.js');

function createStyle() {
  const values = {};
  return {
    values,
    setProperty(name, value) {
      if (value === null || value === '') delete values[name];
      else values[name] = value;
    },
    getPropertyValue(name) { return values[name] || ''; }
  };
}

function createElement(doc, tag) {
  const listeners = {};
  let ownText = '';
  return {
    tagName: tag.toUpperCase(),
    ownerDocument: doc,
    parentNode: null,
    children: [],
    attributes: {},
    style: createStyle(),
    className: '',
    value: '',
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
const selects = (root) => findAll(root, (node) => node.tagName === 'SELECT');
const rows = (root) => findAll(root, (node) => node.tagName === 'TBODY')[0].children;
const cells = (root, index) => rows(root)[index].children.map((cell) => cell.textContent);
const button = (root, label) => findAll(root, (node) => node.tagName === 'BUTTON' && node.textContent === label)[0];

function choose(root, index, state) {
  const select = selects(root)[index];
  select.value = state;
  select.fire('change');
}

test('zero, empty string, null and omitted are four different kinds', () => {
  assert.equal(lab.classify({ margin: 0 }, 'margin'), 'zero');
  assert.equal(lab.classify({ margin: '' }, 'margin'), 'empty');
  assert.equal(lab.classify({ margin: null }, 'margin'), 'null');
  assert.equal(lab.classify({}, 'margin'), 'omitted');
  assert.equal(lab.classify({ margin: 8 }, 'margin'), 'value');
});

test('an inherited key still counts as omitted', () => {
  assert.equal(lab.classify(Object.create({ margin: 4 }), 'margin'), 'omitted');
});

test('an explicit zero is never written or shown as missing or empty', () => {
  const row = lab.compare({ margin: 0 })[0];

  assert.equal(row.written, '"margin": 0');
  assert.equal(row.kind, 'Explicit zero');
  assert.equal(row.result, '0px');
});

test('empty and null clear the earlier value and omitted keeps it', () => {
  const [margin, border, padding] = lab.compare({ margin: '', border: null }, { margin: 12, border: 4, padding: 16 });

  assert.equal(margin.result, 'not set (cleared)');
  assert.equal(border.result, 'not set (cleared)');
  assert.equal(padding.result, '16px (kept)');
  assert.equal(margin.written, '"margin": ""');
  assert.equal(border.written, '"border": null');
  assert.equal(padding.written, 'no key');
});

test('the table shows one row per property with the example fixture', () => {
  const container = createContainer();
  lab.init(container);

  assert.equal(rows(container).length, lab.PROPERTIES.length);
  assert.deepEqual(cells(container, 0), ['margin', '"margin": 0', 'Explicit zero', '0px']);
  assert.equal(cells(container, 1)[2], 'Empty string');
  assert.equal(cells(container, 2)[2], 'Null');
  assert.equal(cells(container, 3)[2], 'Omitted');
});

test('changing a field updates its row, the readout and the preview style', () => {
  const container = createContainer();
  lab.init(container);
  const box = one(container, 'bec-box');

  choose(container, 2, 'zero');
  assert.equal(cells(container, 2)[3], '0px');
  assert.equal(box.style.getPropertyValue('padding'), '0px');
  assert.match(one(container, 'bec-readout').textContent, /2 explicit zero, 1 empty string, 0 null, 1 omitted, 0 numbers/);

  choose(container, 2, 'omitted');
  assert.equal(cells(container, 2)[1], 'no key');
  assert.equal(box.style.getPropertyValue('padding'), lab.EARLIER.padding + 'px');
});

test('reset brings back the example', () => {
  const container = createContainer();
  lab.init(container);
  const before = cells(container, 0);

  choose(container, 0, 'null');
  button(container, 'Reset example').fire('click');

  assert.deepEqual(cells(container, 0), before);
  assert.equal(selects(container)[0].value, 'zero');
});

test('init replaces an earlier instance and destroy removes it', () => {
  const container = createContainer();
  lab.init(container);
  lab.init(container);
  assert.equal(byClass(container, 'bec-controls').length, 1);

  lab.destroy(container);
  assert.equal(container.children.length, 0);
  assert.equal(container.className, '');
  assert.equal(lab.init(null), null);
});
