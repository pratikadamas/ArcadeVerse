(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFormHelpTextMapper = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FIELDS = [
    { key: 'start', label: 'Start date', defaults: ['startHint', 'error'] },
    { key: 'end', label: 'End date', defaults: ['endHint', 'error'] }
  ];
  // Listed in reading order: hints first, then the error.
  var TEXTS = [
    { key: 'startHint', suffix: 'start-hint', text: 'Enter the day you arrive.' },
    { key: 'endHint', suffix: 'end-hint', text: 'Enter the day you leave.' },
    { key: 'error', suffix: 'date-error', text: 'The end date must be after the start date.' }
  ];
  var instances = new Map();
  var created = 0;

  function joinIds(order, selected) {
    return order.filter(function (id) { return selected.indexOf(id) !== -1; }).join(' ');
  }

  function init(container) {
    if (!container) return null;
    destroy(container);

    created += 1;
    var prefix = 'fhm-' + created + '-';
    var doc = container.ownerDocument;
    var cleanups = [];
    var links = {};
    var inputs = {};
    var readouts = {};
    var boxes = [];
    var elements = {};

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

    function idOf(textKey) {
      return prefix + TEXTS.filter(function (item) { return item.key === textKey; })[0].suffix;
    }

    container.className = 'fhm-root';

    var reset = make('button', 'fhm-button', 'Reset example');
    reset.setAttribute('type', 'button');

    var form = make('div', 'fhm-form');
    form.setAttribute('role', 'group');
    form.setAttribute('aria-label', 'Example booking fields');
    FIELDS.forEach(function (field) {
      var row = make('div', 'fhm-field');
      var label = make('label', '', field.label);
      label.setAttribute('for', prefix + field.key);
      var input = make('input', 'fhm-input');
      input.setAttribute('type', 'text');
      input.setAttribute('id', prefix + field.key);
      input.setAttribute('autocomplete', 'off');
      var hint = make('p', 'fhm-hint', TEXTS.filter(function (item) {
        return item.key === field.key + 'Hint';
      })[0].text);
      hint.setAttribute('id', idOf(field.key + 'Hint'));
      elements[field.key + 'Hint'] = hint;
      row.appendChild(label);
      row.appendChild(input);
      row.appendChild(hint);
      form.appendChild(row);
      inputs[field.key] = input;
    });

    // One error element for both fields, so its id exists only once.
    var error = make('p', 'fhm-error', TEXTS[2].text);
    error.setAttribute('id', idOf('error'));
    elements.error = error;
    form.appendChild(error);

    var inspector = make('section', 'fhm-inspector');
    inspector.appendChild(make('h2', '', 'Inspector'));
    var summary = make('p', 'fhm-summary');
    summary.setAttribute('role', 'status');
    inspector.appendChild(summary);

    FIELDS.forEach(function (field) {
      var group = make('fieldset', 'fhm-group');
      group.appendChild(make('legend', '', field.label + ' points to'));
      TEXTS.forEach(function (item) {
        var option = make('label', 'fhm-option');
        var box = make('input', 'fhm-check');
        box.setAttribute('type', 'checkbox');
        box.setAttribute('data-field', field.key);
        box.setAttribute('data-text', item.key);
        option.appendChild(box);
        option.appendChild(make('code', '', idOf(item.key)));
        group.appendChild(option);
        boxes.push(box);
      });
      var readout = make('dl', 'fhm-readout');
      readouts[field.key] = {};
      [['name', 'Accessible name'], ['ids', 'aria-describedby'], ['text', 'Description read'], ['invalid', 'aria-invalid']]
        .forEach(function (entry) {
          readout.appendChild(make('dt', '', entry[1]));
          var value = make('dd');
          readout.appendChild(value);
          readouts[field.key][entry[0]] = value;
        });
      group.appendChild(readout);
      inspector.appendChild(group);
    });

    [reset, form, inspector].forEach(function (element) {
      container.appendChild(element);
    });

    function render() {
      var usingError = 0;
      FIELDS.forEach(function (field) {
        var input = inputs[field.key];
        var linked = TEXTS.filter(function (item) { return links[field.key].indexOf(item.key) !== -1; });
        var ids = joinIds(
          TEXTS.map(function (item) { return idOf(item.key); }),
          linked.map(function (item) { return idOf(item.key); })
        );
        var invalid = links[field.key].indexOf('error') !== -1;

        if (ids) input.setAttribute('aria-describedby', ids);
        else input.removeAttribute('aria-describedby');
        if (invalid) {
          input.setAttribute('aria-invalid', 'true');
          usingError += 1;
        } else {
          input.removeAttribute('aria-invalid');
        }

        var readout = readouts[field.key];
        readout.name.textContent = field.label;
        readout.ids.textContent = ids || 'not set';
        readout.text.textContent = linked.map(function (item) { return item.text; }).join(' ') || 'nothing';
        readout.invalid.textContent = invalid ? 'true' : 'not set';
      });

      boxes.forEach(function (box) {
        box.checked = links[box.getAttribute('data-field')].indexOf(box.getAttribute('data-text')) !== -1;
      });

      if (usingError) elements.error.removeAttribute('hidden');
      else elements.error.setAttribute('hidden', '');

      summary.textContent = 'The error id ' + idOf('error') + ' appears 1 time and is used by ' +
        usingError + (usingError === 1 ? ' field.' : ' fields.');
    }

    function restore() {
      FIELDS.forEach(function (field) {
        links[field.key] = field.defaults.slice();
        inputs[field.key].value = '';
      });
      render();
    }

    listen(inspector, 'change', function (event) {
      var field = event.target.getAttribute('data-field');
      var text = event.target.getAttribute('data-text');
      if (!field) return;
      links[field] = links[field].filter(function (key) { return key !== text; });
      if (event.target.checked) links[field].push(text);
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
    joinIds: joinIds,
    init: init,
    destroy: destroy
  };
}));
