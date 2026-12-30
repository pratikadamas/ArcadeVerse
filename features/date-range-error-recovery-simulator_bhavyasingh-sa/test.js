'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const lab = require('./feature.js');

function createElement(doc, tag) {
  const listeners = {};
  let ownText = '';
  return {
    tagName: tag.toUpperCase(),
    ownerDocument: doc,
    parentNode: null,
    children: [],
    attributes: {},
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
    removeAttribute(name) { delete this.attributes[name]; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((item) => item !== fn); },
    listeners(type) { return (listeners[type] || []).slice(); },
    fire(type) {
      const event = { type, target: this, preventDefault() {} };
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
const button = (root, label) => findAll(root, (node) => node.tagName === 'BUTTON' && node.textContent === label)[0];

function submit(root, start, end) {
  const [first, second] = inputs(root);
  first.value = start;
  second.value = end;
  one(root, 'drr-form').fire('submit');
}

test('a real date is read and surrounding spaces are ignored', () => {
  assert.deepEqual(lab.parseDate(' 2024-02-29 ').date, { year: 2024, month: 2, day: 29 });
});

test('each kind of bad date gets its own recovery hint', () => {
  assert.match(lab.parseDate('').hint, /Enter a date/);
  assert.match(lab.parseDate('05/03/2026').hint, /year-month-day/);
  assert.match(lab.parseDate('2026-13-01').hint, /Month 13 does not exist/);
  assert.match(lab.parseDate('2026-02-30').hint, /2026-02 has 28 days/);
  assert.match(lab.parseDate('2026-04-00').hint, /2026-04 has 30 days/);
  assert.match(lab.parseDate('0000-01-01').hint, /Year 0000/);
  assert.equal(lab.parseDate('1900-02-29').ok, false);
  assert.equal(lab.parseDate('2000-02-29').ok, true);
});

test('a range counts both ends, across months and leap days', () => {
  assert.equal(lab.evaluate('2026-03-05', '2026-03-05').range.days, 1);
  assert.equal(lab.evaluate('2024-02-28', '2024-03-01').range.days, 3);
  assert.equal(lab.evaluate('0099-12-31', '0100-01-01').range.days, 2);
});

test('an end before the start is reported on the end field', () => {
  const result = lab.evaluate('2026-03-09', '2026-03-01');

  assert.equal(result.ok, false);
  assert.deepEqual(result.errors.map((error) => error.field), ['end']);
  assert.match(result.errors[0].hint, /on or after 2026-03-09/);
});

test('both fields report their own problem at once', () => {
  assert.deepEqual(lab.evaluate('soon', '').errors.map((error) => error.field), ['start', 'end']);
});

test('every invalid submission leaves the last valid preview in place', () => {
  const container = createContainer();
  lab.init(container);
  submit(container, '2026-06-01', '2026-06-10');
  const preview = one(container, 'drr-preview-value').textContent;
  assert.match(preview, /2026-06-01 to 2026-06-10, 10 days/);

  [['', ''], ['June 1', '2026-06-10'], ['2026-02-30', '2026-06-10'], ['2026-06-10', '2026-06-01']].forEach(([start, end]) => {
    submit(container, start, end);
    assert.equal(one(container, 'drr-preview-value').textContent, preview, start + ' / ' + end);
    assert.match(one(container, 'drr-status').textContent, /last valid range/);
  });
});

test('hints and aria-invalid follow the field and clear after a fix', () => {
  const container = createContainer();
  lab.init(container);
  const [start, end] = inputs(container);
  const hints = byClass(container, 'drr-hint');

  submit(container, '2026-02-30', '2026-03-10');
  assert.equal(start.getAttribute('aria-invalid'), 'true');
  assert.equal(end.getAttribute('aria-invalid'), null);
  assert.match(hints[0].textContent, /28 days/);
  assert.equal(hints[1].textContent, '');
  assert.equal(start.getAttribute('aria-describedby'), hints[0].getAttribute('id'));

  submit(container, '2026-02-28', '2026-03-10');
  assert.equal(start.getAttribute('aria-invalid'), null);
  assert.equal(hints[0].textContent, '');
});

test('the malformed cases run and never change the preview', () => {
  const container = createContainer();
  lab.init(container);
  const preview = one(container, 'drr-preview-value').textContent;

  assert.ok(lab.CASES.length >= 4);
  lab.CASES.forEach((item) => {
    button(container, item.label).fire('click');
    assert.equal(inputs(container)[0].value, item.start);
    assert.equal(one(container, 'drr-preview-value').textContent, preview, item.label);
    assert.ok(byClass(container, 'drr-hint').some((hint) => hint.textContent), item.label);
  });
});

test('reset brings back the example range and clears the hints', () => {
  const container = createContainer();
  lab.init(container);
  const first = one(container, 'drr-preview-value').textContent;

  submit(container, '2030-01-01', '2030-01-02');
  submit(container, 'x', 'y');
  button(container, 'Reset example').fire('click');

  assert.equal(one(container, 'drr-preview-value').textContent, first);
  assert.equal(inputs(container)[0].value, lab.EXAMPLE.start);
  assert.ok(byClass(container, 'drr-hint').every((hint) => !hint.textContent));
});

test('init replaces an earlier instance and destroy removes it', () => {
  const container = createContainer();
  lab.init(container);
  lab.init(container);
  assert.equal(byClass(container, 'drr-form').length, 1);

  lab.destroy(container);
  assert.equal(container.children.length, 0);
  assert.equal(container.className, '');
  assert.equal(lab.init(null), null);
});
