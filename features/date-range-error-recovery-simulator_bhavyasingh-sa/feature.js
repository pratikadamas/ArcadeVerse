(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangeRecovery = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EXAMPLE = { start: '2026-03-02', end: '2026-03-08' };
  var CASES = [
    { label: 'Empty start', start: '', end: '2026-03-08' },
    { label: 'Wrong format', start: '05/03/2026', end: '2026-03-08' },
    { label: 'Impossible date', start: '2026-02-30', end: '2026-03-08' },
    { label: 'End before start', start: '2026-03-09', end: '2026-03-01' }
  ];
  var FIELDS = [
    { key: 'start', label: 'Start date' },
    { key: 'end', label: 'End date' }
  ];
  var instances = new Map();
  var created = 0;

  function pad(number, width) {
    var text = String(number);
    while (text.length < width) text = '0' + text;
    return text;
  }

  function daysInMonth(year, month) {
    if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
    return [4, 6, 9, 11].indexOf(month) === -1 ? 31 : 30;
  }

  function parseDate(input) {
    var text = String(input).trim();
    if (!text) return { ok: false, hint: 'Enter a date, for example 2026-03-05.' };
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!match) return { ok: false, hint: 'Write the date as year-month-day, for example 2026-03-05.' };

    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    if (year === 0) return { ok: false, hint: 'Year 0000 does not exist. Use a year from 0001.' };
    if (month < 1 || month > 12) return { ok: false, hint: 'Month ' + match[2] + ' does not exist. Use 01 to 12.' };

    var last = daysInMonth(year, month);
    if (day < 1 || day > last) {
      return { ok: false, hint: match[1] + '-' + match[2] + ' has ' + last + ' days. Use a day from 01 to ' + last + '.' };
    }
    return { ok: true, date: { year: year, month: month, day: day } };
  }

  function dayNumber(date) {
    var utc = new Date(0);
    utc.setUTCFullYear(date.year, date.month - 1, date.day);
    return Math.round(utc.getTime() / 86400000);
  }

  function format(date) {
    return pad(date.year, 4) + '-' + pad(date.month, 2) + '-' + pad(date.day, 2);
  }

  function evaluate(startText, endText) {
    var parsed = { start: parseDate(startText), end: parseDate(endText) };
    var errors = FIELDS.filter(function (field) { return !parsed[field.key].ok; }).map(function (field) {
      return { field: field.key, hint: parsed[field.key].hint };
    });
    if (errors.length) return { ok: false, errors: errors };

    var start = parsed.start.date;
    var end = parsed.end.date;
    var days = dayNumber(end) - dayNumber(start) + 1;
    if (days < 1) {
      return { ok: false, errors: [{ field: 'end', hint: 'Pick an end date on or after ' + format(start) + '.' }] };
    }
    return { ok: true, range: { start: format(start), end: format(end), days: days } };
  }

  function describe(range) {
    return range.start + ' to ' + range.end + ', ' + range.days + (range.days === 1 ? ' day' : ' days');
  }

  function init(container) {
    if (!container) return null;
    destroy(container);

    created += 1;
    var prefix = 'drr-' + created + '-';
    var doc = container.ownerDocument;
    var cleanups = [];
    var inputs = {};
    var hints = {};
    var lastRange;

    function make(tag, className, text) {
      var element = doc.createElement(tag);
      if (className) element.className = className;
      if (text) element.textContent = text;
      return element;
    }

    function button(className, text, type) {
      var element = make('button', className, text);
      element.setAttribute('type', type);
      return element;
    }

    function listen(target, type, handler) {
      target.addEventListener(type, handler);
      cleanups.push(function () { target.removeEventListener(type, handler); });
    }

    container.className = 'drr-root';

    var form = make('form', 'drr-form');
    form.setAttribute('novalidate', '');
    FIELDS.forEach(function (field) {
      var row = make('div', 'drr-field');
      var label = make('label', '', field.label);
      label.setAttribute('for', prefix + field.key);
      var input = make('input', 'drr-input');
      input.setAttribute('type', 'text');
      input.setAttribute('id', prefix + field.key);
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('placeholder', 'YYYY-MM-DD');
      var hint = make('p', 'drr-hint');
      hint.setAttribute('id', prefix + field.key + '-hint');
      input.setAttribute('aria-describedby', prefix + field.key + '-hint');
      row.appendChild(label);
      row.appendChild(input);
      row.appendChild(hint);
      form.appendChild(row);
      inputs[field.key] = input;
      hints[field.key] = hint;
    });

    var actions = make('div', 'drr-actions');
    actions.appendChild(button('drr-button', 'Update preview', 'submit'));
    var reset = button('drr-button', 'Reset example', 'button');
    actions.appendChild(reset);
    form.appendChild(actions);

    var cases = make('div', 'drr-cases');
    cases.setAttribute('role', 'group');
    cases.setAttribute('aria-label', 'Try a malformed input');
    cases.appendChild(make('p', 'drr-cases-title', 'Try a malformed input'));
    var caseButtons = CASES.map(function (item) {
      var element = button('drr-button', item.label, 'button');
      cases.appendChild(element);
      return element;
    });

    var preview = make('section', 'drr-preview');
    preview.appendChild(make('h2', '', 'Preview'));
    var value = make('p', 'drr-preview-value');
    var status = make('p', 'drr-status');
    status.setAttribute('role', 'status');
    preview.appendChild(value);
    preview.appendChild(status);

    [form, cases, preview].forEach(function (element) {
      container.appendChild(element);
    });

    function submit() {
      var result = evaluate(inputs.start.value, inputs.end.value);
      var problems = {};
      (result.errors || []).forEach(function (error) { problems[error.field] = error.hint; });

      FIELDS.forEach(function (field) {
        hints[field.key].textContent = problems[field.key] || '';
        if (problems[field.key]) inputs[field.key].setAttribute('aria-invalid', 'true');
        else inputs[field.key].removeAttribute('aria-invalid');
      });

      if (result.ok) {
        lastRange = result.range;
        value.textContent = describe(lastRange);
        status.textContent = 'Preview updated.';
      } else {
        status.textContent = 'Not updated. The preview still shows the last valid range.';
      }
    }

    function fill(pair) {
      inputs.start.value = pair.start;
      inputs.end.value = pair.end;
      submit();
    }

    listen(form, 'submit', function (event) {
      event.preventDefault();
      submit();
    });
    listen(reset, 'click', function () { fill(EXAMPLE); });
    caseButtons.forEach(function (element, index) {
      listen(element, 'click', function () { fill(CASES[index]); });
    });

    fill(EXAMPLE);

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
    EXAMPLE: EXAMPLE,
    CASES: CASES,
    parseDate: parseDate,
    evaluate: evaluate,
    init: init,
    destroy: destroy
  };
}));
