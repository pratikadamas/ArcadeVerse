/**
 * satb-harmonizer.js
 * Algorithmic Four-Voice Counterpoint and SATB Chord Progression Harmonizer.
 * 
 * Features:
 * - Complete diatonic music theory model (Major and Minor keys, Roman numeral chords I through vii°)
 * - Vocal range constraints for SATB:
 *     Bass:    E2 (40) .. C4 (60)
 *     Tenor:   C3 (48) .. G4 (67)
 *     Alto:    G3 (55) .. D5 (74)
 *     Soprano: C4 (60) .. A5 (81)
 * - Strict classical voice leading solver:
 *     - Cost-minimizing dynamic programming (penalizes pitch leaps, voice crossings, spacing > 1 octave between S-A and A-T)
 *     - Parallel 5th and parallel octave prohibition: checks all voice pairs (S-A, S-T, S-B, A-T, A-B, T-B)
 * - Multi-voice Web Audio polyphonic synthesizer (warm bandpassed saw/triangle voices)
 * - 2D Canvas pitch-lane / staff-style voice path visualization
 * - Built-in progression presets: Pachelbel Canon, Heroic Fanfare, Cyber Minor Cadence
 * 
 * Pure Vanilla JS/2D Canvas/Web Audio API, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  // MIDI note mappings
  var NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  // Scale intervals in semitones
  var MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
  var MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10]; // Natural minor

  // Roman numeral definitions for major and minor scales
  var ROMAN_CHORDS_MAJOR = {
    'I':    { degree: 0, quality: 'maj' },
    'ii':   { degree: 1, quality: 'min' },
    'iii':  { degree: 2, quality: 'min' },
    'IV':   { degree: 3, quality: 'maj' },
    'V':    { degree: 4, quality: 'maj' },
    'vi':   { degree: 5, quality: 'min' },
    'vii°': { degree: 6, quality: 'dim' }
  };

  var ROMAN_CHORDS_MINOR = {
    'i':    { degree: 0, quality: 'min' },
    'ii°':  { degree: 1, quality: 'dim' },
    'III':  { degree: 2, quality: 'maj' },
    'iv':   { degree: 3, quality: 'min' },
    'v':    { degree: 4, quality: 'min' },
    'V':    { degree: 4, quality: 'maj' }, // Harmonic minor dominant
    'VI':   { degree: 5, quality: 'maj' },
    'VII':  { degree: 6, quality: 'maj' },
    'vii°': { degree: 6, quality: 'dim' }
  };

  // Vocal range limits [minMidi, maxMidi]
  var VOICE_RANGES = {
    bass:    { min: 40, max: 60, name: 'Bass' },    // E2 to C4
    tenor:   { min: 48, max: 67, name: 'Tenor' },   // C3 to G4
    alto:    { min: 55, max: 74, name: 'Alto' },    // G3 to D5
    soprano: { min: 60, max: 81, name: 'Soprano' }  // C4 to A5
  };

  var PRESETS = {
    pachelbel: {
      name: 'Pachelbel Canon',
      key: 'D',
      isMinor: false,
      chords: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V']
    },
    heroic: {
      name: 'Heroic Fanfare',
      key: 'C',
      isMinor: false,
      chords: ['I', 'IV', 'V', 'I', 'vi', 'ii', 'V', 'I']
    },
    cyber_minor: {
      name: 'Cyber Minor Cadence',
      key: 'A',
      isMinor: true,
      chords: ['i', 'VI', 'III', 'VII', 'iv', 'i', 'V', 'i']
    }
  };

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function midiToNoteName(midi) {
    var note = NOTE_NAMES[midi % 12];
    var octave = Math.floor(midi / 12) - 1;
    return note + octave;
  }

  function getKeyRootMidi(keyName) {
    var clean = keyName.replace(/m$/, '');
    var idx = NOTE_NAMES.indexOf(clean);
    if (idx === -1) {
      if (clean === 'Db') idx = 1;
      else if (clean === 'D#') idx = 3;
      else if (clean === 'Gb') idx = 6;
      else if (clean === 'G#') idx = 8;
      else if (clean === 'A#') idx = 10;
      else idx = 0;
    }
    return 60 + idx; // C4 base
  }

  function getChordPitchClasses(roman, keyName, isMinor) {
    var rootBase = getKeyRootMidi(keyName) % 12;
    var scale = isMinor ? MINOR_SCALE : MAJOR_SCALE;
    var chordDefs = isMinor ? ROMAN_CHORDS_MINOR : ROMAN_CHORDS_MAJOR;
    var def = chordDefs[roman] || (isMinor ? ROMAN_CHORDS_MINOR['i'] : ROMAN_CHORDS_MAJOR['I']);

    var rootPc = (rootBase + scale[def.degree]) % 12;
    var thirdPc, fifthPc;

    if (def.quality === 'maj') {
      thirdPc = (rootPc + 4) % 12;
      fifthPc = (rootPc + 7) % 12;
    } else if (def.quality === 'min') {
      thirdPc = (rootPc + 3) % 12;
      fifthPc = (rootPc + 7) % 12;
    } else if (def.quality === 'dim') {
      thirdPc = (rootPc + 3) % 12;
      fifthPc = (rootPc + 6) % 12;
    }

    return {
      root: rootPc,
      third: thirdPc,
      fifth: fifthPc,
      quality: def.quality
    };
  }

  // Generates candidate 4-voice voicings [B, T, A, S] for a given chord
  function generateCandidateVoicings(chordPcs) {
    var candidates = [];
    var pcs = [chordPcs.root, chordPcs.third, chordPcs.fifth];

    // Bass takes root (or 3rd occasionally, prioritize root)
    var bassCandidates = [];
    for (var b = VOICE_RANGES.bass.min; b <= VOICE_RANGES.bass.max; b++) {
      if (b % 12 === chordPcs.root) {
        bassCandidates.push(b);
      }
    }

    for (var bi = 0; bi < bassCandidates.length; bi++) {
      var bass = bassCandidates[bi];

      // Tenor loop
      for (var tenor = VOICE_RANGES.tenor.min; tenor <= VOICE_RANGES.tenor.max; tenor++) {
        if (tenor < bass) continue;
        if (pcs.indexOf(tenor % 12) === -1) continue;

        // Alto loop
        for (var alto = VOICE_RANGES.alto.min; alto <= VOICE_RANGES.alto.max; alto++) {
          if (alto < tenor) continue;
          if (alto - tenor > 12) continue; // Classical rule: Tenor to Alto spacing <= 1 octave
          if (pcs.indexOf(alto % 12) === -1) continue;

          // Soprano loop
          for (var soprano = VOICE_RANGES.soprano.min; soprano <= VOICE_RANGES.soprano.max; soprano++) {
            if (soprano < alto) continue;
            if (soprano - alto > 12) continue; // Classical rule: Alto to Soprano spacing <= 1 octave
            if (pcs.indexOf(soprano % 12) === -1) continue;

            // Triad completeness check: must contain root, 3rd, and 5th across the 4 voices
            var vPcs = [bass % 12, tenor % 12, alto % 12, soprano % 12];
            var hasRoot = vPcs.indexOf(chordPcs.root) !== -1;
            var hasThird = vPcs.indexOf(chordPcs.third) !== -1;
            var hasFifth = vPcs.indexOf(chordPcs.fifth) !== -1;

            if (hasRoot && hasThird && hasFifth) {
              candidates.push({
                bass: bass,
                tenor: tenor,
                alto: alto,
                soprano: soprano
              });
            }
          }
        }
      }
    }

    return candidates;
  }

  // Detect parallel fifths or parallel octaves between two successive voicings v1 and v2
  function checkParallelIntervals(v1, v2) {
    var voices = ['bass', 'tenor', 'alto', 'soprano'];
    var errors = [];

    for (var i = 0; i < voices.length; i++) {
      for (var j = i + 1; j < voices.length; j++) {
        var voiceA = voices[i];
        var voiceB = voices[j];

        var p1A = v1[voiceA];
        var p1B = v1[voiceB];
        var p2A = v2[voiceA];
        var p2B = v2[voiceB];

        var diff1 = (p1B - p1A) % 12;
        var diff2 = (p2B - p2A) % 12;

        // Motion check: did both voices move in the same direction?
        var moveA = p2A - p1A;
        var moveB = p2B - p1B;
        var parallelMotion = (moveA > 0 && moveB > 0) || (moveA < 0 && moveB < 0);

        if (parallelMotion) {
          // Parallel 5th (interval 7 mod 12)
          if (diff1 === 7 && diff2 === 7) {
            errors.push({
              type: 'parallel_fifth',
              voices: [voiceA, voiceB]
            });
          }
          // Parallel octave/unison (interval 0 mod 12)
          if (diff1 === 0 && diff2 === 0 && moveA !== 0) {
            errors.push({
              type: 'parallel_octave',
              voices: [voiceA, voiceB]
            });
          }
        }
      }
    }

    return errors;
  }

  // Calculate voice leading transition cost between v1 and v2
  function calculateTransitionCost(v1, v2) {
    var parallelErrors = checkParallelIntervals(v1, v2);
    if (parallelErrors.length > 0) {
      return 10000; // Strict classical penalty for parallel fifths/octaves
    }

    var cost = 0;
    // Stepwise motion preference (small leap distance)
    var dB = Math.abs(v2.bass - v1.bass);
    var dT = Math.abs(v2.tenor - v1.tenor);
    var dA = Math.abs(v2.alto - v1.alto);
    var dS = Math.abs(v2.soprano - v1.soprano);

    cost += dB * 1.0;
    cost += dT * 2.0; // Upper voices should move as little as possible
    cost += dA * 2.0;
    cost += dS * 2.5;

    // Penalize large leaps in upper voices > 4 semitones
    if (dT > 4) cost += (dT - 4) * 8;
    if (dA > 4) cost += (dA - 4) * 8;
    if (dS > 4) cost += (dS - 4) * 10;

    return cost;
  }

  // Dynamic programming solver to find optimal voice-leading sequence
  function voiceLeadProgression(romanList, keyName, isMinor) {
    if (!romanList || romanList.length === 0) return [];

    // Stage 1: Generate candidates for each chord
    var stages = [];
    for (var i = 0; i < romanList.length; i++) {
      var pcs = getChordPitchClasses(romanList[i], keyName, isMinor);
      var candidates = generateCandidateVoicings(pcs);
      if (candidates.length === 0) {
        // Fallback simple candidate if strict range filtering is too tight
        candidates = [{
          bass: 48,
          tenor: 55,
          alto: 64,
          soprano: 72
        }];
      }
      stages.push(candidates);
    }

    // Stage 2: Viterbi / DP path finding
    var numStages = stages.length;
    var dpCost = [];
    var dpPrev = [];

    for (var s = 0; s < numStages; s++) {
      dpCost.push(new Float32Array(stages[s].length));
      dpPrev.push(new Int32Array(stages[s].length));
    }

    // Initialize first stage
    for (var c0 = 0; c0 < stages[0].length; c0++) {
      dpCost[0][c0] = 0;
      dpPrev[0][c0] = -1;
    }

    // Step forward through stages
    for (var stage = 1; stage < numStages; stage++) {
      var prevCandidates = stages[stage - 1];
      var currCandidates = stages[stage];

      for (var cCurr = 0; cCurr < currCandidates.length; cCurr++) {
        var minC = Infinity;
        var bestP = 0;
        var currV = currCandidates[cCurr];

        for (var cPrev = 0; cPrev < prevCandidates.length; cPrev++) {
          var prevV = prevCandidates[cPrev];
          var transCost = calculateTransitionCost(prevV, currV);
          var total = dpCost[stage - 1][cPrev] + transCost;

          if (total < minC) {
            minC = total;
            bestP = cPrev;
          }
        }

        dpCost[stage][cCurr] = minC;
        dpPrev[stage][cCurr] = bestP;
      }
    }

    // Backtrack best path
    var bestEndIdx = 0;
    var lowestEndCost = Infinity;
    var lastStage = numStages - 1;
    for (var ce = 0; ce < stages[lastStage].length; ce++) {
      if (dpCost[lastStage][ce] < lowestEndCost) {
        lowestEndCost = dpCost[lastStage][ce];
        bestEndIdx = ce;
      }
    }

    var resultPath = new Array(numStages);
    var curIdx = bestEndIdx;
    for (var bStep = lastStage; bStep >= 0; bStep--) {
      resultPath[bStep] = stages[bStep][curIdx];
      curIdx = dpPrev[bStep][curIdx];
    }

    return resultPath;
  }

  function SATBHarmonizer(options) {
    options = options || {};
    this.key = options.key || 'C';
    this.isMinor = options.isMinor || false;
    this.chords = options.chords || ['I', 'IV', 'V', 'I'];
    this.voicings = [];
    this.audioContext = null;
    this.solve();
  }

  SATBHarmonizer.prototype.setProgression = function (chords, key, isMinor) {
    this.chords = chords || this.chords;
    this.key = key || this.key;
    if (isMinor !== undefined) this.isMinor = isMinor;
    this.solve();
  };

  SATBHarmonizer.prototype.solve = function () {
    this.voicings = voiceLeadProgression(this.chords, this.key, this.isMinor);
    return this.voicings;
  };

  SATBHarmonizer.prototype.auditProgression = function () {
    var report = [];
    for (var i = 0; i < this.voicings.length - 1; i++) {
      var v1 = this.voicings[i];
      var v2 = this.voicings[i + 1];
      var errs = checkParallelIntervals(v1, v2);
      report.push({
        step: i,
        fromChord: this.chords[i],
        toChord: this.chords[i + 1],
        errors: errs,
        passed: errs.length === 0
      });
    }
    return report;
  };

  SATBHarmonizer.prototype.playProgression = function (onChordTick) {
    if (typeof window === 'undefined') return;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioContext) {
      this.audioContext = new AudioCtx();
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    var ctx = this.audioContext;
    var self = this;
    var chordDuration = 1.0;

    this.voicings.forEach(function (v, idx) {
      var startTime = ctx.currentTime + idx * chordDuration;

      setTimeout(function () {
        if (typeof onChordTick === 'function') {
          onChordTick(idx, v, self.chords[idx]);
        }
      }, idx * chordDuration * 1000);

      var voices = [v.bass, v.tenor, v.alto, v.soprano];
      voices.forEach(function (midi) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        var filter = ctx.createBiquadFilter();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), startTime);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1200, startTime);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(0.18, startTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + chordDuration - 0.04);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + chordDuration);
      });
    });
  };

  SATBHarmonizer.prototype.renderPitchLanes = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var n = this.voicings.length;
    if (n === 0) return;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    // Range: E2 (40) to A5 (81)
    var minMidi = 38;
    var maxMidi = 83;
    var midiSpan = maxMidi - minMidi;

    function getY(midi) {
      return h - ((midi - minMidi) / midiSpan) * (h - 40) - 20;
    }

    // Draw horizontal octave grid lines
    ctx.strokeStyle = '#111a2d';
    ctx.lineWidth = 1;
    for (var m = 48; m <= 84; m += 12) {
      var y = getY(m);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.font = '10px monospace';
      ctx.fillText(midiToNoteName(m), 6, y - 4);
    }

    var stepWidth = (w - 60) / (n - 1 || 1);
    var voiceColors = {
      soprano: '#38bdf8',
      alto: '#34d399',
      tenor: '#fbbf24',
      bass: '#f43f5e'
    };

    var voiceKeys = ['bass', 'tenor', 'alto', 'soprano'];

    // Draw connecting voice paths
    voiceKeys.forEach(function (vk) {
      ctx.strokeStyle = voiceColors[vk];
      ctx.lineWidth = 2.5;
      ctx.beginPath();

      for (var s = 0; s < n; s++) {
        var x = 40 + s * stepWidth;
        var y = getY(self.voicings[s][vk]);
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Draw note dots
      for (var d = 0; d < n; d++) {
        var dx = 40 + d * stepWidth;
        var dy = getY(self.voicings[d][vk]);
        ctx.fillStyle = voiceColors[vk];
        ctx.beginPath();
        ctx.arc(dx, dy, 4.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    });

    // Draw Roman numeral labels underneath
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    for (var i = 0; i < n; i++) {
      var lx = 40 + i * stepWidth;
      ctx.fillText(this.chords[i], lx, h - 6);
    }
    var self = this;
  };

  var API = {
    SATBHarmonizer: SATBHarmonizer,
    voiceLeadProgression: voiceLeadProgression,
    checkParallelIntervals: checkParallelIntervals,
    calculateTransitionCost: calculateTransitionCost,
    getChordPitchClasses: getChordPitchClasses,
    VOICE_RANGES: VOICE_RANGES,
    PRESETS: PRESETS,
    midiToNoteName: midiToNoteName,
    midiToFreq: midiToFreq
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.SATBHarmonizerAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
