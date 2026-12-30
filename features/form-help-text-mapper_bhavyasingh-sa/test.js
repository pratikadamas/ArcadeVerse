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
    value: '',
    checked: false,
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
    hasAttribute(name) { return name in this.attributes; },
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
  return el;
}

function createContainer(doc = { }) {
  doc.createElement = doc.createElement || ((tag) => createElement(doc, tag));
  return doc.createElement('div');
}

function findAll(node, predicate, found = []) {
  if (predicate(node)) found.push(node);
  node.children.forEach((child) => findAll(child, predicate, found));
  return found;
}

const byId = (root, id) => findAll(root, (node) => node.getAttribute('id') === id);
const inputs = (root) => findAll(root, (node) => node.tagName === 'INPUT' && node.getAttribute('type') === 'text');
const accessibleName = (root, input) => findAll(root, (node) => node.tagName === 'LABEL' && node.getAttribute('for') === input.getAttribute('id'))[0].textContent;
const describedBy = (input) => (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
const textOf = (root, id) => byId(root, id)[0].textContent;
const byClass = (root, name) => findAll(root, (node) => node.className.split(' ').includes(name));
const resetButton = (root) => findAll(root, (node) => node.tagName === 'BUTTON' && node.textContent === 'Reset example')[0];

function toggle(root, field, text, checked) {
  const box = findAll(root, (node) => node.getAttribute('data-field') === field && node.getAttribute('data-text') === text)[0];
  box.checked = checked;
  box.fire('change');
}

test('joinIds keeps the given order and never repeats an id', () => {
  assert.equal(lab.joinIds(['hint', 'error'], ['error', 'hint', 'error']), 'hint error');
  assert.equal(lab.joinIds(['hint', 'error'], []), '');
});

test('two fields share one error element and keep their own names', () => {
  const container = createContainer();
  lab.init(container);
  const [start, end] = inputs(container);
  const shared = describedBy(start).filter((id) => describedBy(end).includes(id));

  assert.equal(shared.length, 1);
  assert.equal(byId(container, shared[0]).length, 1);
  assert.equal(accessibleName(container, start), 'Start date');
  assert.equal(accessibleName(container, end), 'End date');
});

test('each description is the field\'s own hint followed by the shared error', () => {
  const container = createContainer();
  lab.init(container);
  const [start, end] = inputs(container);
  const read = (input) => describedBy(input).map((id) => textOf(container, id));

  assert.deepEqual(read(start), ['Enter the day you arrive.', 'The end date must be after the start date.']);
  assert.deepEqual(read(end), ['Enter the day you leave.', 'The end date must be after the start date.']);
});

test('unlinking the error from one field leaves the other linked', () => {
  const container = createContainer();
  lab.init(container);
  const [start, end] = inputs(container);
  const errorId = describedBy(start)[1];

  toggle(container, 'start', 'error', false);

  assert.equal(describedBy(start).includes(errorId), false);
  assert.equal(start.hasAttribute('aria-invalid'), false);
  assert.equal(describedBy(end).includes(errorId), true);
  assert.equal(end.getAttribute('aria-invalid'), 'true');
  assert.equal(byId(container, errorId)[0].hasAttribute('hidden'), false);
});

test('the error is hidden once no field points to it, and relinking does not duplicate it', () => {
  const container = createContainer();
  lab.init(container);
  const [start] = inputs(container);
  const original = describedBy(start);
  const errorId = original[1];

  toggle(container, 'start', 'error', false);
  toggle(container, 'end', 'error', false);
  assert.equal(byId(container, errorId)[0].hasAttribute('hidden'), true);

  toggle(container, 'start', 'error', true);
  toggle(container, 'start', 'error', true);

  assert.deepEqual(describedBy(start), original);
  assert.equal(byId(container, errorId).length, 1);
});

test('a field with nothing linked has no aria-describedby at all', () => {
  const container = createContainer();
  lab.init(container);
  const [start] = inputs(container);

  toggle(container, 'start', 'startHint', false);
  toggle(container, 'start', 'error', false);

  assert.equal(start.hasAttribute('aria-describedby'), false);
  assert.match(byClass(container, 'fhm-readout')[0].textContent, /aria-describedbynot set/);
});

test('the inspector shows the name, ids and how many fields use the error', () => {
  const container = createContainer();
  lab.init(container);
  const [start] = inputs(container);

  const readout = byClass(container, 'fhm-readout')[0].textContent;
  assert.match(readout, /Accessible nameStart date/);
  assert.ok(readout.includes(start.getAttribute('aria-describedby')));
  assert.match(byClass(container, 'fhm-summary')[0].textContent, /appears 1 time.*used by 2 fields/i);

  toggle(container, 'end', 'error', false);
  assert.match(byClass(container, 'fhm-summary')[0].textContent, /used by 1 field\./i);
});

test('two examples on one page never share ids', () => {
  const doc = {};
  const first = createContainer(doc);
  const second = createContainer(doc);
  lab.init(first);
  lab.init(second);

  assert.notEqual(inputs(first)[0].getAttribute('id'), inputs(second)[0].getAttribute('id'));
  lab.destroy();
});

test('reset restores the starting links and typed values', () => {
  const container = createContainer();
  lab.init(container);
  const [start] = inputs(container);
  const original = describedBy(start);
  start.value = '1 Jan';
  toggle(container, 'start', 'error', false);

  resetButton(container).fire('click');

  assert.equal(start.value, '');
  assert.deepEqual(describedBy(start), original);
});

test('destroy removes the example and its listeners', () => {
  const container = createContainer();
  lab.init(container);
  const reset = resetButton(container);

  lab.destroy(container);

  assert.equal(container.children.length, 0);
  assert.equal(reset.listeners('click').length, 0);
});

test('init without a container does nothing', () => {
  assert.equal(lab.init(null), null);
});
