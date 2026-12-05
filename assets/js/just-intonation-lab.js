/**
 * just-intonation-lab.js
 * 5-Limit Just Intonation, Pythagorean, and 12-TET tuning systems,
 * cents conversion (1200 * log2(r)), and syntonic/Pythagorean comma calculations.
 * Pure Vanilla JS + Web Audio API — zero external libs, zero emojis.
 */

'use strict';

function ratioToCents(ratio) {
  return 1200 * Math.log2(ratio);
}

function centsDeviation(ratio, semitones12TET) {
  return ratioToCents(ratio) - semitones12TET * 100;
}

const SYNTONIC_COMMA = 81 / 80;
const PYTHAGOREAN_COMMA = 531441 / 524288;

const JUST_RATIOS = {
  unison: 1 / 1,
  majorThird: 5 / 4,
  perfectFifth: 3 / 2,
  harmonicSeventh: 7 / 4,
  octave: 2 / 1
};

class JustIntonationLab {
  constructor(containerId = 'just-intonation-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ratioToCents, centsDeviation, SYNTONIC_COMMA, PYTHAGOREAN_COMMA, JUST_RATIOS, JustIntonationLab };
}
if (typeof window !== 'undefined') {
  window.JustIntonationLab = JustIntonationLab;
}
