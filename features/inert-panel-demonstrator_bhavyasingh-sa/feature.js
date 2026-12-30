(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeInertPanelDemonstrator = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LOG_LIMIT = 25;
  var EVENT_TYPES = ['focusin', 'keydown', 'pointerdown', 'click'];
  var instances = new Map();

  function isInert(node) {
    for (var current = node; current; current = current.parentNode) {
      if (current.hasAttribute && current.hasAttribute('inert')) return true;
    }
    return false;
  }

  function isWithin(node, ancestor) {
    for (var current = node; current; current = current.parentNode) {
      if (current === ancestor) return true;
    }
    return false;
  }

  function isPointOver(element, x, y) {
    var box = element.getBoundingClientRect();
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  }

  function init(container) {
    if (!container) return null;
    destroy(container);

    var doc = container.ownerDocument;
    var controls = [];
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

    function control(tag, name, parent) {
      var element = make(tag, 'ipd-control', tag === 'button' ? name : '');
      if (tag === 'button') element.setAttribute('type', 'button');
      parent.appendChild(element);
      controls.push({ element: element, name: name });
      return element;
    }

    container.className = 'ipd-root';

    var actions = make('div', 'ipd-actions');
    var toggle = make('button', 'ipd-button ipd-toggle', 'Make panel inert');
    toggle.setAttribute('type', 'button');
    toggle.setAttribute('aria-pressed', 'false');
    var reset = make('button', 'ipd-button', 'Reset example');
    reset.setAttribute('type', 'button');
    actions.appendChild(toggle);
    actions.appendChild(reset);

    var status = make('p', 'ipd-status');
    status.setAttribute('role', 'status');

    var stage = make('div', 'ipd-stage');
    control('button', 'Before panel', stage);
    var panel = make('section', 'ipd-panel');
    panel.setAttribute('aria-label', 'Example panel');
    panel.appendChild(make('h2', 'ipd-panel-title', 'Example panel'));
    var label = make('label', 'ipd-field', 'Note');
    var note = control('input', 'Note', label);
    note.setAttribute('type', 'text');
    note.setAttribute('autocomplete', 'off');
    panel.appendChild(label);
    control('button', 'Save', panel);
    control('button', 'Delete', panel);
    stage.appendChild(panel);
    control('button', 'After panel', stage);

    var orderSection = make('section', 'ipd-result');
    orderSection.appendChild(make('h2', '', 'Tab order now'));
    var order = make('ol', 'ipd-order');
    orderSection.appendChild(order);

    var logSection = make('section', 'ipd-result');
    logSection.appendChild(make('h2', '', 'Events that arrived'));
    var log = make('ol', 'ipd-log');
    log.setAttribute('role', 'log');
    log.setAttribute('aria-live', 'off');
    log.setAttribute('aria-label', 'Events that arrived');
    logSection.appendChild(log);

    [actions, status, stage, orderSection, logSection].forEach(function (element) {
      container.appendChild(element);
    });

    function render() {
      var inert = panel.hasAttribute('inert');
      var reachable = controls.filter(function (item) { return !isInert(item.element); });
      order.textContent = '';
      reachable.forEach(function (item) { order.appendChild(make('li', '', item.name)); });
      status.textContent = (inert ? 'Panel is inert: ' : 'Panel is active: ') +
        reachable.length + ' controls in the tab order.';
      toggle.setAttribute('aria-pressed', inert ? 'true' : 'false');
    }

    function record(message) {
      log.appendChild(make('li', '', message));
      while (log.children.length > LOG_LIMIT) log.removeChild(log.firstChild);
    }

    function describe(event) {
      var what = event.type === 'focusin' ? 'focus arrived on' : event.type + ' on';
      if (event.type === 'keydown') {
        what = 'key ' + (event.key === ' ' ? 'Space' : event.key) + ' on';
      }
      var match = controls.filter(function (item) { return item.element === event.target; })[0];
      if (match) {
        return what + ' ' + match.name +
          (isWithin(match.element, panel) ? ' (inside the panel)' : ' (outside the panel)');
      }
      if (panel.hasAttribute('inert') && typeof event.clientX === 'number' &&
          isPointOver(panel, event.clientX, event.clientY)) {
        return event.type + ' over the inert panel reached only the stage behind it';
      }
      var inside = isWithin(event.target, panel);
      return what + ' the ' + (inside ? 'panel (inside the panel)' : 'stage (outside the panel)');
    }

    EVENT_TYPES.forEach(function (type) {
      listen(stage, type, function (event) { record(describe(event)); });
    });

    listen(toggle, 'click', function () {
      if (panel.hasAttribute('inert')) panel.removeAttribute('inert');
      else panel.setAttribute('inert', '');
      render();
    });

    listen(reset, 'click', function () {
      panel.removeAttribute('inert');
      note.value = '';
      log.textContent = '';
      render();
    });

    render();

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
    init: init,
    destroy: destroy
  };
}));
