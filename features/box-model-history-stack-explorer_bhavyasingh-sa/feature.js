(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBoxModelHistory = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PROPERTIES = [
    { key: 'margin', css: 'margin' },
    { key: 'border', css: 'border-width' },
    { key: 'padding', css: 'padding' },
    { key: 'width', css: 'width' }
  ];
  var EXAMPLE = { margin: 12, border: 4, padding: 16, width: 240 };
  var LIMIT = 10;
  var MAX = 500;
  var instances = new Map();
  var created = 0;

  function createHistory(values, limit) {
    return { entries: [{ label: 'Starting values', values: values }], cursor: 0, limit: limit || LIMIT };
  }

  function sameValues(first, second) {
    return PROPERTIES.every(function (property) { return first[property.key] === second[property.key]; });
  }

  function push(history, values, label) {
    if (sameValues(history.entries[history.cursor].values, values)) return history;
    var entries = history.entries.slice(0, history.cursor + 1).concat({ label: label || 'Edit', values: values });
    if (entries.length > history.limit) entries = entries.slice(entries.length - history.limit);
    return { entries: entries, cursor: entries.length - 1, limit: history.limit };
  }

  function move(history, offset) {
    var cursor = Math.max(0, Math.min(history.entries.length - 1, history.cursor + offset));
    if (cursor === history.cursor) return history;
    return { entries: history.entries, cursor: cursor, limit: history.limit };
  }

  function undo(history) {
    return move(history, -1);
  }

  function redo(history) {
    return move(history, 1);
  }

  function parseValue(input) {
    var text = String(input).trim();
    if (!/^\d+$/.test(text)) return null;
    var number = Number(text);
    return number > MAX ? null : number;
  }

  function init(container) {
    if (!container) return null;
    destroy(container);

    created += 1;
    var prefix = 'bhs-' + created + '-';
    var doc = container.ownerDocument;
    var cleanups = [];
    var inputs = {};
    var history;

    function make(tag, className, text) {
      var element = doc.createElement(tag);
      if (className) element.className = className;
      if (text) element.textContent = text;
      return element;
    }

    function button(text) {
      var element = make('button', 'bhs-button', text);
      element.setAttribute('type', 'button');
      return element;
    }

    function listen(target, type, handler) {
      target.addEventListener(type, handler);
      cleanups.push(function () { target.removeEventListener(type, handler); });
    }

    container.className = 'bhs-root';

    var controls = make('div', 'bhs-controls');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Box values in pixels');
    PROPERTIES.forEach(function (property) {
      var field = make('div', 'bhs-field');
      var label = make('label', '', property.key + ' (px)');
      label.setAttribute('for', prefix + property.key);
      var input = make('input', 'bhs-input');
      input.setAttribute('type', 'text');
      input.setAttribute('inputmode', 'numeric');
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('id', prefix + property.key);
      field.appendChild(label);
      field.appendChild(input);
      controls.appendChild(field);
      inputs[property.key] = input;
    });

    var actions = make('div', 'bhs-actions');
    var undoButton = button('Undo');
    var redoButton = button('Redo');
    var reset = button('Reset example');
    [undoButton, redoButton, reset].forEach(function (element) { actions.appendChild(element); });

    var status = make('p', 'bhs-status');
    status.setAttribute('role', 'status');

    var panel = make('section', 'bhs-panel');
    panel.appendChild(make('h2', '', 'History (up to ' + LIMIT + ' steps)'));
    var position = make('p', 'bhs-position');
    var list = make('ol', 'bhs-list');
    panel.appendChild(position);
    panel.appendChild(list);

    var stage = make('div', 'bhs-stage');
    stage.setAttribute('aria-hidden', 'true');
    var box = make('div', 'bhs-box', 'Preview box');
    stage.appendChild(box);

    [controls, actions, status, panel, stage].forEach(function (element) {
      container.appendChild(element);
    });

    function render(message) {
      var values = history.entries[history.cursor].values;

      PROPERTIES.forEach(function (property) {
        inputs[property.key].value = String(values[property.key]);
        box.style.setProperty(property.css, values[property.key] + 'px');
      });

      list.textContent = '';
      history.entries.forEach(function (entry, index) {
        var mark = index === history.cursor ? ' (current)' : index > history.cursor ? ' (redo)' : '';
        var item = make('li', index > history.cursor ? 'bhs-step bhs-step-redo' : 'bhs-step', entry.label + mark);
        if (index === history.cursor) item.setAttribute('aria-current', 'step');
        list.appendChild(item);
      });

      position.textContent = 'Cursor at step ' + (history.cursor + 1) + ' of ' + history.entries.length;
      undoButton.disabled = history.cursor === 0;
      redoButton.disabled = history.cursor === history.entries.length - 1;
      status.textContent = message || '';
    }

    function commit(property) {
      var number = parseValue(inputs[property.key].value);
      if (number === null) {
        render('Use a whole number from 0 to ' + MAX + ' for ' + property.key + '.');
        return;
      }

      var current = history.entries[history.cursor].values;
      var values = {};
      PROPERTIES.forEach(function (item) { values[item.key] = current[item.key]; });
      values[property.key] = number;

      var stale = history.entries.length - 1 - history.cursor;
      var full = history.cursor + 1 === history.limit;
      var next = push(history, values, property.key + ' ' + current[property.key] + 'px to ' + number + 'px');
      if (next === history) {
        render();
        return;
      }
      history = next;

      var notes = [];
      if (stale) notes.push('Dropped ' + stale + (stale === 1 ? ' redo step.' : ' redo steps.'));
      if (full) notes.push('Removed the oldest step to stay within ' + history.limit + '.');
      render(notes.join(' '));
    }

    function restore() {
      history = createHistory(EXAMPLE, LIMIT);
      render();
    }

    PROPERTIES.forEach(function (property) {
      listen(inputs[property.key], 'change', function () { commit(property); });
    });
    listen(undoButton, 'click', function () {
      history = undo(history);
      render();
    });
    listen(redoButton, 'click', function () {
      history = redo(history);
      render();
    });
    listen(reset, 'click', restore);

    restore();

    var instance = {
      destroy: function () {
        cleanups.forEach(function (cleanup) { cleanup(); });
        cleanups = [];
        container.textContent = '';
        container.className = '';
        instances.delete(container);
      }
    };
    instances.set(container, instance);
    return instance;
  }

  function destroy(container) {
    if (container) {
      var instance = instances.get(container);
      if (instance) instance.destroy();
      return;
    }
    Array.from(instances.values()).forEach(function (item) { item.destroy(); });
  }

  return {
    MAX: MAX,
    createHistory: createHistory,
    push: push,
    undo: undo,
    redo: redo,
    parseValue: parseValue,
    init: init,
    destroy: destroy
  };
}));
