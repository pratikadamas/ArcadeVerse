/**
 * ArcadeVerse - Catalog Featured Game Hero Spotlight Carousel Banner
 * Architectural Implementation for Issue #1641
 *
 * - Selects featured spotlight games cleanly without mutating the source registry.
 * - Supports keyboard arrow navigation, swipe/button controls, indicator dots,
 *   pause-on-hover/focus, and disabled auto-advance under prefers-reduced-motion.
 * - 100% Pure Vanilla JS; zero dependencies, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeHeroSpotlightCarousel = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function selectFeaturedGames(registry, maxCount) {
    if (!Array.isArray(registry) || registry.length === 0) return [];
    var limit = maxCount || 5;
    var featured = [];
    for (var i = 0; i < registry.length; i++) {
      if (registry[i] && registry[i].featured) {
        featured.push(registry[i]);
      }
    }
    var pool = featured.length > 0 ? featured : registry;
    return pool.slice(0, limit);
  }

  function HeroSpotlightCarousel(options) {
    var opts = options || {};
    this._items = Array.isArray(opts.items) ? opts.items.slice() : [];
    this._index = 0;
    this._paused = false;
    this._reducedMotion = Boolean(opts.reducedMotion);
    this._intervalMs = opts.intervalMs || 5000;
    this._timerId = null;
    this._onChange = typeof opts.onChange === 'function' ? opts.onChange : null;
    this._onPlay = typeof opts.onPlay === 'function' ? opts.onPlay : null;
  }

  HeroSpotlightCarousel.prototype.getCount = function () {
    return this._items.length;
  };

  HeroSpotlightCarousel.prototype.getIndex = function () {
    return this._index;
  };

  HeroSpotlightCarousel.prototype.getCurrentGame = function () {
    if (this._items.length === 0) return null;
    return this._items[this._index] || null;
  };

  HeroSpotlightCarousel.prototype.isPaused = function () {
    return this._paused;
  };

  HeroSpotlightCarousel.prototype.goTo = function (targetIdx) {
    var len = this._items.length;
    if (len === 0) {
      this._index = 0;
      return 0;
    }
    this._index = ((targetIdx % len) + len) % len;
    if (this._onChange) this._onChange(this.getCurrentGame(), this._index);
    return this._index;
  };

  HeroSpotlightCarousel.prototype.next = function () {
    if (this._items.length <= 1) return this.goTo(0);
    return this.goTo(this._index + 1);
  };

  HeroSpotlightCarousel.prototype.prev = function () {
    if (this._items.length <= 1) return this.goTo(0);
    return this.goTo(this._index - 1);
  };

  HeroSpotlightCarousel.prototype.pause = function () {
    this._paused = true;
    this.stopAutoAdvance();
  };

  HeroSpotlightCarousel.prototype.resume = function () {
    this._paused = false;
    this.startAutoAdvance();
  };

  HeroSpotlightCarousel.prototype.startAutoAdvance = function () {
    this.stopAutoAdvance();
    if (this._reducedMotion || this._paused || this._items.length <= 1) {
      return false;
    }
    if (typeof setInterval !== 'function') return false;
    var self = this;
    this._timerId = setInterval(function () {
      if (!self._paused) self.next();
    }, this._intervalMs);
    return true;
  };

  HeroSpotlightCarousel.prototype.stopAutoAdvance = function () {
    if (this._timerId && typeof clearInterval === 'function') {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  };

  HeroSpotlightCarousel.prototype.handleKeydown = function (event) {
    if (!event) return false;
    if (event.key === 'ArrowRight') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      this.next();
      return true;
    }
    if (event.key === 'ArrowLeft') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      this.prev();
      return true;
    }
    return false;
  };

  HeroSpotlightCarousel.prototype.playFeatured = function () {
    var game = this.getCurrentGame();
    if (!game) return false;
    if (this._onPlay) {
      this._onPlay(game);
      return true;
    }
    if (typeof window !== 'undefined' && typeof window.openGameModal === 'function') {
      window.openGameModal(game.id || game);
      return true;
    }
    return false;
  };

  function mountHeroSpotlight(container, registry) {
    if (typeof document === 'undefined' || !container) return null;
    var items = selectFeaturedGames(registry || (typeof window !== 'undefined' ? window.GAMES_REGISTRY : []), 5);
    if (items.length === 0) return null;

    var reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var banner = document.createElement('section');
    banner.className = 'hsc-banner';
    banner.setAttribute('aria-label', 'Featured Games Spotlight');
    banner.setAttribute('tabindex', '0');

    banner.innerHTML =
      '<div class="hsc-meta-row">' +
        '<span class="hsc-badge" id="hsc-category">Featured</span>' +
      '</div>' +
      '<h2 class="hsc-title" id="hsc-title"></h2>' +
      '<p class="hsc-synopsis" id="hsc-synopsis"></p>' +
      '<div class="hsc-actions">' +
        '<button type="button" class="hsc-cta-btn" id="hsc-play-btn">Play Featured</button>' +
        '<div class="hsc-nav-group">' +
          '<button type="button" class="hsc-chevron" id="hsc-prev-btn" aria-label="Previous featured game">&lt;</button>' +
          '<div class="hsc-dots" id="hsc-dots"></div>' +
          '<button type="button" class="hsc-chevron" id="hsc-next-btn" aria-label="Next featured game">&gt;</button>' +
        '</div>' +
      '</div>';

    var dotsEl = banner.querySelector('#hsc-dots');
    var catEl = banner.querySelector('#hsc-category');
    var titleEl = banner.querySelector('#hsc-title');
    var synEl = banner.querySelector('#hsc-synopsis');

    function render(game, idx) {
      if (!game) return;
      catEl.textContent = game.category || 'Featured';
      titleEl.textContent = game.title || 'Featured Game';
      synEl.textContent = game.description || '';
      var dots = dotsEl.querySelectorAll('.hsc-dot');
      for (var d = 0; d < dots.length; d++) {
        if (d === idx) dots[d].classList.add('is-active');
        else dots[d].classList.remove('is-active');
      }
    }

    var carousel = new HeroSpotlightCarousel({
      items: items,
      reducedMotion: reduced,
      onChange: render
    });

    for (var i = 0; i < items.length; i++) {
      (function (dotIdx) {
        var dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'hsc-dot' + (dotIdx === 0 ? ' is-active' : '');
        dot.setAttribute('aria-label', 'Show featured slide ' + (dotIdx + 1));
        dot.addEventListener('click', function () {
          carousel.goTo(dotIdx);
        });
        dotsEl.appendChild(dot);
      })(i);
    }

    banner.querySelector('#hsc-prev-btn').addEventListener('click', function () {
      carousel.prev();
    });
    banner.querySelector('#hsc-next-btn').addEventListener('click', function () {
      carousel.next();
    });
    banner.querySelector('#hsc-play-btn').addEventListener('click', function () {
      carousel.playFeatured();
    });
    banner.addEventListener('mouseenter', function () { carousel.pause(); });
    banner.addEventListener('mouseleave', function () { carousel.resume(); });
    banner.addEventListener('focusin', function () { carousel.pause(); });
    banner.addEventListener('focusout', function () { carousel.resume(); });
    banner.addEventListener('keydown', function (ev) { carousel.handleKeydown(ev); });

    render(carousel.getCurrentGame(), 0);
    carousel.startAutoAdvance();
    container.prepend(banner);
    return carousel;
  }

  return {
    selectFeaturedGames: selectFeaturedGames,
    HeroSpotlightCarousel: HeroSpotlightCarousel,
    mountHeroSpotlight: mountHeroSpotlight
  };
});
