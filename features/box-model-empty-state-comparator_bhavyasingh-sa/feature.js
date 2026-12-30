(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBoxModelEmptyState = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PROPERTIES = [
    { key: 'margin', css: 'margin' },
    { key: 'border', css: 'border-width' },
    { key: 'padding', css: 'padding' },
    { key: 'width', css: 'width' }
  ];
  // The values the box already has before the settings object is applied.
  var EARLIER = { margin: 12, border: 4, padding: 16, width: 240 };
  var EXAMPLE = { margin: 'zero', border: 'empty', padding: 'null', width: 'omitted' };
  var NUMBER = 8;
  var STATES = [
    { key: 'zero', option: 'Zero (0)', kind: 'Explicit zero', value: 0 },
    { key: 'value', option: 'Number (' + NUMBER + ')', kind: 'Number', value: NUMBER },
    { key: 'empty', option: 'Empty string', kind: 'Empty string', value: '' },
    { key: 'null', option: 'Null', kind: 'Null', value: null },
    { key: 'omitted', option: 'Omitted', kind: 'Omitted' }
  ];
  var instances = new Map();
  var created = 0;

  function stateOf(key) {
    return STATES.filter(function (state) { return state.key === key; })[0];
  }

  function classify(settings, key) {
    if (!Object.prototype.hasOwnProperty.call(settings, key)) return 'omitted';
    var value = settings[key];
    if (value === null) return 'null';
    if (value === '') return 'empty';
    return value === 0 ? 'zero' : 'value';
  }

  function compare(settings, earlier) {
    var before = earlier || EARLIER;
    return PROPERTIES.map(function (property) {
      var key = property.key;
      var kind = classify(settings, key);
      var row = {
        key: key,
        written: 'no key',
        kind: stateOf(kind).kind,
        result: before[key] + 'px (kept)'
      };
      if (kind !== 'omitted') {
        row.written = '"' + key + '": ' + JSON.stringify(settings[key]);
        row.result = kind === 'empty' || kind === 'null' ? 'not set (cleared)' : settings[key] + 'px';
      }
      return row;
    });
  }

  function summarize(settings) {
    var counts = { zero: 0, empty: 0, 'null': 0, omitted: 0, value: 0 };
    PROPERTIES.forEach(function (property) { counts[classify(settings, property.key)] += 1; });
    return counts.zero + ' explicit zero, ' + counts.empty + ' empty string, ' + counts['null'] + ' null, ' +
      counts.omitted + ' omitted, ' + counts.value + (counts.value === 1 ? ' number' : ' numbers');
  }

  function buildSettings(choices) {
    var settings = {};
    PROPERTIES.forEach(function (property) {
      var state = stateOf(choices[property.key]);
      if (state.key !== 'omitted') settings[property.key] = state.value;
    });
    return settings;
  }

  function init(container) {
    if (!container) return null;
    destroy(container);

    created += 1;
    var prefix = 'bec-' + created + '-';
    var doc = container.ownerDocument;
    var cleanups = [];
    var selects = {};

    function make(tag, className, text) {
      var element = doc.createElement(tag);
      if (className) element.className = className;
      if (text) element.textContent = text;
      return element;
    }

    function listen(target, type, handler) {
      target.addEventListener(type, handler);
      cleanups.push(function () { target.removeEventListener(type, handler); });
    }

    container.className = 'bec-root';

    var controls = make('div', 'bec-controls');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'How each property is written');
    PROPERTIES.forEach(function (property) {
      var field = make('div', 'bec-field');
      var label = make('label', '', property.key);
      label.setAttribute('for', prefix + property.key);
      var select = make('select', 'bec-select');
      select.setAttribute('id', prefix + property.key);
      STATES.forEach(function (state) {
        var option = make('option', '', state.option);
        option.setAttribute('value', state.key);
        select.appendChild(option);
      });
      field.appendChild(label);
      field.appendChild(select);
      controls.appendChild(field);
      selects[property.key] = select;
    });
    var reset = make('button', 'bec-button', 'Reset example');
    reset.setAttribute('type', 'button');
    controls.appendChild(reset);

    var scroller = make('div', 'bec-scroll');
    var table = make('table', 'bec-table');
    table.appendChild(make('caption', '', 'Each property after the settings are applied'));
    var head = make('thead');
    var headRow = make('tr');
    ['Property', 'Written as', 'Kind', 'Result'].forEach(function (title) {
      var cell = make('th', '', title);
      cell.setAttribute('scope', 'col');
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    var body = make('tbody');
    table.appendChild(head);
    table.appendChild(body);
    scroller.appendChild(table);

    var readout = make('p', 'bec-readout');
    readout.setAttribute('role', 'status');

    var stage = make('div', 'bec-stage');
    stage.setAttribute('aria-hidden', 'true');
    var box = make('div', 'bec-box', 'Preview box');
    stage.appendChild(box);

    var note = make('p', 'bec-note', 'The box starts with ' + PROPERTIES.map(function (property) {
      return property.key + ' ' + EARLIER[property.key] + 'px';
    }).join(', ') + '.');

    [controls, note, scroller, readout, stage].forEach(function (element) {
      container.appendChild(element);
    });

    function render() {
      var choices = {};
      PROPERTIES.forEach(function (property) { choices[property.key] = selects[property.key].value; });
      var settings = buildSettings(choices);

      body.textContent = '';
      compare(settings).forEach(function (row) {
        var line = make('tr');
        var name = make('th', '', row.key);
        name.setAttribute('scope', 'row');
        line.appendChild(name);
        line.appendChild(make('td', 'bec-written', row.written));
        line.appendChild(make('td', '', row.kind));
        line.appendChild(make('td', '', row.result));
        body.appendChild(line);
      });

      PROPERTIES.forEach(function (property) {
        box.style.setProperty(property.css, EARLIER[property.key] + 'px');
        var kind = classify(settings, property.key);
        if (kind === 'omitted') return;
        var value = settings[property.key];
        box.style.setProperty(property.css, kind === 'zero' || kind === 'value' ? value + 'px' : value);
      });

      readout.textContent = summarize(settings);
    }

    function restore() {
      PROPERTIES.forEach(function (property) { selects[property.key].value = EXAMPLE[property.key]; });
      render();
    }

    listen(controls, 'change', render);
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
    PROPERTIES: PROPERTIES,
    EARLIER: EARLIER,
    classify: classify,
    compare: compare,
    init: init,
    destroy: destroy
  };
}));
