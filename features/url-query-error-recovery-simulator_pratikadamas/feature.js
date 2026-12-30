(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UrlQueryErrorRecoverySimulator = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_FIXTURE = '?mode=arcade&level=3';

  function validateQuery(rawInput) {
    var raw = String(rawInput == null ? '' : rawInput).trim();
    if (!raw) {
      return {
        valid: false,
        hint: 'Input is empty. Provide a query string such as ?mode=arcade&level=3.'
      };
    }
    if (raw.indexOf('??') === 0) {
      return {
        valid: false,
        hint: 'Remove the duplicate leading "?" so the query starts with a single "?".'
      };
    }

    var body = raw.charAt(0) === '?' ? raw.slice(1) : raw;
    if (!body) {
      return {
        valid: false,
        hint: 'No key=value pairs found after "?". Add at least one parameter.'
      };
    }

    var pairs = body.split('&');
    var parsed = [];

    for (var i = 0; i < pairs.length; i++) {
      var part = pairs[i];
      if (!part) {
        return {
          valid: false,
          hint: 'Remove empty "&" segments between query parameters.'
        };
      }
      var eqIndex = part.indexOf('=');
      var rawKey = eqIndex === -1 ? part : part.slice(0, eqIndex);
      var rawVal = eqIndex === -1 ? '' : part.slice(eqIndex + 1);

      if (!rawKey) {
        return {
          valid: false,
          hint: 'A parameter is missing its key before "=". Add a parameter name.'
        };
      }

      try {
        var key = decodeURIComponent(rawKey);
        var val = decodeURIComponent(rawVal);
        parsed.push({ key: key, value: val });
      } catch (err) {
        return {
          valid: false,
          hint: 'Malformed percent-encoding in "' + part + '". Replace invalid "%" sequences with valid hex digits.'
        };
      }
    }

    var normalized =
      '?' +
      parsed
        .map(function (entry) {
          return encodeURIComponent(entry.key) + '=' + encodeURIComponent(entry.value);
        })
        .join('&');

    return {
      valid: true,
      normalized: normalized,
      params: parsed,
      hint: 'Valid query applied (' + parsed.length + ' parameter(s)).'
    };
  }

  function createSimulator(initialQuery) {
    var seed = validateQuery(initialQuery || DEFAULT_FIXTURE);
    var lastValidQuery = seed.valid ? seed.normalized : DEFAULT_FIXTURE;
    var lastValidParams = seed.valid ? seed.params : [];
    var hasError = false;
    var hint = seed.valid ? seed.hint : 'Loaded default fixture.';

    function submit(rawInput) {
      var result = validateQuery(rawInput);
      if (result.valid) {
        lastValidQuery = result.normalized;
        lastValidParams = result.params;
        hasError = false;
        hint = result.hint;
      } else {
        hasError = true;
        hint = result.hint;
      }
      return getState();
    }

    function reset() {
      var result = validateQuery(DEFAULT_FIXTURE);
      lastValidQuery = result.normalized;
      lastValidParams = result.params;
      hasError = false;
      hint = 'Reset to default fixture: ' + lastValidQuery;
      return getState();
    }

    function getState() {
      return {
        lastValidQuery: lastValidQuery,
        lastValidParams: lastValidParams.slice(),
        hasError: hasError,
        hint: hint
      };
    }

    return {
      submit: submit,
      reset: reset,
      getState: getState
    };
  }

  var activeController = null;

  function init(container) {
    destroy();
    var rootEl =
      container ||
      (typeof document !== 'undefined' ? document.querySelector('.uqers-lab') : null);
    var sim = createSimulator();

    if (!rootEl || typeof document === 'undefined') {
      activeController = {
        simulator: sim,
        destroy: function () {
          activeController = null;
        }
      };
      return activeController;
    }

    var formEl = rootEl.querySelector('[data-uqers-form]');
    var inputEl = rootEl.querySelector('[data-uqers-input]');
    var hintEl = rootEl.querySelector('[data-uqers-hint]');
    var previewEl = rootEl.querySelector('[data-uqers-preview]');
    var resetBtn = rootEl.querySelector('[data-uqers-reset]');
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var listenerOpts = controller ? { signal: controller.signal } : false;

    function render() {
      var state = sim.getState();
      if (previewEl) {
        previewEl.textContent = state.lastValidQuery;
      }
      if (hintEl) {
        hintEl.textContent = state.hint;
        hintEl.classList.toggle('is-error', state.hasError);
      }
    }

    if (formEl) {
      formEl.addEventListener(
        'submit',
        function (event) {
          event.preventDefault();
          sim.submit(inputEl ? inputEl.value : '');
          render();
        },
        listenerOpts
      );
    }

    if (resetBtn) {
      resetBtn.addEventListener(
        'click',
        function () {
          sim.reset();
          if (inputEl) {
            inputEl.value = DEFAULT_FIXTURE;
          }
          render();
        },
        listenerOpts
      );
    }

    rootEl.addEventListener(
      'click',
      function (event) {
        var btn =
          event.target && event.target.closest
            ? event.target.closest('[data-uqers-sample]')
            : null;
        if (!btn) return;
        var sample = btn.getAttribute('data-uqers-sample');
        if (inputEl) {
          inputEl.value = sample;
        }
        sim.submit(sample);
        render();
      },
      listenerOpts
    );

    render();

    activeController = {
      simulator: sim,
      destroy: function () {
        if (controller) {
          controller.abort();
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
    validateQuery: validateQuery,
    createSimulator: createSimulator,
    init: init,
    destroy: destroy
  };
});
