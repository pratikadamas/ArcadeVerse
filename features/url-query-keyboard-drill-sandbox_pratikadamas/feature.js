(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UrlQueryKeyboardDrillSandbox = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_FIXTURE = [
    { key: 'mode', value: 'arcade' },
    { key: 'sort', value: 'asc' }
  ];

  function cloneFixture() {
    return DEFAULT_FIXTURE.map(function (entry) {
      return { key: entry.key, value: entry.value };
    });
  }

  function createDrillEngine(initialParams) {
    var params = Array.isArray(initialParams)
      ? initialParams.map(function (entry) {
          return { key: String(entry.key), value: String(entry.value) };
        })
      : cloneFixture();
    var selectedIndex = params.length > 0 ? 0 : -1;
    var lastAnnouncement = 'Ready. Use Tab, Enter, Space, or shortcut keys A, S, D, R.';
    var addCounter = 1;

    function buildQueryString() {
      if (params.length === 0) {
        return '?';
      }
      return (
        '?' +
        params
          .map(function (entry) {
            return encodeURIComponent(entry.key) + '=' + encodeURIComponent(entry.value);
          })
          .join('&')
      );
    }

    function announce(message) {
      lastAnnouncement = message;
      return lastAnnouncement;
    }

    function addParam(key, value) {
      var nextKey = key || 'tag' + addCounter++;
      var nextVal = value || 'v' + params.length;
      params.push({ key: String(nextKey), value: String(nextVal) });
      selectedIndex = params.length - 1;
      announce('Added ' + nextKey + '=' + nextVal + '. Total ' + params.length + ' parameters.');
      return getState();
    }

    function toggleSort() {
      var sortEntry = null;
      for (var i = 0; i < params.length; i++) {
        if (params[i].key === 'sort') {
          sortEntry = params[i];
          break;
        }
      }
      if (!sortEntry) {
        params.push({ key: 'sort', value: 'asc' });
        selectedIndex = params.length - 1;
        announce('Added sort=asc.');
      } else {
        sortEntry.value = sortEntry.value === 'asc' ? 'desc' : 'asc';
        announce('Toggled sort to ' + sortEntry.value + '.');
      }
      return getState();
    }

    function removeSelected() {
      if (params.length === 0 || selectedIndex < 0 || selectedIndex >= params.length) {
        announce('No parameter selected to remove.');
        return getState();
      }
      var removed = params.splice(selectedIndex, 1)[0];
      if (params.length === 0) {
        selectedIndex = -1;
      } else if (selectedIndex >= params.length) {
        selectedIndex = params.length - 1;
      }
      announce('Removed ' + removed.key + '. ' + params.length + ' parameters remaining.');
      return getState();
    }

    function moveSelection(delta) {
      if (params.length === 0) {
        selectedIndex = -1;
        announce('Parameter list is empty.');
        return getState();
      }
      selectedIndex = (selectedIndex + delta + params.length) % params.length;
      var current = params[selectedIndex];
      announce('Selected ' + current.key + '=' + current.value + '.');
      return getState();
    }

    function reset() {
      params = cloneFixture();
      selectedIndex = 0;
      addCounter = 1;
      announce('Reset to default fixture: ' + buildQueryString());
      return getState();
    }

    function handleKey(key) {
      var normalized = String(key || '').toLowerCase();
      if (normalized === 'a') {
        return addParam();
      }
      if (normalized === 's') {
        return toggleSort();
      }
      if (normalized === 'd' || normalized === 'delete' || normalized === 'backspace') {
        return removeSelected();
      }
      if (normalized === 'r') {
        return reset();
      }
      if (normalized === 'arrowdown') {
        return moveSelection(1);
      }
      if (normalized === 'arrowup') {
        return moveSelection(-1);
      }
      return null;
    }

    function getState() {
      return {
        params: params.map(function (entry) {
          return { key: entry.key, value: entry.value };
        }),
        selectedIndex: selectedIndex,
        queryString: buildQueryString(),
        announcement: lastAnnouncement
      };
    }

    return {
      addParam: addParam,
      toggleSort: toggleSort,
      removeSelected: removeSelected,
      moveSelection: moveSelection,
      reset: reset,
      handleKey: handleKey,
      getState: getState
    };
  }

  var activeController = null;

  function init(container) {
    destroy();
    var rootEl =
      container ||
      (typeof document !== 'undefined' ? document.querySelector('.uqkds-sandbox') : null);
    var engine = createDrillEngine();

    if (!rootEl || typeof document === 'undefined') {
      activeController = {
        engine: engine,
        destroy: function () {
          activeController = null;
        }
      };
      return activeController;
    }

    var previewEl = rootEl.querySelector('[data-uqkds-preview]');
    var listEl = rootEl.querySelector('[data-uqkds-list]');
    var statusEl = rootEl.querySelector('[data-uqkds-status]');
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var listenerOpts = controller ? { signal: controller.signal } : false;

    function render() {
      var state = engine.getState();
      if (previewEl) {
        previewEl.textContent = state.queryString;
      }
      if (statusEl) {
        statusEl.textContent = state.announcement;
      }
      if (listEl) {
        listEl.textContent = '';
        for (var i = 0; i < state.params.length; i++) {
          var item = document.createElement('li');
          item.className = 'uqkds-item';
          item.setAttribute('role', 'option');
          item.setAttribute('aria-selected', i === state.selectedIndex ? 'true' : 'false');
          item.textContent = state.params[i].key + ' = ' + state.params[i].value;
          listEl.appendChild(item);
        }
      }
    }

    function runAction(action) {
      if (action === 'add') {
        engine.addParam();
      } else if (action === 'toggle-sort') {
        engine.toggleSort();
      } else if (action === 'remove') {
        engine.removeSelected();
      } else if (action === 'reset') {
        engine.reset();
      }
      render();
    }

    function onClick(event) {
      var btn = event.target && event.target.closest ? event.target.closest('[data-uqkds-action]') : null;
      if (btn) {
        runAction(btn.getAttribute('data-uqkds-action'));
      }
    }

    function onKeyDown(event) {
      var tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea') {
        return;
      }
      if ((event.key === 'Enter' || event.key === ' ') && event.target && event.target.getAttribute) {
        var action = event.target.getAttribute('data-uqkds-action');
        if (action) {
          event.preventDefault();
          runAction(action);
          return;
        }
      }
      var nextState = engine.handleKey(event.key);
      if (nextState) {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
        }
        render();
      }
    }

    rootEl.addEventListener('click', onClick, listenerOpts);
    rootEl.addEventListener('keydown', onKeyDown, listenerOpts);
    render();

    activeController = {
      engine: engine,
      destroy: function () {
        if (controller) {
          controller.abort();
        } else {
          rootEl.removeEventListener('click', onClick);
          rootEl.removeEventListener('keydown', onKeyDown);
        }
        activeController = null;
      }
    };
    return activeController;
  }

  function destroy() {
    if (activeController && typeof activeController.destroy === 'function') {
      activeController.destroy();
    }
  }

  return {
    DEFAULT_FIXTURE: DEFAULT_FIXTURE,
    createDrillEngine: createDrillEngine,
    init: init,
    destroy: destroy
  };
});
