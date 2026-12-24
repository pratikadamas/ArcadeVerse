'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var afb = require('../../features/a11y-flat-borders_pratikadamas/feature.js');

function createMockEnv(initialSaved) {
  var classes = {};
  var store = {};
  if (initialSaved !== undefined) store[afb.STORAGE_KEY] = initialSaved;

  var mockDoc = {
    body: {
      classList: {
        add: function (c) { classes[c] = true; },
        remove: function (c) { delete classes[c]; },
        contains: function (c) { return Boolean(classes[c]); }
      }
    }
  };

  var mockStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); }
  };

  return { doc: mockDoc, storage: mockStorage, store: store };
}

test('Default off state and class toggling behavior', function () {
  var env = createMockEnv();
  var ctrl = afb.createFlatBordersToggle({ document: env.doc, storage: env.storage });

  assert.equal(ctrl.isEnabled(), false);
  assert.equal(env.doc.body.classList.contains(afb.BODY_CLASS), false);

  assert.equal(ctrl.enable(), true);
  assert.equal(ctrl.isEnabled(), true);
  assert.equal(env.doc.body.classList.contains(afb.BODY_CLASS), true);

  assert.equal(ctrl.toggle(), false);
  assert.equal(ctrl.isEnabled(), false);
  assert.equal(env.doc.body.classList.contains(afb.BODY_CLASS), false);

  assert.equal(ctrl.toggle(), true);
  assert.equal(ctrl.isEnabled(), true);
  assert.equal(env.doc.body.classList.contains(afb.BODY_CLASS), true);

  ctrl.disable();
  assert.equal(ctrl.isEnabled(), false);
  assert.equal(env.doc.body.classList.contains(afb.BODY_CLASS), false);
});

test('localStorage persistence across sessions', function () {
  var env = createMockEnv('true');
  var ctrl = afb.createFlatBordersToggle({ document: env.doc, storage: env.storage });

  assert.equal(ctrl.isEnabled(), true);
  assert.equal(env.doc.body.classList.contains(afb.BODY_CLASS), true);

  ctrl.disable();
  assert.equal(env.store[afb.STORAGE_KEY], 'false');

  ctrl.enable();
  assert.equal(env.store[afb.STORAGE_KEY], 'true');
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'a11y-flat-borders_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'a11y-flat-borders_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-a11y-flat-borders.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});

