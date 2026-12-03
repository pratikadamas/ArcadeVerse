/**
 * ArcadeVerse - Bouncing-Particle Cellular Sequencer Grid (Otomata-Style Melodic Synth Matrix)
 * Architectural Implementation for Issue #1797
 *
 * - 8x8 / 10x10 directional cellular grid (N | E | S | W): synchronous clock stepping,
 *   boundary bounce reversals + musical note triggers, and 90-deg clockwise rotation on
 *   multi-cell tile collisions.
 * - Multi-voice Web Audio FM/Pluck polyphonic synthesizer with scale quantization
 *   (Major Pentatonic, Hirajoshi, Dorian, Lydian, Whole Tone), root pitch, echo feedback,
 *   and JSON pattern export/import.
 * - Interactive 2D Canvas with directional arrow glyphs, wall-impact ripple glows, and
 *   active note indicator bars.
 * - 100% Pure Vanilla JS / 2D Canvas / Web Audio API; zero external libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeOtomataGridSynth = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DIRS = ['N', 'E', 'S', 'W'];
  var DIR_DELTA = {
    N: { dx: 0, dy: -1 },
    E: { dx: 1, dy: 0 },
    S: { dx: 0, dy: 1 },
    W: { dx: -1, dy: 0 }
  };
  var ROTATE_CW = { N: 'E', E: 'S', S: 'W', W: 'N' };
  var REVERSE_DIR = { N: 'S', S: 'N', E: 'W', W: 'E' };

  var SCALES = {
    majorPent: { label: 'Major Pentatonic', intervals: [0, 2, 4, 7, 9] },
    hirajoshi: { label: 'Hirajoshi', intervals: [0, 2, 3, 7, 8] },
    dorian: { label: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10] },
    lydian: { label: 'Lydian', intervals: [0, 2, 4, 6, 7, 9, 11] },
    wholetone: { label: 'Whole Tone', intervals: [0, 2, 4, 6, 8, 10] }
  };

  var ROOTS = [
    { label: 'C3', midi: 48 },
    { label: 'D3', midi: 50 },
    { label: 'Eb3', midi: 51 },
    { label: 'F3', midi: 53 },
    { label: 'G3', midi: 55 },
    { label: 'A3', midi: 57 }
  ];

  function scaleDegreeToMidi(rootMidi, scaleKey, degree) {
    var scale = SCALES[scaleKey] || SCALES.majorPent;
    var iv = scale.intervals;
    var len = iv.length;
    var oct = Math.floor(degree / len);
    var rem = ((degree % len) + len) % len;
    return rootMidi + oct * 12 + iv[rem];
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Advances all cells by 1 quantized step, handling wall bounces and multi-cell collisions.
   */
  function stepGrid(cells, gridSize) {
    var size = gridSize || 8;
    var moved = [];
    var triggers = [];

    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      var delta = DIR_DELTA[c.dir] || DIR_DELTA.N;
      var nx = c.x + delta.dx;
      var ny = c.y + delta.dy;
      var ndir = c.dir;

      if (nx < 0) {
        nx = Math.min(size - 1, 1);
        ndir = 'E';
        triggers.push({ x: 0, y: ny, edge: 'W', noteIndex: ny });
      } else if (nx >= size) {
        nx = Math.max(0, size - 2);
        ndir = 'W';
        triggers.push({ x: size - 1, y: ny, edge: 'E', noteIndex: ny });
      } else if (ny < 0) {
        ny = Math.min(size - 1, 1);
        ndir = 'S';
        triggers.push({ x: nx, y: 0, edge: 'N', noteIndex: nx });
      } else if (ny >= size) {
        ny = Math.max(0, size - 2);
        ndir = 'N';
        triggers.push({ x: nx, y: size - 1, edge: 'S', noteIndex: nx });
      } else {
        // Check if cell just landed on the boundary facing outward
        if (nx === 0 && ndir === 'W') {
          ndir = REVERSE_DIR.W;
          triggers.push({ x: 0, y: ny, edge: 'W', noteIndex: ny });
        } else if (nx === size - 1 && ndir === 'E') {
          ndir = REVERSE_DIR.E;
          triggers.push({ x: size - 1, y: ny, edge: 'E', noteIndex: ny });
        } else if (ny === 0 && ndir === 'N') {
          ndir = REVERSE_DIR.N;
          triggers.push({ x: nx, y: 0, edge: 'N', noteIndex: nx });
        } else if (ny === size - 1 && ndir === 'S') {
          ndir = REVERSE_DIR.S;
          triggers.push({ x: nx, y: size - 1, edge: 'S', noteIndex: nx });
        }
      }

      moved.push({ x: nx, y: ny, dir: ndir });
    }

    // Group by tile to detect multi-cell collisions -> rotate 90 deg clockwise
    var buckets = {};
    for (var j = 0; j < moved.length; j++) {
      var key = moved[j].x + ',' + moved[j].y;
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push(moved[j]);
    }

    var keys = Object.keys(buckets);
    for (var k = 0; k < keys.length; k++) {
      var group = buckets[keys[k]];
      if (group.length >= 2) {
        for (var g = 0; g < group.length; g++) {
          group[g].dir = ROTATE_CW[group[g].dir];
        }
      }
    }

    return { cells: moved, triggers: triggers };
  }

  function serializePattern(config) {
    return JSON.stringify({
      gridSize: config.gridSize || 8,
      scale: config.scale || 'majorPent',
      rootMidi: config.rootMidi || 48,
      bpm: config.bpm || 120,
      cells: (config.cells || []).map(function (c) {
        return { x: c.x, y: c.y, dir: c.dir };
      })
    });
  }

  function deserializePattern(jsonStr) {
    var parsed = JSON.parse(jsonStr);
    var size = parsed.gridSize === 10 ? 10 : 8;
    var validCells = [];
    if (Array.isArray(parsed.cells)) {
      for (var i = 0; i < parsed.cells.length; i++) {
        var c = parsed.cells[i];
        if (
          Number.isInteger(c.x) &&
          Number.isInteger(c.y) &&
          c.x >= 0 &&
          c.x < size &&
          c.y >= 0 &&
          c.y < size &&
          DIRS.indexOf(c.dir) !== -1
        ) {
          validCells.push({ x: c.x, y: c.y, dir: c.dir });
        }
      }
    }
    return {
      gridSize: size,
      scale: SCALES[parsed.scale] ? parsed.scale : 'majorPent',
      rootMidi: Number.isFinite(parsed.rootMidi) ? parsed.rootMidi : 48,
      bpm: Number.isFinite(parsed.bpm) ? parsed.bpm : 120,
      cells: validCells
    };
  }

  // =========================================================================
  // Web Audio FM/Pluck Synth & Canvas Matrix UI
  // =========================================================================

  var PRESETS = {
    polyrhythm: [
      { x: 2, y: 3, dir: 'E' },
      { x: 5, y: 1, dir: 'S' },
      { x: 3, y: 6, dir: 'N' },
      { x: 6, y: 4, dir: 'W' }
    ],
    diamond: [
      { x: 3, y: 1, dir: 'S' },
      { x: 6, y: 3, dir: 'W' },
      { x: 4, y: 6, dir: 'N' },
      { x: 1, y: 4, dir: 'E' }
    ],
    cascade: [
      { x: 1, y: 1, dir: 'E' },
      { x: 2, y: 2, dir: 'S' },
      { x: 5, y: 5, dir: 'W' },
      { x: 6, y: 6, dir: 'N' }
    ]
  };

  var modalEl = null;
  var audioCtx = null;
  var synthBus = null;
  var delayNode = null;
  var feedbackGain = null;
  var clockTimerId = null;
  var animFrameId = null;

  var state = {
    running: false,
    gridSize: 8,
    scale: 'majorPent',
    rootMidi: 48,
    bpm: 120,
    echoFeedback: 0.35,
    cells: PRESETS.polyrhythm.slice(),
    ripples: [],
    activeNotes: []
  };

  function ensureSynthBus() {
    if (typeof window === 'undefined') return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    if (!synthBus) {
      synthBus = audioCtx.createGain();
      delayNode = audioCtx.createDelay(1.0);
      delayNode.delayTime.value = 0.28;
      feedbackGain = audioCtx.createGain();
      feedbackGain.gain.value = state.echoFeedback;

      var master = audioCtx.createGain();
      master.gain.value = 0.55;

      synthBus.connect(master);
      synthBus.connect(delayNode);
      delayNode.connect(feedbackGain);
      feedbackGain.connect(delayNode);
      delayNode.connect(master);
      master.connect(audioCtx.destination);
    }

    if (feedbackGain) {
      feedbackGain.gain.setTargetAtTime(state.echoFeedback, audioCtx.currentTime, 0.02);
    }
    return synthBus;
  }

  function playPluckNote(freqHz) {
    var bus = ensureSynthBus();
    if (!bus || !audioCtx) return;

    var now = audioCtx.currentTime;
    var carrier = audioCtx.createOscillator();
    var mod = audioCtx.createOscillator();
    var modGain = audioCtx.createGain();
    var env = audioCtx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freqHz, now);
    mod.type = 'triangle';
    mod.frequency.setValueAtTime(freqHz * 2.0, now);

    modGain.gain.setValueAtTime(freqHz * 1.1, now);
    modGain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.18, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(bus);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 0.68);
    mod.stop(now + 0.18);
  }

  function tickSequencer() {
    var res = stepGrid(state.cells, state.gridSize);
    state.cells = res.cells;
    state.activeNotes = [];

    for (var i = 0; i < res.triggers.length; i++) {
      var tr = res.triggers[i];
      var midi = scaleDegreeToMidi(state.rootMidi, state.scale, tr.noteIndex);
      playPluckNote(midiToFreq(midi));
      state.activeNotes.push(tr.noteIndex);
      state.ripples.push({
        x: tr.x,
        y: tr.y,
        r: 4,
        alpha: 0.9
      });
    }
    renderGrid();
  }

  function renderGrid() {
    if (!modalEl) return;
    var canvas = modalEl.querySelector('#otm-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var size = state.gridSize;
    var cellW = w / size;
    var cellH = h / size;

    ctx.clearRect(0, 0, w, h);

    // Tiles
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#0f172a' : '#131d33';
        ctx.fillRect(x * cellW + 2, y * cellH + 2, cellW - 4, cellH - 4);
      }
    }

    // Active note indicator bars along bottom & right edges
    for (var a = 0; a < state.activeNotes.length; a++) {
      var idx = state.activeNotes[a];
      ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.fillRect(idx * cellW + 2, 0, cellW - 4, 5);
      ctx.fillRect(0, idx * cellH + 2, 5, cellH - 4);
    }

    // Ripples
    for (var r = state.ripples.length - 1; r >= 0; r--) {
      var rp = state.ripples[r];
      ctx.beginPath();
      ctx.arc((rp.x + 0.5) * cellW, (rp.y + 0.5) * cellH, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(34, 211, 238, ' + rp.alpha + ')';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      rp.r += 1.6;
      rp.alpha -= 0.04;
      if (rp.alpha <= 0) state.ripples.splice(r, 1);
    }

    // Cells + directional arrow glyphs
    for (var c = 0; c < state.cells.length; c++) {
      var cell = state.cells[c];
      var cx = (cell.x + 0.5) * cellW;
      var cy = (cell.y + 0.5) * cellH;

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(cell.x * cellW + 6, cell.y * cellH + 6, cellW - 12, cellH - 12, 8);
      ctx.fill();

      // Arrow glyph
      var ang =
        cell.dir === 'N' ? -Math.PI / 2 :
        cell.dir === 'S' ? Math.PI / 2 :
        cell.dir === 'W' ? Math.PI : 0;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function startClock() {
    ensureSynthBus();
    state.running = true;
    if (clockTimerId) window.clearInterval(clockTimerId);
    var intervalMs = Math.round(60000 / state.bpm / 2);
    clockTimerId = window.setInterval(tickSequencer, intervalMs);

    function anim() {
      if (!state.running || !modalEl || !modalEl.classList.contains('is-open')) return;
      renderGrid();
      animFrameId = window.requestAnimationFrame(anim);
    }
    if (animFrameId) window.cancelAnimationFrame(animFrameId);
    animFrameId = window.requestAnimationFrame(anim);
  }

  function stopClock() {
    state.running = false;
    if (clockTimerId && typeof window !== 'undefined') {
      window.clearInterval(clockTimerId);
      clockTimerId = null;
    }
    if (animFrameId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'otm-modal';
    overlay.className = 'otm-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Otomata Cellular Sequencer Grid');

    var scaleOpts = Object.keys(SCALES).map(function (k) {
      return '<option value="' + k + '">' + SCALES[k].label + '</option>';
    }).join('');
    var rootOpts = ROOTS.map(function (r) {
      return '<option value="' + r.midi + '">' + r.label + '</option>';
    }).join('');

    overlay.innerHTML =
      '<div class="otm-dialog">' +
        '<header class="otm-header">' +
          '<div>' +
            '<h2>Otomata Cellular Sequencer Grid</h2>' +
            '<p class="otm-subtitle">Click tiles to cycle N/E/S/W; border bounces trigger notes, collisions rotate 90 deg CW</p>' +
          '</div>' +
          '<button type="button" class="otm-close-btn" id="otm-close-btn">Close</button>' +
        '</header>' +
        '<div class="otm-body">' +
          '<aside class="otm-controls">' +
            '<button type="button" class="otm-btn otm-btn-accent" id="otm-play-btn">Play Matrix</button>' +
            '<div class="otm-group"><label class="otm-label">Grid Size</label><select id="otm-size" class="otm-select"><option value="8" selected>8x8</option><option value="10">10x10</option></select></div>' +
            '<div class="otm-group"><label class="otm-label">Scale</label><select id="otm-scale" class="otm-select">' + scaleOpts + '</select></div>' +
            '<div class="otm-group"><label class="otm-label">Root Note</label><select id="otm-root" class="otm-select">' + rootOpts + '</select></div>' +
            '<div class="otm-group"><label class="otm-label">BPM (<span id="otm-bpm-val">120</span>)</label><input id="otm-bpm" type="range" min="60" max="220" step="4" value="120"></div>' +
            '<div class="otm-group"><label class="otm-label">Echo Feedback (<span id="otm-echo-val">35%</span>)</label><input id="otm-echo" type="range" min="0" max="0.7" step="0.05" value="0.35"></div>' +
            '<div class="otm-group"><label class="otm-label">Pattern Preset</label><select id="otm-preset" class="otm-select"><option value="polyrhythm">Polyrhythm Cross</option><option value="diamond">Diamond Bounce</option><option value="cascade">Cascade</option></select></div>' +
            '<div class="otm-btn-row"><button type="button" class="otm-btn" id="otm-export-btn">Export JSON</button><button type="button" class="otm-btn" id="otm-clear-btn">Clear</button></div>' +
            '<textarea id="otm-json-box" class="otm-json" rows="3" placeholder="Pattern JSON..."></textarea>' +
            '<button type="button" class="otm-btn" id="otm-import-btn">Load JSON</button>' +
          '</aside>' +
          '<div class="otm-stage-wrap"><canvas id="otm-canvas" width="440" height="440"></canvas></div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    var canvas = overlay.querySelector('#otm-canvas');
    var playBtn = overlay.querySelector('#otm-play-btn');

    overlay.querySelector('#otm-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    playBtn.addEventListener('click', function () {
      if (state.running) {
        stopClock();
        playBtn.textContent = 'Play Matrix';
      } else {
        startClock();
        playBtn.textContent = 'Stop Matrix';
      }
    });

    overlay.querySelector('#otm-size').addEventListener('change', function () {
      state.gridSize = parseInt(this.value, 10);
      state.cells = state.cells.filter(function (c) {
        return c.x < state.gridSize && c.y < state.gridSize;
      });
      renderGrid();
    });

    overlay.querySelector('#otm-scale').addEventListener('change', function () {
      state.scale = this.value;
    });
    overlay.querySelector('#otm-root').addEventListener('change', function () {
      state.rootMidi = parseInt(this.value, 10);
    });
    overlay.querySelector('#otm-bpm').addEventListener('input', function () {
      state.bpm = parseInt(this.value, 10);
      overlay.querySelector('#otm-bpm-val').textContent = String(state.bpm);
      if (state.running) startClock();
    });
    overlay.querySelector('#otm-echo').addEventListener('input', function () {
      state.echoFeedback = parseFloat(this.value);
      overlay.querySelector('#otm-echo-val').textContent = Math.round(state.echoFeedback * 100) + '%';
      if (feedbackGain && audioCtx) {
        feedbackGain.gain.setTargetAtTime(state.echoFeedback, audioCtx.currentTime, 0.02);
      }
    });

    overlay.querySelector('#otm-preset').addEventListener('change', function () {
      var list = PRESETS[this.value] || PRESETS.polyrhythm;
      state.cells = list.map(function (c) { return { x: c.x, y: c.y, dir: c.dir }; });
      renderGrid();
    });

    overlay.querySelector('#otm-clear-btn').addEventListener('click', function () {
      state.cells = [];
      renderGrid();
    });

    overlay.querySelector('#otm-export-btn').addEventListener('click', function () {
      overlay.querySelector('#otm-json-box').value = serializePattern(state);
    });

    overlay.querySelector('#otm-import-btn').addEventListener('click', function () {
      try {
        var loaded = deserializePattern(overlay.querySelector('#otm-json-box').value);
        state.gridSize = loaded.gridSize;
        state.scale = loaded.scale;
        state.rootMidi = loaded.rootMidi;
        state.bpm = loaded.bpm;
        state.cells = loaded.cells;
        renderGrid();
      } catch (err) {
        // Ignore invalid JSON input
      }
    });

    canvas.addEventListener('click', function (ev) {
      var rect = canvas.getBoundingClientRect();
      var gx = Math.floor((((ev.clientX - rect.left) / rect.width) * state.gridSize));
      var gy = Math.floor((((ev.clientY - rect.top) / rect.height) * state.gridSize));
      var found = -1;
      for (var i = 0; i < state.cells.length; i++) {
        if (state.cells[i].x === gx && state.cells[i].y === gy) {
          found = i;
          break;
        }
      }
      if (found === -1) {
        state.cells.push({ x: gx, y: gy, dir: 'N' });
      } else {
        var curIdx = DIRS.indexOf(state.cells[found].dir);
        if (curIdx === DIRS.length - 1) state.cells.splice(found, 1);
        else state.cells[found].dir = DIRS[curIdx + 1];
      }
      renderGrid();
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    overlay.classList.add('is-open');
    renderGrid();
  }

  function closeModal() {
    stopClock();
    if (modalEl) {
      var btn = modalEl.querySelector('#otm-play-btn');
      if (btn) btn.textContent = 'Play Matrix';
      modalEl.classList.remove('is-open');
    }
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('otm-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'otm-trigger-btn';
    btn.type = 'button';
    btn.className = 'otm-nav-btn';
    btn.setAttribute('aria-label', 'Open Otomata Cellular Sequencer Grid');
    btn.setAttribute('title', 'Otomata Cellular Synth Matrix');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect>' +
      '<rect x="3" y="14" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect>' +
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
    DIRS: DIRS,
    SCALES: SCALES,
    scaleDegreeToMidi: scaleDegreeToMidi,
    midiToFreq: midiToFreq,
    stepGrid: stepGrid,
    serializePattern: serializePattern,
    deserializePattern: deserializePattern,
    openModal: openModal,
    closeModal: closeModal
  };
});
