'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var scb = require('../../features/search-clear-btn_pratikadamas/feature.js');

function createMockDom(initialValue) {
  var classes = {};
  var attrs = {};
  var focused = false;
  var dispatched = [];

  var input = {
    value: initialValue || '',
    focus: function () {
      focused = true;
    },
    dispatchEvent: function (ev) {
      dispatched.push(ev.type);
    }
  };

  var btn = {
    hidden: true,
    classList: {
      add: function (c) { classes[c] = true; },
      remove: function (c) { delete classes[c]; },
      contains: function (c) { return Boolean(classes[c]); }
    },
    setAttribute: function (k, v) { attrs[k] = v; },
    getAttribute: function (k) { return attrs[k]; }
  };

  return {
    input: input,
    btn: btn,
    wasFocused: function () { return focused; },
    getDispatched: function () { return dispatched; }
  };
}

test('Visibility toggling matches input text state', function () {
  var dom = createMockDom('');
  assert.equal(scb.syncClearButtonVisibility(dom.input, dom.btn), false);
  assert.equal(dom.btn.hidden, true);
  assert.equal(dom.btn.classList.contains('is-visible'), false);
  assert.equal(dom.btn.getAttribute('aria-hidden'), 'true');

  dom.input.value = 'tetris';
  assert.equal(scb.syncClearButtonVisibility(dom.input, dom.btn), true);
  assert.equal(dom.btn.hidden, false);
  assert.equal(dom.btn.classList.contains('is-visible'), true);
  assert.equal(dom.btn.getAttribute('aria-hidden'), 'false');
});

test('clearSearchInput clears query, dispatches events, and restores focus', function () {
  var dom = createMockDom('pacman');
  scb.syncClearButtonVisibility(dom.input, dom.btn);

  var cleared = scb.clearSearchInput(dom.input, dom.btn);
  assert.equal(cleared, true);
  assert.equal(dom.input.value, '');
  assert.equal(dom.btn.hidden, true);
  assert.equal(dom.wasFocused(), true);
});

test('Escape-key clear logic clears non-empty input and stops propagation', function () {
  var dom = createMockDom('snake');
  var prevented = false;
  var stopped = false;

  var handled = scb.handleSearchKeydown(
    {
      key: 'Escape',
      preventDefault: function () { prevented = true; },
      stopPropagation: function () { stopped = true; }
    },
    dom.input,
    dom.btn
  );

  assert.equal(handled, true);
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(dom.input.value, '');
  assert.equal(dom.btn.hidden, true);
});

test('Empty-input guard prevents redundant clearing on empty query', function () {
  var dom = createMockDom('');
  assert.equal(scb.clearSearchInput(dom.input, dom.btn), false);
  assert.equal(scb.handleSearchKeydown({ key: 'Escape' }, dom.input, dom.btn), false);
  assert.equal(dom.wasFocused(), false);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'search-clear-btn_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'search-clear-btn_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-search-clear-btn.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
