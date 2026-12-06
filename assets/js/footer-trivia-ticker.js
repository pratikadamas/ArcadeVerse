/**
 * ArcadeVerse - Interactive Footer Retro Arcade Trivia Ticker Rotator
 * Architectural Implementation for Issue #1633
 *
 * - Bundles 28 verified classic arcade & gaming history trivia items locally.
 * - Supports sequential wrap-around and non-repeating random fact selection.
 * - Auto-rotation respects prefers-reduced-motion and document.visibilityState === 'hidden'.
 * - 100% Pure Vanilla JS; zero external APIs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFooterTriviaTicker = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ARCADE_TRIVIA = [
    'Space Invaders (1978) accelerated naturally as you cleared aliens because fewer sprites reduced CPU draw time.',
    'Pac-Man (1980) was originally titled Puck-Man in Japan before its North American localization.',
    'Each of the four ghosts in Pac-Man uses a distinct targeting AI: Blinky chases directly while Pinky aims four tiles ahead.',
    'Donkey Kong (1981) marked the debut of Mario, originally named Jumpman.',
    'Tetris was created in 1984 by Alexey Pajitnov on an Electronika 60 computer in Moscow.',
    'The Konami Code (Up Up Down Down Left Right Left Right B A) first appeared in Gradius (1986) on the NES.',
    'Polybius is a famous urban legend about a mysterious 1981 Portland arcade cabinet that never existed.',
    'Pong (1972) was Atari\'s first commercially successful arcade game, tested first at Andy Capp\'s Tavern.',
    'Computer Space (1971) by Nolan Bushnell and Ted Dabney was the first coin-operated video game.',
    'Galaga (1981) introduced the iconic Dual Fighter mechanic when rescuing a captured ship from a Boss Galaga.',
    'In 1982, Twin Galaxies began tracking official arcade high scores across North America.',
    'OutRun (1986) featured an interactive car radio letting players choose their synth-pop soundtrack before driving.',
    'Street Fighter II (1991) popularized six-button arcade fighting combos by accident when special cancels were discovered.',
    'Dragon\'s Lair (1983) streamed hand-drawn Don Bluth animation directly from a LaserDisc inside the cabinet.',
    'Defender (1981) required five action buttons plus a reverse switch, making its control panel legendary for complexity.',
    'Q*bert (1982) included a real pinball knocker coil inside the cabinet that thumped whenever Q*bert fell off the pyramid.',
    'Asteroids (1979) rendered razor-sharp vector lines on an XY CRT monitor instead of a raster pixel grid.',
    'The 256th level of Pac-Man triggers an integer overflow split-screen bug due to an 8-bit fruit counter.',
    'Tempest (1981) used a weighted optical spinner dial allowing players to whip around the rim at high speed.',
    'NBA Jam (1993) popularized the catchphrase "Boomshakalaka!" voiced by Tim Kitzrow.',
    'Battlezone (1980) rendered first-person 3D wireframe tanks using custom vector math hardware.',
    'Centipede (1981), co-designed by Dona Bailey and Ed Logg, was one of the earliest arcade hits with a female co-creator.',
    'Joust (1982) pioneered simultaneous two-player cooperative and competitive arcade platforming.',
    'Dig Dug (1982) rewarded players for dropping rocks on multiple underground enemies at once.',
    'Bubble Bobble (1986) hides 100 levels and multiple endings depending on two-player cooperative completion.',
    'Marble Madness (1984) used dual trackballs and an Atari System 1 FM synthesizer.',
    'Ms. Pac-Man (1982) improved on the original with four alternating maze layouts and moving bonus fruit.',
    'MAME (Multiple Arcade Machine Emulator) launched in 1997 to preserve aging arcade ROM chips and schematics.'
  ];

  function TriviaTicker(options) {
    var opts = options || {};
    this._items = Array.isArray(opts.items) && opts.items.length > 0 ? opts.items.slice() : ARCADE_TRIVIA.slice();
    this._index = 0;
    this._intervalMs = opts.intervalMs || 8000;
    this._reducedMotion = Boolean(opts.reducedMotion);
    this._doc = opts.document || (typeof document !== 'undefined' ? document : null);
    this._rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    this._onChange = typeof opts.onChange === 'function' ? opts.onChange : null;
    this._timerId = null;
    this._visHandler = null;
  }

  TriviaTicker.prototype.getCount = function () {
    return this._items.length;
  };

  TriviaTicker.prototype.getIndex = function () {
    return this._index;
  };

  TriviaTicker.prototype.getCurrentFact = function () {
    return this._items[this._index];
  };

  TriviaTicker.prototype.nextSequential = function () {
    if (this._items.length === 0) return '';
    this._index = (this._index + 1) % this._items.length;
    if (this._onChange) this._onChange(this.getCurrentFact(), this._index);
    return this.getCurrentFact();
  };

  TriviaTicker.prototype.nextRandom = function (rngOverride) {
    var len = this._items.length;
    if (len === 0) return '';
    if (len === 1) {
      if (this._onChange) this._onChange(this._items[0], 0);
      return this._items[0];
    }
    var rand = typeof rngOverride === 'function' ? rngOverride : this._rng;
    var offset = 1 + Math.floor(Math.max(0, Math.min(0.999999, rand())) * (len - 1));
    this._index = (this._index + offset) % len;
    if (this._onChange) this._onChange(this.getCurrentFact(), this._index);
    return this.getCurrentFact();
  };

  TriviaTicker.prototype.startAutoRotate = function () {
    this.stopAutoRotate();
    if (this._reducedMotion || this._items.length <= 1) return false;
    if (this._doc && this._doc.visibilityState === 'hidden') return false;
    if (typeof setInterval !== 'function') return false;

    var self = this;
    this._timerId = setInterval(function () {
      if (!self._doc || self._doc.visibilityState !== 'hidden') {
        self.nextRandom();
      }
    }, this._intervalMs);

    if (this._doc && typeof this._doc.addEventListener === 'function' && !this._visHandler) {
      this._visHandler = function () {
        if (self._doc.visibilityState === 'hidden') {
          self.stopTimerOnly();
        } else if (!self._reducedMotion && !self._timerId) {
          self.startAutoRotate();
        }
      };
      this._doc.addEventListener('visibilitychange', this._visHandler);
    }
    return true;
  };

  TriviaTicker.prototype.stopTimerOnly = function () {
    if (this._timerId && typeof clearInterval === 'function') {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  };

  TriviaTicker.prototype.stopAutoRotate = function () {
    this.stopTimerOnly();
    if (this._doc && typeof this._doc.removeEventListener === 'function' && this._visHandler) {
      this._doc.removeEventListener('visibilitychange', this._visHandler);
      this._visHandler = null;
    }
  };

  function mountFooterTriviaTicker(footerEl) {
    if (typeof document === 'undefined') return null;
    var target = footerEl || document.querySelector('footer');
    if (!target) return null;
    if (document.getElementById('footer-trivia-ticker')) return null;

    var reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var strip = document.createElement('div');
    strip.id = 'footer-trivia-ticker';
    strip.className = 'footer-trivia-ticker';
    strip.innerHTML =
      '<span class="ftt-badge">Arcade Trivia</span>' +
      '<p class="ftt-fact-text" id="ftt-fact-text"></p>' +
      '<button type="button" class="ftt-next-btn" id="ftt-next-btn">Next Fact</button>';

    var textEl = strip.querySelector('#ftt-fact-text');
    var ticker = new TriviaTicker({
      reducedMotion: reduced,
      onChange: function (fact) {
        if (!textEl) return;
        textEl.classList.add('is-fading');
        textEl.textContent = fact;
        setTimeout(function () {
          textEl.classList.remove('is-fading');
        }, 120);
      }
    });

    textEl.textContent = ticker.getCurrentFact();
    strip.querySelector('#ftt-next-btn').addEventListener('click', function () {
      ticker.nextRandom();
    });

    target.prepend(strip);
    ticker.startAutoRotate();
    return ticker;
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        mountFooterTriviaTicker();
      });
    } else {
      mountFooterTriviaTicker();
    }
  }

  return {
    ARCADE_TRIVIA: ARCADE_TRIVIA,
    TriviaTicker: TriviaTicker,
    mountFooterTriviaTicker: mountFooterTriviaTicker
  };
});
