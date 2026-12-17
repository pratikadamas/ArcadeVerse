/* ============================================================================
 * ArcadeVerse — Color-Coded Genre Top-Border Ribbon & Micro-Badge
 * Pure Vanilla JS/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCardGenreRibbon = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const GENRE_TOKENS = {
    action: { color: '#f43f5e', label: 'Action' },
    arcade: { color: '#f59e0b', label: 'Arcade' },
    puzzle: { color: '#38bdf8', label: 'Puzzle' },
    strategy: { color: '#34d399', label: 'Strategy' },
    simulation: { color: '#a78bfa', label: 'Simulation' },
    racing: { color: '#fb923c', label: 'Racing' },
    rhythm: { color: '#ec4899', label: 'Rhythm' },
    physics: { color: '#22d3ee', label: 'Physics' },
    halloween: { color: '#f97316', label: 'Halloween' }
  };

  function getGenreToken(category) {
    const key = String(category || '').trim().toLowerCase();
    return GENRE_TOKENS[key] || { color: '#94a3b8', label: key ? key[0].toUpperCase() + key.slice(1) : 'General' };
  }

  function applyRibbon(cardEl, category) {
    if (!cardEl) return null;
    const token = getGenreToken(category);
    cardEl.classList.add('av-genre-ribbon-card');
    cardEl.style.setProperty('--av-genre-color', token.color);
    return token;
  }

  return { GENRE_TOKENS, getGenreToken, applyRibbon };
});
