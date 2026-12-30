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
    rect: { left: 0, top: 0, right: 0, bottom: 0 },
    get firstChild() { return this.children[0] || null; },
    get textContent() {
      return ownText + this.children.map((child) => child.textContent).join('');
    },
    set textContent(value) {
      this.children.forEach((child) => { child.parentNode = null; });
      this.children = [];
      ownText = String(value);
    },
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      this.children.splice(this.children.indexOf(child), 1);
      child.parentNode = null;
      return child;
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; },
    hasAttribute(name) { return name in this.attributes; },
    removeAttribute(name) { delete this.attributes[name]; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((item) => item !== fn); },
    dispatch(type, extra) {
      const event = Object.assign({ type, target: this }, extra);
      for (let node = this; node; node = node.parentNode) {
        (node.listeners(type)).forEach((fn) => fn(event));
      }
    },
    listeners(type) { return (listeners[type] || []).slice(); },
    getBoundingClientRect() { return this.rect; },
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
const buttonNamed = (root, text) => findAll(root, (node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const items = (list) => list.children.map((child) => child.textContent);

test('the active panel is part of the tab order', () => {
  const container = createContainer();
  lab.init(container);

  assert.deepEqual(items(byClass(container, 'ipd-order')), ['Before panel', 'Note', 'Save', 'Delete', 'After panel']);
});

test('the inert panel contributes no controls to the tab order', () => {
  const container = createContainer();
  lab.init(container);
  const toggle = buttonNamed(container, 'Make panel inert');

  toggle.dispatch('click');

  assert.equal(byClass(container, 'ipd-panel').hasAttribute('inert'), true);
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(items(byClass(container, 'ipd-order')), ['Before panel', 'After panel']);
  assert.match(byClass(container, 'ipd-status').textContent, /inert.*2 controls/i);
});

test('toggling again puts the panel controls back', () => {
  const container = createContainer();
  lab.init(container);
  const toggle = buttonNamed(container, 'Make panel inert');

  toggle.dispatch('click');
  toggle.dispatch('click');

  assert.equal(byClass(container, 'ipd-panel').hasAttribute('inert'), false);
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  assert.equal(items(byClass(container, 'ipd-order')).length, 5);
});

test('keyboard, focus and pointer events are logged with where they arrived', () => {
  const container = createContainer();
  lab.init(container);
  const save = buttonNamed(container, 'Save');

  save.dispatch('focusin');
  save.dispatch('keydown', { key: 'Enter' });
  save.dispatch('click');

  assert.deepEqual(items(byClass(container, 'ipd-log')), [
    'focus arrived on Save (inside the panel)',
    'key Enter on Save (inside the panel)',
    'click on Save (inside the panel)'
  ]);
});

test('a space bar press is named in the log', () => {
  const container = createContainer();
  lab.init(container);

  buttonNamed(container, 'Before panel').dispatch('keydown', { key: ' ' });

  assert.deepEqual(items(byClass(container, 'ipd-log')), ['key Space on Before panel (outside the panel)']);
});

test('a pointer press over the inert panel is reported as reaching the stage', () => {
  const container = createContainer();
  lab.init(container);
  byClass(container, 'ipd-panel').rect = { left: 10, top: 10, right: 100, bottom: 100 };
  buttonNamed(container, 'Make panel inert').dispatch('click');

  byClass(container, 'ipd-stage').dispatch('pointerdown', { clientX: 50, clientY: 50 });
  byClass(container, 'ipd-stage').dispatch('pointerdown', { clientX: 500, clientY: 500 });

  assert.deepEqual(items(byClass(container, 'ipd-log')), [
    'pointerdown over the inert panel reached only the stage behind it',
    'pointerdown on the stage (outside the panel)'
  ]);
});

test('the log keeps only the latest entries', () => {
  const container = createContainer();
  lab.init(container);
  const save = buttonNamed(container, 'Save');

  for (let i = 0; i < 40; i += 1) save.dispatch('keydown', { key: String(i) });

  const log = items(byClass(container, 'ipd-log'));
  assert.equal(log.length, 25);
  assert.equal(log[24], 'key 39 on Save (inside the panel)');
});

test('reset restores the starting example', () => {
  const container = createContainer();
  lab.init(container);
  const note = findAll(container, (node) => node.tagName === 'INPUT')[0];
  note.value = 'draft';
  buttonNamed(container, 'Make panel inert').dispatch('click');
  buttonNamed(container, 'Save').dispatch('click');

  buttonNamed(container, 'Reset example').dispatch('click');

  assert.equal(note.value, '');
  assert.equal(byClass(container, 'ipd-panel').hasAttribute('inert'), false);
  assert.equal(items(byClass(container, 'ipd-log')).length, 0);
  assert.equal(items(byClass(container, 'ipd-order')).length, 5);
});

test('starting twice does not duplicate the example, and destroy removes it', () => {
  const container = createContainer();
  lab.init(container);
  lab.init(container);
  assert.equal(findAll(container, (node) => node.tagName === 'BUTTON' && node.textContent === 'Save').length, 1);

  const stage = byClass(container, 'ipd-stage');
  lab.destroy(container);

  assert.equal(container.children.length, 0);
  assert.equal(container.className, '');
  assert.equal(stage.listeners('keydown').length, 0);
});

test('init without a container does nothing', () => {
  assert.equal(lab.init(null), null);
});
