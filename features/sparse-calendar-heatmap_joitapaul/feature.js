(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSparseCalendarHeatmap = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var instances = new WeakMap();
  var DATE_FORMATTER = new Intl.DateTimeFormat('en', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });

  function createUtcDate(year, month, day) {
    var date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month, day);
    return date;
  }

  function validateYear(year) {
    if (!Number.isInteger(year) || year < 1000 || year > 9999) {
      throw new TypeError('Year must be an integer between 1000 and 9999.');
    }
  }

  function parseDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new TypeError('Each entry date must use YYYY-MM-DD format.');
    }

    var parts = value.split('-').map(Number);
    var date = createUtcDate(parts[0], parts[1] - 1, parts[2]);
    if (date.toISOString().slice(0, 10) !== value) {
      throw new TypeError('Entry date is not a valid calendar date: ' + value);
    }
    return date;
  }

  function normalizeEntries(entries, year) {
    validateYear(year);
    if (!Array.isArray(entries)) {
      throw new TypeError('Entries must be an array of { date, count } records.');
    }

    var byDate = new Map();
    entries.forEach(function (entry) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new TypeError('Each entry must be an object with date and count fields.');
      }
      var date = parseDate(entry.date);
      if (date.getUTCFullYear() !== year) {
        throw new TypeError('Entry dates must belong to the selected year.');
      }
      if (!Number.isFinite(entry.count) || entry.count < 0) {
        throw new TypeError('Entry counts must be finite, non-negative numbers.');
      }
      if (byDate.has(entry.date)) {
        throw new TypeError('Duplicate entry date: ' + entry.date);
      }
      byDate.set(entry.date, entry.count);
    });

    return byDate;
  }

  function buildCalendarDays(year, entries) {
    var byDate = normalizeEntries(entries, year);
    var date = createUtcDate(year, 0, 1);
    var days = [];

    while (date.getUTCFullYear() === year) {
      var isoDate = date.toISOString().slice(0, 10);
      var hasEntry = byDate.has(isoDate);
      var count = hasEntry ? byDate.get(isoDate) : null;
      var status = !hasEntry ? 'missing' : count === 0 ? 'zero' : 'activity';
      var level = status === 'activity' ? Math.min(4, Math.ceil(count / 3)) : 0;
      days.push({
        date: isoDate,
        dayOfWeek: date.getUTCDay(),
        count: count,
        status: status,
        level: level
      });
      date.setUTCDate(date.getUTCDate() + 1);
    }

    return days;
  }

  function describeDay(day) {
    if (!day || typeof day.date !== 'string' || !['missing', 'zero', 'activity'].includes(day.status)) {
      throw new TypeError('A calendar day with a valid date and status is required.');
    }

    var dateLabel = DATE_FORMATTER.format(parseDate(day.date));
    if (day.status === 'missing') {
      return dateLabel + ': Missing data. No entry was recorded for this date; it is not treated as zero.';
    }
    if (day.status === 'zero') {
      return dateLabel + ': Zero activity recorded. This date has an explicit entry of 0.';
    }
    return dateLabel + ': ' + day.count + ' ' + (day.count === 1 ? 'activity' : 'activities') + ' recorded.';
  }

  function createElement(document, tagName, className, text) {
    var element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function init(container, options) {
    if (!container || !container.ownerDocument || typeof container.replaceChildren !== 'function') {
      throw new TypeError('A DOM element container is required.');
    }
    options = options || {};

    var year = options.year === undefined ? new Date().getFullYear() : options.year;
    var entries = options.entries === undefined ? [] : options.entries;
    var days = buildCalendarDays(year, entries);
    var previous = instances.get(container);
    if (previous) previous.destroy();

    var document = container.ownerDocument;
    var hadClass = container.classList.contains('sparse-calendar-heatmap');
    container.classList.add('sparse-calendar-heatmap');
    var listeners = [];
    var destroyed = false;

    function listen(element, type, handler) {
      element.addEventListener(type, handler);
      listeners.push({ element: element, type: type, handler: handler });
    }

    function removeListeners() {
      listeners.forEach(function (listener) {
        listener.element.removeEventListener(listener.type, listener.handler);
      });
      listeners = [];
    }

    function render(nextDays) {
      removeListeners();
      var fragment = document.createDocumentFragment();
      var heading = createElement(document, 'h2', 'sparse-calendar-title', 'Activity in ' + year);
      var instructions = createElement(
        document,
        'p',
        'sparse-calendar-instructions',
        'Use Left and Right to move by week, or Up and Down to move by day. Home and End move to the first and last day.'
      );
      var legend = createElement(document, 'ul', 'sparse-calendar-legend');
      var legendItems = [
        ['missing', 'Missing data'],
        ['zero', 'Zero activity recorded'],
        ['level-1', '1-3 activities'],
        ['level-2', '4-6 activities'],
        ['level-3', '7-9 activities'],
        ['level-4', '10 or more activities']
      ];
      legendItems.forEach(function (item) {
        var listItem = createElement(document, 'li', '');
        var swatch = createElement(document, 'span', 'sparse-calendar-swatch sparse-calendar-swatch--' + item[0]);
        swatch.setAttribute('aria-hidden', 'true');
        listItem.appendChild(swatch);
        listItem.appendChild(document.createTextNode(item[1]));
        legend.appendChild(listItem);
      });

      var grid = createElement(document, 'div', 'sparse-calendar-grid');
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', 'Daily activity calendar for ' + year);
      var leadingCells = nextDays.length ? nextDays[0].dayOfWeek : 0;
      var trailingCells = (7 - ((leadingCells + nextDays.length) % 7)) % 7;
      for (var placeholder = 0; placeholder < leadingCells; placeholder += 1) {
        var leading = createElement(document, 'span', 'sparse-calendar-placeholder');
        leading.setAttribute('aria-hidden', 'true');
        grid.appendChild(leading);
      }

      nextDays.forEach(function (day, index) {
        var cell = createElement(document, 'button', 'sparse-calendar-day');
        var description = describeDay(day);
        cell.type = 'button';
        cell.setAttribute('data-date', day.date);
        cell.setAttribute('data-status', day.status);
        cell.setAttribute('aria-label', description);
        cell.setAttribute('tabindex', index === 0 ? '0' : '-1');
        if (day.status === 'activity') {
          cell.setAttribute('data-level', String(day.level));
        }
        cell.title = description;
        grid.appendChild(cell);
      });

      for (var trailing = 0; trailing < trailingCells; trailing += 1) {
        var ending = createElement(document, 'span', 'sparse-calendar-placeholder');
        ending.setAttribute('aria-hidden', 'true');
        grid.appendChild(ending);
      }

      var status = createElement(document, 'p', 'sparse-calendar-status', 'Focus a day to hear its data status.');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.setAttribute('aria-atomic', 'true');

      var gridScroller = createElement(document, 'div', 'sparse-calendar-scroll');
      gridScroller.appendChild(grid);
      fragment.appendChild(heading);
      fragment.appendChild(instructions);
      fragment.appendChild(legend);
      fragment.appendChild(gridScroller);
      fragment.appendChild(status);
      container.replaceChildren(fragment);

      var cells = Array.prototype.slice.call(grid.querySelectorAll('.sparse-calendar-day'));
      listen(grid, 'focusin', function (event) {
        var cell = event.target.closest('.sparse-calendar-day');
        if (cell && grid.contains(cell)) status.textContent = cell.getAttribute('aria-label');
      });
      listen(grid, 'keydown', function (event) {
        var current = event.target.closest('.sparse-calendar-day');
        var index = cells.indexOf(current);
        if (index < 0) return;
        var nextIndex;
        if (event.key === 'ArrowRight') nextIndex = index + 7;
        else if (event.key === 'ArrowLeft') nextIndex = index - 7;
        else if (event.key === 'ArrowDown') nextIndex = index + 1;
        else if (event.key === 'ArrowUp') nextIndex = index - 1;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = cells.length - 1;
        else return;
        event.preventDefault();
        nextIndex = Math.max(0, Math.min(cells.length - 1, nextIndex));
        cells[index].setAttribute('tabindex', '-1');
        cells[nextIndex].setAttribute('tabindex', '0');
        cells[nextIndex].focus();
      });

    }

    var instance = {
      update: function (nextEntries) {
        if (destroyed) throw new Error('Cannot update a destroyed calendar heatmap.');
        var nextDays = buildCalendarDays(year, nextEntries);
        days = nextDays;
        render(days);
        return days.slice();
      },
      destroy: function () {
        if (destroyed) return;
        removeListeners();
        container.replaceChildren();
        if (!hadClass) container.classList.remove('sparse-calendar-heatmap');
        if (instances.get(container) === instance) instances.delete(container);
        destroyed = true;
      }
    };

    instances.set(container, instance);
    render(days);
    return instance;
  }

  function destroy(container) {
    var instance = instances.get(container);
    if (instance) instance.destroy();
  }

  return {
    buildCalendarDays: buildCalendarDays,
    describeDay: describeDay,
    destroy: destroy,
    init: init
  };
}));
