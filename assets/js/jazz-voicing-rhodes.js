/**
 * ArcadeVerse - Interactive Chord Inversion, Drop-2 Jazz Voicing & Rhodes Electric Piano Lab
 * Architectural Implementation for Issue #1802
 *
 * - Music-theory voicing solver: 12 roots x 14 chord qualities (maj7, m7, 7, m7b5, dim7,
 *   maj9, m9, 9, 7#9, 7b9, 7alt, m11, 13, maj13), 4 inversions, and Close / Drop-2 / Drop-3 /
 *   Rootless Bill Evans A/B spreads.
 * - Minimum Voice-Leading Distance solver across ii-V-I, Autumn Changes, and Coltrane Cycle.
 * - Web Audio Rhodes Electric Piano synthesizer (tine FM strike, woody body, stereo tremolo,
 *   warm tube saturation) + 3-octave playable keyboard & Canvas Grand Staff with voice-leading arcs.
 * - 100% Pure Vanilla JS / Web Audio API / 2D Canvas; zero external libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeJazzVoicingRhodes = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROOTS_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var ROOTS_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  var CHORD_QUALITIES = {
    maj7: { label: 'maj7', intervals: [0, 4, 7, 11] },
    m7: { label: 'm7', intervals: [0, 3, 7, 10] },
    '7': { label: '7', intervals: [0, 4, 7, 10] },
    m7b5: { label: 'm7b5', intervals: [0, 3, 6, 10] },
    dim7: { label: 'dim7', intervals: [0, 3, 6, 9] },
    maj9: { label: 'maj9', intervals: [0, 4, 7, 11, 14] },
    m9: { label: 'm9', intervals: [0, 3, 7, 10, 14] },
    '9': { label: '9', intervals: [0, 4, 7, 10, 14] },
    '7#9': { label: '7#9', intervals: [0, 4, 7, 10, 15] },
    '7b9': { label: '7b9', intervals: [0, 4, 7, 10, 13] },
    '7alt': { label: '7alt', intervals: [0, 4, 10, 13, 20] },
    m11: { label: 'm11', intervals: [0, 3, 7, 10, 14, 17] },
    '13': { label: '13', intervals: [0, 4, 7, 10, 14, 21] },
    maj13: { label: 'maj13', intervals: [0, 4, 7, 11, 14, 21] }
  };

  var PROGRESSIONS = {
    'ii-V-I': [
      { root: 2, quality: 'm9' },
      { root: 7, quality: '13' },
      { root: 0, quality: 'maj9' }
    ],
    autumn: [
      { root: 9, quality: 'm7' },
      { root: 2, quality: '9' },
      { root: 7, quality: 'maj7' },
      { root: 0, quality: 'maj7' },
      { root: 6, quality: 'm7b5' },
      { root: 11, quality: '7alt' },
      { root: 4, quality: 'm9' }
    ],
    coltrane: [
      { root: 11, quality: 'maj7' },
      { root: 2, quality: '7' },
      { root: 7, quality: 'maj7' },
      { root: 10, quality: '7' },
      { root: 3, quality: 'maj7' }
    ]
  };

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function midiToNoteName(midi, preferFlats) {
    var pc = ((midi % 12) + 12) % 12;
    var oct = Math.floor(midi / 12) - 1;
    var names = preferFlats ? ROOTS_FLAT : ROOTS_SHARP;
    return names[pc] + oct;
  }

  /**
   * Builds a MIDI note array for a chord root, quality, inversion, and voicing spread.
   */
  function buildVoicing(rootIdx, qualityKey, inversion, spread, baseOctave) {
    var q = CHORD_QUALITIES[qualityKey] || CHORD_QUALITIES.maj7;
    var oct = Number.isFinite(baseOctave) ? baseOctave : 4;
    var rootMidi = (oct + 1) * 12 + (((rootIdx % 12) + 12) % 12);
    var notes;

    if (spread === 'rootlessA' || spread === 'rootlessB') {
      // Bill Evans 4-note rootless: 3rd, 5th/13th, 7th, 9th
      var raw = q.intervals.slice();
      var third = raw[1] !== undefined ? raw[1] : 4;
      var fifthOrThirteenth = raw.length >= 6 ? raw[5] : raw[2] !== undefined ? raw[2] : 7;
      var seventh = raw[3] !== undefined ? raw[3] : 10;
      var ninth = raw[4] !== undefined ? raw[4] : 14;
      if (spread === 'rootlessA') {
        notes = [rootMidi + third, rootMidi + fifthOrThirteenth, rootMidi + seventh, rootMidi + ninth];
      } else {
        notes = [rootMidi + seventh, rootMidi + ninth, rootMidi + third + 12, rootMidi + fifthOrThirteenth + 12];
      }
      notes.sort(function (a, b) { return a - b; });
      return notes;
    }

    notes = q.intervals.map(function (iv) { return rootMidi + iv; });
    notes.sort(function (a, b) { return a - b; });

    var inv = Math.max(0, Math.min(3, Math.round(inversion || 0)));
    for (var i = 0; i < inv; i++) {
      var low = notes.shift();
      notes.push(low + 12);
    }
    notes.sort(function (a, b) { return a - b; });

    if (spread === 'drop2' && notes.length >= 4) {
      var idx2 = notes.length - 2;
      notes[idx2] -= 12;
      notes.sort(function (a, b) { return a - b; });
    } else if (spread === 'drop3' && notes.length >= 4) {
      var idx3 = notes.length - 3;
      notes[idx3] -= 12;
      notes.sort(function (a, b) { return a - b; });
    }

    return notes;
  }

  /**
   * Computes total voice-leading distance between two sorted MIDI chords.
   */
  function voiceLeadingDistance(notesA, notesB) {
    var len = Math.min(notesA.length, notesB.length);
    var sum = 0;
    var arcs = [];
    for (var i = 0; i < len; i++) {
      sum += Math.abs(notesA[i] - notesB[i]);
      arcs.push({ from: notesA[i], to: notesB[i] });
    }
    sum += Math.abs(notesA.length - notesB.length) * 4;
    return { distance: sum, arcs: arcs };
  }

  /**
   * Selects inversion and octave shift minimizing voice-leading distance from `prevNotes`.
   */
  function findOptimalNextVoicing(prevNotes, rootIdx, qualityKey, spread) {
    if (!prevNotes || prevNotes.length === 0) {
      var defNotes = buildVoicing(rootIdx, qualityKey, 0, spread, 4);
      return { notes: defNotes, inversion: 0, distance: 0, arcs: [] };
    }

    var best = null;
    for (var oct = 3; oct <= 5; oct++) {
      for (var inv = 0; inv <= 3; inv++) {
        var cand = buildVoicing(rootIdx, qualityKey, inv, spread, oct);
        var res = voiceLeadingDistance(prevNotes, cand);
        if (!best || res.distance < best.distance) {
          best = {
            notes: cand,
            inversion: inv,
            octave: oct,
            distance: res.distance,
            arcs: res.arcs
          };
        }
      }
    }
    return best;
  }

  function solveProgressionVoicings(chordSpecs, spread) {
    var out = [];
    var prevNotes = null;
    for (var i = 0; i < chordSpecs.length; i++) {
      var spec = chordSpecs[i];
      var solved = findOptimalNextVoicing(prevNotes, spec.root, spec.quality, spread || 'drop2');
      out.push({
        label: ROOTS_FLAT[spec.root] + (CHORD_QUALITIES[spec.quality] ? CHORD_QUALITIES[spec.quality].label : spec.quality),
        root: spec.root,
        quality: spec.quality,
        notes: solved.notes,
        inversion: solved.inversion,
        distance: solved.distance,
        arcs: solved.arcs
      });
      prevNotes = solved.notes;
    }
    return out;
  }

  // =========================================================================
  // Web Audio Rhodes Electric Piano Synthesizer & Lab UI
  // =========================================================================

  var modalEl = null;
  var audioCtx = null;
  var masterBus = null;

  var state = {
    root: 0,
    quality: 'maj9',
    inversion: 0,
    spread: 'drop2',
    progressionKey: 'ii-V-I',
    tremoloDepth: 0.45,
    currentNotes: [],
    solvedProgression: [],
    activeStepIdx: -1
  };

  function ensureRhodesBus() {
    if (typeof window === 'undefined') return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    if (!masterBus) {
      var shaper = audioCtx.createWaveShaper();
      var curve = new Float32Array(1024);
      for (var i = 0; i < 1024; i++) {
        var x = (i * 2) / 1023 - 1;
        curve[i] = Math.tanh(1.6 * x) / Math.tanh(1.6);
      }
      shaper.curve = curve;

      var master = audioCtx.createGain();
      master.gain.value = 0.55;
      shaper.connect(master);
      master.connect(audioCtx.destination);
      masterBus = shaper;
    }
    return masterBus;
  }

  function playRhodesNote(midi, velocity, delaySec) {
    var bus = ensureRhodesBus();
    if (!bus || !audioCtx) return;

    var start = audioCtx.currentTime + (delaySec || 0);
    var freq = midiToFreq(midi);
    var vel = velocity || 0.75;

    // Fundamental tine + FM bell strike modulator
    var carrier = audioCtx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, start);

    var mod = audioCtx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 7.0, start);

    var modGain = audioCtx.createGain();
    modGain.gain.setValueAtTime(freq * 1.4 * vel, start);
    modGain.gain.exponentialRampToValueAtTime(0.01, start + 0.08);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    // Woody 2nd partial
    var bodyOsc = audioCtx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(freq * 2.0, start);
    var bodyGain = audioCtx.createGain();
    bodyGain.gain.setValueAtTime(0.08 * vel, start);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    bodyOsc.connect(bodyGain);

    // Envelope
    var env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.22 * vel, start + 0.007);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 2.1);

    carrier.connect(env);
    bodyGain.connect(env);

    // Stereo tremolo panner
    if (typeof audioCtx.createStereoPanner === 'function' && state.tremoloDepth > 0.02) {
      var panner = audioCtx.createStereoPanner();
      var lfo = audioCtx.createOscillator();
      var lfoGain = audioCtx.createGain();
      lfo.frequency.setValueAtTime(4.4, start);
      lfoGain.gain.setValueAtTime(state.tremoloDepth * 0.65, start);
      lfo.connect(lfoGain);
      lfoGain.connect(panner.pan);
      env.connect(panner);
      panner.connect(bus);
      lfo.start(start);
      lfo.stop(start + 2.2);
    } else {
      env.connect(bus);
    }

    carrier.start(start);
    mod.start(start);
    bodyOsc.start(start);
    carrier.stop(start + 2.2);
    mod.stop(start + 0.12);
    bodyOsc.stop(start + 0.5);
  }

  function playChord(notes, delaySec) {
    for (var i = 0; i < notes.length; i++) {
      playRhodesNote(notes[i], 0.72, (delaySec || 0) + i * 0.018);
    }
  }

  function renderStaffAndKeyboard() {
    if (!modalEl) return;
    var canvas = modalEl.querySelector('#jvr-staff-canvas');
    if (canvas) {
      var ctx = canvas.getContext('2d');
      var w = canvas.width;
      var h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Draw Treble & Bass 5-line staves
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.lineWidth = 1;
      for (var tLine = 0; tLine < 5; tLine++) {
        var ty = 40 + tLine * 12;
        ctx.beginPath();
        ctx.moveTo(24, ty);
        ctx.lineTo(w - 24, ty);
        ctx.stroke();
      }
      for (var bLine = 0; bLine < 5; bLine++) {
        var by = 132 + bLine * 12;
        ctx.beginPath();
        ctx.moveTo(24, by);
        ctx.lineTo(w - 24, by);
        ctx.stroke();
      }

      function midiToStaffY(midi) {
        // Middle C (60) at y = 110; ~3.5px per semitone
        return 110 - (midi - 60) * 3.4;
      }

      var prog = state.solvedProgression;
      var cols = Math.max(1, prog.length);
      var colSpan = (w - 110) / cols;

      // Voice-leading arcs
      for (var c = 1; c < prog.length; c++) {
        var prevX = 70 + (c - 1) * colSpan;
        var curX = 70 + c * colSpan;
        var arcs = prog[c].arcs || [];
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1.4;
        for (var a = 0; a < arcs.length; a++) {
          ctx.beginPath();
          ctx.moveTo(prevX, midiToStaffY(arcs[a].from));
          ctx.lineTo(curX, midiToStaffY(arcs[a].to));
          ctx.stroke();
        }
      }

      // Chord noteheads
      for (var ci = 0; ci < prog.length; ci++) {
        var cx = 70 + ci * colSpan;
        var ch = prog[ci];
        var isActive = ci === state.activeStepIdx;

        ctx.fillStyle = isActive ? '#fbbf24' : '#cbd5e1';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(ch.label, cx, 22);

        for (var ni = 0; ni < ch.notes.length; ni++) {
          var ny = midiToStaffY(ch.notes[ni]);
          ctx.fillStyle = isActive ? '#f59e0b' : '#38bdf8';
          ctx.beginPath();
          ctx.ellipse(cx, ny, 6, 4.5, -0.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Highlight active keys on 3-octave keyboard
    var keys = modalEl.querySelectorAll('[data-midi]');
    for (var k = 0; k < keys.length; k++) {
      var m = parseInt(keys[k].getAttribute('data-midi'), 10);
      if (state.currentNotes.indexOf(m) !== -1) {
        keys[k].classList.add('is-active');
      } else {
        keys[k].classList.remove('is-active');
      }
    }

    var notesEl = modalEl.querySelector('#jvr-notes-readout');
    if (notesEl) {
      notesEl.textContent = state.currentNotes
        .map(function (m) { return midiToNoteName(m, true); })
        .join(' - ');
    }
  }

  function updateSingleChord() {
    state.currentNotes = buildVoicing(state.root, state.quality, state.inversion, state.spread, 4);
    state.solvedProgression = solveProgressionVoicings(
      PROGRESSIONS[state.progressionKey] || PROGRESSIONS['ii-V-I'],
      state.spread
    );
    renderStaffAndKeyboard();
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'jvr-modal';
    overlay.className = 'jvr-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Jazz Voicing and Rhodes Electric Piano Lab');

    var rootOpts = ROOTS_FLAT.map(function (name, idx) {
      return '<option value="' + idx + '">' + name + '</option>';
    }).join('');
    var qualOpts = Object.keys(CHORD_QUALITIES).map(function (k) {
      return '<option value="' + k + '"' + (k === 'maj9' ? ' selected' : '') + '>' + k + '</option>';
    }).join('');

    // 3-octave piano C3 (48) to B5 (83)
    var blackPcs = { 1: true, 3: true, 6: true, 8: true, 10: true };
    var keysHtml = '';
    for (var m = 48; m <= 83; m++) {
      var pc = m % 12;
      var cls = blackPcs[pc] ? 'jvr-key jvr-key-black' : 'jvr-key jvr-key-white';
      keysHtml +=
        '<button type="button" class="' + cls + '" data-midi="' + m + '" title="' + midiToNoteName(m, true) + '"></button>';
    }

    overlay.innerHTML =
      '<div class="jvr-dialog">' +
        '<header class="jvr-header">' +
          '<div>' +
            '<h2>Jazz Voicing & Rhodes Electric Piano Lab</h2>' +
            '<p class="jvr-subtitle">Drop-2 / Drop-3 / Rootless voicings, minimum voice-leading & Web Audio Rhodes synth</p>' +
          '</div>' +
          '<button type="button" class="jvr-close-btn" id="jvr-close-btn">Close</button>' +
        '</header>' +
        '<div class="jvr-body">' +
          '<div class="jvr-controls">' +
            '<div class="jvr-group"><label class="jvr-label">Root</label><select id="jvr-root" class="jvr-select">' + rootOpts + '</select></div>' +
            '<div class="jvr-group"><label class="jvr-label">Quality</label><select id="jvr-quality" class="jvr-select">' + qualOpts + '</select></div>' +
            '<div class="jvr-group"><label class="jvr-label">Inversion</label><select id="jvr-inv" class="jvr-select"><option value="0">Root</option><option value="1">1st</option><option value="2">2nd</option><option value="3">3rd</option></select></div>' +
            '<div class="jvr-group"><label class="jvr-label">Voicing Spread</label><select id="jvr-spread" class="jvr-select"><option value="close">Close</option><option value="drop2" selected>Drop-2</option><option value="drop3">Drop-3</option><option value="rootlessA">Rootless A</option><option value="rootlessB">Rootless B</option></select></div>' +
            '<div class="jvr-group"><label class="jvr-label">Progression</label><select id="jvr-prog" class="jvr-select"><option value="ii-V-I">ii-V-I</option><option value="autumn">Autumn Changes</option><option value="coltrane">Coltrane Cycle</option></select></div>' +
            '<button type="button" class="jvr-btn jvr-btn-accent" id="jvr-play-chord">Play Chord</button>' +
            '<button type="button" class="jvr-btn" id="jvr-play-prog">Play Progression</button>' +
          '</div>' +
          '<div class="jvr-notes-bar">Active Voicing: <strong id="jvr-notes-readout">C4 - G4 - B4 - D5 - E5</strong></div>' +
          '<div class="jvr-staff-wrap"><canvas id="jvr-staff-canvas" width="840" height="210"></canvas></div>' +
          '<div class="jvr-keyboard">' + keysHtml + '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    overlay.querySelector('#jvr-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('#jvr-root').addEventListener('change', function () {
      state.root = parseInt(this.value, 10);
      updateSingleChord();
      playChord(state.currentNotes, 0);
    });
    overlay.querySelector('#jvr-quality').addEventListener('change', function () {
      state.quality = this.value;
      updateSingleChord();
      playChord(state.currentNotes, 0);
    });
    overlay.querySelector('#jvr-inv').addEventListener('change', function () {
      state.inversion = parseInt(this.value, 10);
      updateSingleChord();
      playChord(state.currentNotes, 0);
    });
    overlay.querySelector('#jvr-spread').addEventListener('change', function () {
      state.spread = this.value;
      updateSingleChord();
      playChord(state.currentNotes, 0);
    });
    overlay.querySelector('#jvr-prog').addEventListener('change', function () {
      state.progressionKey = this.value;
      updateSingleChord();
    });

    overlay.querySelector('#jvr-play-chord').addEventListener('click', function () {
      playChord(state.currentNotes, 0);
    });

    overlay.querySelector('#jvr-play-prog').addEventListener('click', function () {
      var prog = state.solvedProgression;
      prog.forEach(function (ch, idx) {
        window.setTimeout(function () {
          state.activeStepIdx = idx;
          state.currentNotes = ch.notes;
          renderStaffAndKeyboard();
          playChord(ch.notes, 0);
        }, idx * 950);
      });
    });

    var keys = overlay.querySelectorAll('[data-midi]');
    for (var i = 0; i < keys.length; i++) {
      keys[i].addEventListener('click', function () {
        var m = parseInt(this.getAttribute('data-midi'), 10);
        playRhodesNote(m, 0.8, 0);
      });
    }
  }

  function openModal() {
    var overlay = buildModalDOM();
    updateSingleChord();
    overlay.classList.add('is-open');
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('jvr-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'jvr-trigger-btn';
    btn.type = 'button';
    btn.className = 'jvr-nav-btn';
    btn.setAttribute('aria-label', 'Open Jazz Voicing and Rhodes Electric Piano Lab');
    btn.setAttribute('title', 'Jazz Voicing & Rhodes Lab');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<rect x="3" y="5" width="18" height="14" rx="2"></rect>' +
      '<line x1="9" y1="5" x2="9" y2="14"></line><line x1="15" y1="5" x2="15" y2="14"></line>' +
      '</svg>';
    btn.addEventListener('click', openModal);
    navActions.prepend(btn);
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectNavbarTrigger);
    } else {
      injectNavbarTrigger();
    }
  }

  return {
    ROOTS_SHARP: ROOTS_SHARP,
    ROOTS_FLAT: ROOTS_FLAT,
    CHORD_QUALITIES: CHORD_QUALITIES,
    PROGRESSIONS: PROGRESSIONS,
    midiToFreq: midiToFreq,
    midiToNoteName: midiToNoteName,
    buildVoicing: buildVoicing,
    voiceLeadingDistance: voiceLeadingDistance,
    findOptimalNextVoicing: findOptimalNextVoicing,
    solveProgressionVoicings: solveProgressionVoicings,
    openModal: openModal,
    closeModal: closeModal
  };
});
