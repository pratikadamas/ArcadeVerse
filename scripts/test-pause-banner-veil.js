const test = require('node:test');
const assert = require('node:assert/strict');
const { formatHints, createPauseVeil } = require('../assets/js/pause-banner-veil.js');

function makeElement(tagName) {
  const listeners = new Map();
  return {
    tagName,
    children: [],
    attributes: {},
    style: { position: '' },
    hidden: false,
    tabIndex: -1,
    textContent: '',
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    hasAttribute(name) {
      return Object.hasOwn(this.attributes, name);
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
    addEventListener(type, callback) {
      listeners.set(type, callback);
    },
    removeEventListener(type, callback) {
      if (listeners.get(type) === callback) listeners.delete(type);
    },
    dispatch(type, event) {
      const callback = listeners.get(type);
      if (callback) callback(event);
    },
    listenerCount(type) {
      return listeners.has(type) ? 1 : 0;
    },
    focus() {
      this.focused = true;
    },
    remove() {
      this.removed = true;
    }
  };
}

function installDocument() {
  const listeners = new Map();
  global.document = {
    activeElement: null,
    createElement: makeElement,
    addEventListener(type, callback) {
      listeners.set(type, callback);
    },
    removeEventListener(type, callback) {
      if (listeners.get(type) === callback) listeners.delete(type);
    },
    dispatch(type, event) {
      const callback = listeners.get(type);
      if (callback) callback(event);
    },
    listenerCount(type) {
      return listeners.has(type) ? 1 : 0;
    }
  };
  return global.document;
}

test('Pause veil toggles state, restores stage focus, and releases listeners', (t) => {
  const doc = installDocument();
  t.after(() => delete global.document);
  const hints = formatHints([]);
  assert.equal(hints.length, 3);

  const stage = makeElement('section');
  doc.activeElement = makeElement('button');
  let resumed = 0;
  const veil = createPauseVeil(stage, { onResume: () => { resumed++; } });
  const veilNode = stage.children[0];
  const resumeButton = stage.children[0].children[0].children[2];

  assert.equal(veil.isPaused(), false);
  assert.equal(resumeButton.listenerCount('click'), 1);
  assert.equal(veil.pause(), true);
  assert.equal(veil.isPaused(), true);
  assert.equal(stage.attributes.tabindex, '-1');
  assert.equal(doc.listenerCount('keydown'), 1);
  assert.equal(veil.pause(), false);
  resumeButton.dispatch('click');
  assert.equal(veil.isPaused(), false);
  assert.equal(stage.focused, true);
  assert.equal(doc.listenerCount('keydown'), 0);
  assert.equal(resumed, 1);
  veil.destroy();
  assert.equal(resumeButton.listenerCount('click'), 0);
  assert.equal(stage.attributes.tabindex, undefined);
  assert.equal(veilNode.removed, true);
  assert.equal(doc.listenerCount('keydown'), 0);
});

test('Escape resumes a paused game and destroy removes active listeners', (t) => {
  const doc = installDocument();
  t.after(() => delete global.document);
  const stage = makeElement('section');
  const veil = createPauseVeil(stage);
  const resumeButton = stage.children[0].children[0].children[2];
  let prevented = false;

  veil.pause();
  doc.dispatch('keydown', {
    key: 'Escape',
    shiftKey: true,
    preventDefault() {
      prevented = true;
    }
  });
  assert.equal(prevented, false);
  assert.equal(veil.isPaused(), true);

  doc.dispatch('keydown', {
    key: 'Tab',
    preventDefault() {
      prevented = true;
    }
  });
  assert.equal(prevented, true);
  assert.equal(resumeButton.focused, true);

  prevented = false;
  const escapeEvent = {
    key: 'Escape',
    shiftKey: false,
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {
      this.stopped = true;
    }
  };
  doc.dispatch('keydown', escapeEvent);

  assert.equal(prevented, true);
  assert.equal(escapeEvent.stopped, true);
  assert.equal(veil.isPaused(), false);
  assert.equal(stage.focused, true);
  assert.equal(doc.listenerCount('keydown'), 0);

  veil.pause();
  veil.destroy();
  assert.equal(doc.listenerCount('keydown'), 0);
  assert.equal(resumeButton.listenerCount('click'), 0);
  assert.equal(veil.resume(), false);
});

test('Escape can pass through to the host pause and exit shortcut', (t) => {
  const doc = installDocument();
  t.after(() => delete global.document);
  const stage = makeElement('section');
  const veil = createPauseVeil(stage, { shouldResumeOnEscape: () => false });
  let prevented = false;

  veil.pause();
  doc.dispatch('keydown', {
    key: 'Escape',
    shiftKey: false,
    preventDefault() {
      prevented = true;
    }
  });

  assert.equal(prevented, false);
  assert.equal(veil.isPaused(), true);
  veil.destroy();
  assert.equal(doc.listenerCount('keydown'), 0);
});
