(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yLandmarkOutline = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LANDMARK_ROLES = {
    HEADER: 'banner',
    MAIN: 'main',
    NAV: 'navigation',
    ASIDE: 'complementary',
    FOOTER: 'contentinfo'
  };

  function validateHeadingHierarchy(headings) {
    if (!Array.isArray(headings)) {
      throw new Error('headings must be an array.');
    }

    var h1Count = 0;
    var skippedLevels = [];
    var prevLevel = 0;

    for (var i = 0; i < headings.length; i++) {
      var h = headings[i];
      var level = typeof h === 'number' ? h : (h && Number.isInteger(h.level) ? h.level : 0);
      if (level < 1 || level > 6) {
        throw new Error('Heading level must be an integer between 1 and 6.');
      }
      if (level === 1) h1Count += 1;
      if (prevLevel > 0 && level > prevLevel + 1) {
        skippedLevels.push({
          from: prevLevel,
          to: level,
          index: i,
          text: (h && h.text) ? String(h.text) : ''
        });
      }
      prevLevel = level;
    }

    var diagnostics = [];
    if (h1Count === 0) diagnostics.push('Missing primary <h1> heading.');
    else if (h1Count > 1) diagnostics.push('Multiple <h1> headings detected (' + h1Count + ').');
    if (skippedLevels.length > 0) {
      diagnostics.push('Skipped heading level(s): ' + skippedLevels.map(function (s) {
        return 'h' + s.from + '->h' + s.to;
      }).join(', '));
    }

    return {
      h1Count: h1Count,
      validSingleH1: h1Count === 1,
      skippedLevels: skippedLevels,
      valid: h1Count === 1 && skippedLevels.length === 0,
      diagnostics: diagnostics
    };
  }

  function resolveLandmarkRole(el) {
    if (!el || typeof el.getAttribute !== 'function') return null;
    var explicit = el.getAttribute('role');
    if (explicit) return explicit;
    return LANDMARK_ROLES[el.tagName] || null;
  }

  function extractOutlineFromDom(rootEl) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') {
      return {
        landmarks: [],
        headings: [],
        validation: validateHeadingHierarchy([])
      };
    }

    var landmarkNodes = rootEl.querySelectorAll(
      'header, main, nav, aside, footer, [role="banner"], [role="main"], [role="navigation"], [role="complementary"], [role="contentinfo"]'
    );
    var landmarks = [];
    for (var i = 0; i < landmarkNodes.length; i++) {
      var node = landmarkNodes[i];
      var role = resolveLandmarkRole(node);
      if (!role) continue;
      landmarks.push({
        role: role,
        label: node.getAttribute('aria-label') || role,
        element: node
      });
    }

    var headingNodes = rootEl.querySelectorAll('h1, h2, h3, h4');
    var headings = [];
    for (var j = 0; j < headingNodes.length; j++) {
      var hNode = headingNodes[j];
      var lvl = parseInt(hNode.tagName.slice(1), 10);
      headings.push({
        level: lvl,
        text: (hNode.textContent || '').trim(),
        element: hNode
      });
    }

    return {
      landmarks: landmarks,
      headings: headings,
      validation: validateHeadingHierarchy(headings)
    };
  }

  var activeInstance = null;

  function init(containerOrOptions, maybeOptions) {
    if (typeof document === 'undefined') {
      return null;
    }

    var container = containerOrOptions && containerOrOptions.nodeType === 1
      ? containerOrOptions
      : document.body;
    var opts = containerOrOptions && containerOrOptions.nodeType === 1
      ? (maybeOptions || {})
      : (containerOrOptions || {});

    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var signal = controller ? controller.signal : undefined;
    var scanRoot = opts.scanRoot || document;

    var nav = document.createElement('nav');
    nav.className = 'alo-panel';
    nav.setAttribute('aria-label', 'Page landmark and heading outline');
    nav.innerHTML =
      '<div class="alo-header">' +
      '  <span class="alo-title">Landmark & Heading Outline</span>' +
      '  <button type="button" class="alo-refresh" data-role="refresh">Scan</button>' +
      '</div>' +
      '<div class="alo-diag" aria-live="polite"></div>' +
      '<div class="alo-lists"></div>';

    container.appendChild(nav);

    var diagEl = nav.querySelector('.alo-diag');
    var listsEl = nav.querySelector('.alo-lists');
    var currentOutline = null;

    function render() {
      currentOutline = extractOutlineFromDom(scanRoot);
      diagEl.textContent = currentOutline.validation.valid
        ? 'Heading hierarchy valid (single h1, no skipped levels).'
        : currentOutline.validation.diagnostics.join(' ');

      var lmHtml = currentOutline.landmarks.map(function (lm, idx) {
        return '<button type="button" class="alo-jump" data-kind="lm" data-idx="' + idx + '">' +
          '[' + lm.role + '] ' + lm.label + '</button>';
      }).join('');

      var hHtml = currentOutline.headings.map(function (h, idx) {
        return '<button type="button" class="alo-jump alo-h' + h.level + '" data-kind="h" data-idx="' + idx + '">' +
          'h' + h.level + ': ' + (h.text || '(empty)') + '</button>';
      }).join('');

      listsEl.innerHTML =
        '<div class="alo-group"><div class="alo-sub">Landmarks</div>' + (lmHtml || '<span class="alo-none">None</span>') + '</div>' +
        '<div class="alo-group"><div class="alo-sub">Headings</div>' + (hHtml || '<span class="alo-none">None</span>') + '</div>';
    }

    var listenerOpts = signal ? { signal: signal } : false;
    nav.addEventListener('click', function (evt) {
      var btn = evt.target.closest('button');
      if (!btn) return;
      if (btn.getAttribute('data-role') === 'refresh') {
        render();
        return;
      }
      if (!currentOutline) return;
      var kind = btn.getAttribute('data-kind');
      var idx = parseInt(btn.getAttribute('data-idx'), 10);
      var target = kind === 'lm'
        ? (currentOutline.landmarks[idx] && currentOutline.landmarks[idx].element)
        : (currentOutline.headings[idx] && currentOutline.headings[idx].element);
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        if (typeof target.focus === 'function') target.focus();
      }
    }, listenerOpts);

    render();

    var instance = {
      render: render,
      destroy: function () {
        if (controller) {
          controller.abort();
        }
        if (nav.parentNode) {
          nav.parentNode.removeChild(nav);
        }
        if (activeInstance === instance) {
          activeInstance = null;
        }
      }
    };

    activeInstance = instance;
    return instance;
  }

  function destroy() {
    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }
  }

  return {
    validateHeadingHierarchy: validateHeadingHierarchy,
    extractOutlineFromDom: extractOutlineFromDom,
    init: init,
    destroy: destroy
  };
}));
