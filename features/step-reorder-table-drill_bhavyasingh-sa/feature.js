(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeStepReorderTableDrill = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STEPS = ['Install packages', 'Run lint', 'Run tests', 'Build app', 'Deploy'];
  var instances = new Map();

  function moveItem(list, index, delta) {
    var next = list.slice();
    var target = index + delta;
    if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
    next[index] = next[target];
    next[target] = list[index];
    return next;
  }

  function init(container) {
    if (!container) return null;
    destroy(container);

    var doc = container.ownerDocument;
    var rows = {};
    var order = STEPS.slice();
    var cleanups = [];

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

    function reorderButton(step, label, delta) {
      var element = make('button', 'srt-button', label);
      element.setAttribute('type', 'button');
      element.setAttribute('aria-label', label + ': ' + step);
      element.setAttribute('data-step', step);
      element.setAttribute('data-delta', delta);
      return element;
    }

    container.className = 'srt-root';

    var reset = make('button', 'srt-button', 'Reset example');
    reset.setAttribute('type', 'button');

    var live = make('p', 'srt-live');
    live.setAttribute('role', 'status');

    var table = make('table', 'srt-table');
    table.appendChild(make('caption', '', 'Release steps'));
    var head = make('thead');
    var headRow = make('tr');
    ['Position', 'Step', 'Reorder'].forEach(function (heading) {
      var cell = make('th', '', heading);
      cell.setAttribute('scope', 'col');
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    table.appendChild(head);
    var body = make('tbody');
    table.appendChild(body);

    STEPS.forEach(function (step) {
      var row = make('tr');
      var position = make('td', 'srt-position');
      var name = make('th', '', step);
      name.setAttribute('scope', 'row');
      var controls = make('td', 'srt-controls');
      var up = reorderButton(step, 'Move up', -1);
      var down = reorderButton(step, 'Move down', 1);
      controls.appendChild(up);
      controls.appendChild(down);
      row.appendChild(position);
      row.appendChild(name);
      row.appendChild(controls);
      rows[step] = { row: row, position: position, up: up, down: down };
    });

    var notes = make('section', 'srt-notes');
    notes.appendChild(make('h2', '', 'What should happen after that press'));
    function note(title, className) {
      notes.appendChild(make('h3', '', title));
      var text = make('p', className);
      notes.appendChild(text);
      return text;
    }
    var focusNote = note('Focus', 'srt-focus-note');
    var announceNote = note('Announcement', 'srt-announce-note');
    var skippedNote = note('Left out on purpose', 'srt-skipped-note');

    [reset, table, live, notes].forEach(function (element) {
      container.appendChild(element);
    });

    function render(movedStep) {
      order.forEach(function (step, index) {
        var item = rows[step];
        item.position.textContent = String(index + 1);
        // aria-disabled, not disabled: a disabled button would drop keyboard focus.
        item.up.setAttribute('aria-disabled', index === 0 ? 'true' : 'false');
        item.down.setAttribute('aria-disabled', index === order.length - 1 ? 'true' : 'false');
        item.row.className = step === movedStep ? 'srt-moved' : '';
        body.appendChild(item.row);
      });
    }

    function explain(focus, announcement, skipped) {
      live.textContent = announcement;
      focusNote.textContent = focus;
      announceNote.textContent = 'A polite live region says: "' + announcement + '"';
      skippedNote.textContent = skipped;
    }

    function showStart() {
      focusNote.textContent = 'Tab to a Move up or Move down control and press Enter or Space.';
      announceNote.textContent = 'Nothing to announce yet.';
      skippedNote.textContent = '';
    }

    listen(body, 'click', function (event) {
      var control = event.target;
      var step = control.getAttribute && control.getAttribute('data-step');
      if (!step) return;
      var delta = Number(control.getAttribute('data-delta'));
      var direction = delta < 0 ? 'up' : 'down';
      var stays = 'Stays on "Move ' + direction + '" for ' + step + ', so you can press it again.';

      if (control.getAttribute('aria-disabled') === 'true') {
        explain(
          stays,
          step + ' is already ' + (delta < 0 ? 'first' : 'last') + '.',
          'No move is announced, because no row changed place.'
        );
        return;
      }

      order = moveItem(order, order.indexOf(step), delta);
      render(step);
      // Re-inserting a row drops focus, so put it back on the control that was used.
      control.focus();
      explain(
        stays,
        step + ' moved ' + direction + ' to position ' + (order.indexOf(step) + 1) + ' of ' + order.length + '.',
        'Focus does not jump to the top, and the whole table is not read out again.'
      );
    });

    listen(reset, 'click', function () {
      order = STEPS.slice();
      render();
      showStart();
      live.textContent = 'Order reset.';
      focusNote.textContent = 'Stays on "Reset example", the control that was used.';
    });

    render();
    showStart();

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
    moveItem: moveItem,
    init: init,
    destroy: destroy
  };
}));
