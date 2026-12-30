(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UrlQueryPresetComparisonMatrix = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_PRESET_A = {
    mode: 'arcade',
    sort: 'asc',
    limit: '24',
    theme: 'dark'
  };

  var DEFAULT_PRESET_B = {
    mode: 'arcade',
    sort: 'desc',
    limit: '12',
    theme: 'dark'
  };

  function clonePreset(preset) {
    var out = {};
    var keys = Object.keys(preset || {});
    for (var i = 0; i < keys.length; i++) {
      out[keys[i]] = String(preset[keys[i]]);
    }
    return out;
  }

  function computeDiffRows(presetA, presetB) {
    var keySet = new Set(Object.keys(presetA).concat(Object.keys(presetB)));
    var rows = [];
    keySet.forEach(function (key) {
      var valA = Object.prototype.hasOwnProperty.call(presetA, key) ? presetA[key] : '';
      var valB = Object.prototype.hasOwnProperty.call(presetB, key) ? presetB[key] : '';
      rows.push({
        key: key,
        valueA: valA,
        valueB: valB,
        diff: valA !== valB
      });
    });
    return rows;
  }

  function createMatrix(initialA, initialB) {
    var presetA = clonePreset(initialA || DEFAULT_PRESET_A);
    var presetB = clonePreset(initialB || DEFAULT_PRESET_B);

    function setField(which, key, value) {
      var target = which === 'B' ? presetB : presetA;
      target[key] = String(value);
      return getSnapshot();
    }

    function reset() {
      presetA = clonePreset(DEFAULT_PRESET_A);
      presetB = clonePreset(DEFAULT_PRESET_B);
      return getSnapshot();
    }

    function getSnapshot() {
      return {
        presetA: clonePreset(presetA),
        presetB: clonePreset(presetB),
        rows: computeDiffRows(presetA, presetB)
      };
    }

    return {
      setField: setField,
      reset: reset,
      getSnapshot: getSnapshot
    };
  }

  var activeController = null;

  function init(container) {
    destroy();
    var rootEl =
      container ||
      (typeof document !== 'undefined' ? document.querySelector('.uqpcm-lab') : null);
    var matrix = createMatrix();

    if (!rootEl || typeof document === 'undefined') {
      activeController = {
        matrix: matrix,
        destroy: function () { activeController = null; }
      };
      return activeController;
    }

    var bodyEl = rootEl.querySelector('[data-uqpcm-body]');
    var resetBtn = rootEl.querySelector('[data-uqpcm-reset]');
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var listenerOpts = controller ? { signal: controller.signal } : false;

    function render() {
      if (!bodyEl) return;
      var snap = matrix.getSnapshot();
      bodyEl.textContent = '';

      for (var i = 0; i < snap.rows.length; i++) {
        var row = snap.rows[i];
        var tr = document.createElement('tr');

        var tdKey = document.createElement('td');
        tdKey.textContent = row.key;

        var tdA = document.createElement('td');
        var inputA = document.createElement('input');
        inputA.type = 'text';
        inputA.className = 'uqpcm-input';
        inputA.value = row.valueA;
        inputA.setAttribute('data-preset', 'A');
        inputA.setAttribute('data-key', row.key);
        tdA.appendChild(inputA);

        var tdB = document.createElement('td');
        var inputB = document.createElement('input');
        inputB.type = 'text';
        inputB.className = 'uqpcm-input';
        inputB.value = row.valueB;
        inputB.setAttribute('data-preset', 'B');
        inputB.setAttribute('data-key', row.key);
        tdB.appendChild(inputB);

        var tdStatus = document.createElement('td');
        var badge = document.createElement('span');
        badge.className = 'uqpcm-badge' + (row.diff ? ' is-diff' : '');
        badge.textContent = row.diff ? 'Diff' : 'Match';
        tdStatus.appendChild(badge);

        tr.appendChild(tdKey);
        tr.appendChild(tdA);
        tr.appendChild(tdB);
        tr.appendChild(tdStatus);
        bodyEl.appendChild(tr);
      }
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        matrix.reset();
        render();
      }, listenerOpts);
    }

    rootEl.addEventListener('change', function (event) {
      var target = event.target;
      if (!target || !target.getAttribute) return;
      var preset = target.getAttribute('data-preset');
      var key = target.getAttribute('data-key');
      if (preset && key) {
        matrix.setField(preset, key, target.value);
        render();
      }
    }, listenerOpts);

    render();

    activeController = {
      matrix: matrix,
      destroy: function () {
        if (controller) controller.abort();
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
    DEFAULT_PRESET_A: DEFAULT_PRESET_A,
    DEFAULT_PRESET_B: DEFAULT_PRESET_B,
    computeDiffRows: computeDiffRows,
    createMatrix: createMatrix,
    init: init,
    destroy: destroy
  };
});
