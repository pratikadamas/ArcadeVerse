/**
 * Game Modal Neighbor Game Switcher Controller
 * Computes wrap-around adjacent games in the active filtered catalog
 * and triggers modal switching cleanly.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ModalNeighborNav = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Calculates the previous and next neighbor objects in a list given the current game id.
   * Handles wrap-around cycling, 0/1 item edge cases, and missing ID fallbacks.
   *
   * @param {Array<{id: string, title?: string}>} gamesList
   * @param {string} currentGameId
   * @returns {{
   *   hasNeighbors: boolean,
   *   currentIndex: number,
   *   totalCount: number,
   *   prevGame: {id: string, title: string}|null,
   *   nextGame: {id: string, title: string}|null
   * }}
   */
  function computeNeighbors(gamesList, currentGameId) {
    if (!Array.isArray(gamesList) || gamesList.length < 2) {
      return {
        hasNeighbors: false,
        currentIndex: -1,
        totalCount: Array.isArray(gamesList) ? gamesList.length : 0,
        prevGame: null,
        nextGame: null
      };
    }

    const total = gamesList.length;
    let idx = gamesList.findIndex(function (g) {
      return g && (g.id === currentGameId || String(g.id) === String(currentGameId));
    });

    // Fallback if current game ID is not found in the filtered list
    if (idx === -1) {
      idx = 0;
    }

    const prevIndex = (idx - 1 + total) % total;
    const nextIndex = (idx + 1) % total;

    const prev = gamesList[prevIndex];
    const next = gamesList[nextIndex];

    return {
      hasNeighbors: true,
      currentIndex: idx,
      totalCount: total,
      prevGame: {
        id: prev.id,
        title: prev.title || prev.name || prev.id
      },
      nextGame: {
        id: next.id,
        title: next.title || next.name || next.id
      }
    };
  }

  /**
   * Controller class to manage DOM neighbor navigation buttons
   */
  function NeighborNavController(options) {
    this.options = options || {};
    this.container = this.options.container || null;
    this.onSelectGame = typeof this.options.onSelectGame === 'function' ? this.options.onSelectGame : function () {};
    this.getFilteredGames = typeof this.options.getFilteredGames === 'function' ? this.options.getFilteredGames : function () { return []; };
    this.currentGameId = null;
    this.cachedResult = null;
    this.prevBtn = null;
    this.nextBtn = null;
  }

  NeighborNavController.prototype.mount = function (parentElement) {
    if (parentElement) {
      this.container = parentElement;
    }
    if (!this.container) {
      return null;
    }

    this.container.innerHTML = '' +
      '<div class="modal-neighbor-nav-container modal-neighbor-nav-hidden" role="navigation" aria-label="Adjacent games navigation">' +
      '  <button type="button" class="modal-neighbor-btn nav-btn-prev" aria-label="Previous Game" title="Previous Game">' +
      '    <svg class="nav-arrow-icon" viewBox="0 0 24 24"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>' +
      '    <span class="nav-btn-label">Prev</span>' +
      '    <span class="modal-neighbor-tooltip nav-tooltip-prev">Previous Game</span>' +
      '  </button>' +
      '  <div class="modal-neighbor-divider" aria-hidden="true"></div>' +
      '  <button type="button" class="modal-neighbor-btn nav-btn-next" aria-label="Next Game" title="Next Game">' +
      '    <span class="nav-btn-label">Next</span>' +
      '    <svg class="nav-arrow-icon" viewBox="0 0 24 24"><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg>' +
      '    <span class="modal-neighbor-tooltip nav-tooltip-next">Next Game</span>' +
      '  </button>' +
      '</div>';

    var rootWrap = this.container.querySelector('.modal-neighbor-nav-container');
    this.prevBtn = this.container.querySelector('.nav-btn-prev');
    this.nextBtn = this.container.querySelector('.nav-btn-next');

    var self = this;
    if (this.prevBtn) {
      this.prevBtn.addEventListener('click', function (e) {
        e.preventDefault();
        if (self.cachedResult && self.cachedResult.prevGame) {
          self.onSelectGame(self.cachedResult.prevGame.id, self.cachedResult.prevGame);
        }
      });
    }

    if (this.nextBtn) {
      this.nextBtn.addEventListener('click', function (e) {
        e.preventDefault();
        if (self.cachedResult && self.cachedResult.nextGame) {
          self.onSelectGame(self.cachedResult.nextGame.id, self.cachedResult.nextGame);
        }
      });
    }

    return rootWrap;
  };

  NeighborNavController.prototype.update = function (currentGameId, optionalFilteredList) {
    this.currentGameId = currentGameId;
    var list = optionalFilteredList || this.getFilteredGames();
    var result = computeNeighbors(list, currentGameId);
    this.cachedResult = result;

    if (!this.container) {
      return result;
    }

    var rootWrap = this.container.querySelector('.modal-neighbor-nav-container');
    if (!rootWrap) {
      return result;
    }

    if (!result.hasNeighbors) {
      rootWrap.classList.add('modal-neighbor-nav-hidden');
      if (this.prevBtn) this.prevBtn.disabled = true;
      if (this.nextBtn) this.nextBtn.disabled = true;
      return result;
    }

    rootWrap.classList.remove('modal-neighbor-nav-hidden');

    if (this.prevBtn) {
      this.prevBtn.disabled = false;
      this.prevBtn.setAttribute('aria-label', 'Previous game: ' + result.prevGame.title);
      var prevTip = this.prevBtn.querySelector('.nav-tooltip-prev');
      if (prevTip) {
        prevTip.textContent = result.prevGame.title;
      }
    }

    if (this.nextBtn) {
      this.nextBtn.disabled = false;
      this.nextBtn.setAttribute('aria-label', 'Next game: ' + result.nextGame.title);
      var nextTip = this.nextBtn.querySelector('.nav-tooltip-next');
      if (nextTip) {
        nextTip.textContent = result.nextGame.title;
      }
    }

    return result;
  };

  NeighborNavController.prototype.destroy = function () {
    if (this.container) {
      this.container.innerHTML = '';
    }
    this.prevBtn = null;
    this.nextBtn = null;
    this.cachedResult = null;
  };

  return {
    computeNeighbors: computeNeighbors,
    NeighborNavController: NeighborNavController
  };
}));
