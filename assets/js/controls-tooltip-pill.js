(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeControlsTooltipPill = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LABEL_MAP = {
    arrows: 'Arrows',
    arrow: 'Arrows',
    wasd: 'WASD',
    space: 'Space',
    spacebar: 'Space',
    mouse: 'Mouse',
    click: 'Mouse',
    drag: 'Mouse',
    touch: 'Touch',
    tap: 'Touch',
    keyboard: 'Keyboard'
  };

  function escapeText(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatControlSummary(game) {
    if (!game) return 'Keyboard';
    var raw = [];
    if (Array.isArray(game.controls)) raw = raw.concat(game.controls);
    if (Array.isArray(game.tags)) raw = raw.concat(game.tags);
    if (typeof game.controls === 'string') raw.push(game.controls);

    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var key = String(raw[i] || '').trim().toLowerCase();
      var mapped = LABEL_MAP[key];
      if (mapped && !seen.has(mapped)) {
        seen.add(mapped);
        out.push(mapped);
      }
    }
    return out.length > 0 ? out.join(' / ') : 'Keyboard';
  }

  function attachTooltipPill(cardEl, game) {
    if (!cardEl || typeof document === 'undefined') return null;
    var summary = formatControlSummary(game);
    var pill = document.createElement('span');
    pill.className = 'ctp-pill';
    pill.setAttribute('role', 'tooltip');
    pill.textContent = 'Controls: ' + summary;

    function show() { pill.classList.add('is-visible'); }
    function hide() { pill.classList.remove('is-visible'); }

    cardEl.classList.add('ctp-host');
    cardEl.appendChild(pill);
    cardEl.addEventListener('mouseenter', show);
    cardEl.addEventListener('mouseleave', hide);
    cardEl.addEventListener('focusin', show);
    cardEl.addEventListener('focusout', hide);

    return {
      summary: summary,
      detach: function () {
        cardEl.removeEventListener('mouseenter', show);
        cardEl.removeEventListener('mouseleave', hide);
        cardEl.removeEventListener('focusin', show);
        cardEl.removeEventListener('focusout', hide);
        if (pill.parentNode) pill.parentNode.removeChild(pill);
      }
    };
  }

  return {
    escapeText: escapeText,
    formatControlSummary: formatControlSummary,
    attachTooltipPill: attachTooltipPill
  };
});
