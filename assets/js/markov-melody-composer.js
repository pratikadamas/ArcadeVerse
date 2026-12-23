/**
 * Procedural Web Audio Markov Chain Melody Composer
 * 8x8 transition probability matrix, row normalization, cumulative distribution sampling, lookahead scheduler.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MarkovComposer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MATRIX_SIZE = 8;

  var SCALES = {
    pentatonic: [60, 63, 65, 67, 70, 72, 75, 77], // C minor pentatonic
    dorian:     [60, 62, 63, 65, 67, 69, 70, 72], // C dorian
    mixolydian: [60, 62, 64, 65, 67, 69, 70, 72], // C mixolydian
    blues:      [60, 63, 65, 66, 67, 70, 72, 75]  // C blues
  };

  function createInitialMatrix() {
    // 8x8 Markov matrix biased toward adjacent step motion and octave jumps
    var m = [];
    for (var r = 0; r < MATRIX_SIZE; r++) {
      var row = [];
      for (var c = 0; c < MATRIX_SIZE; c++) {
        var diff = Math.abs(r - c);
        var weight = 0.1;
        if (diff === 0) weight = 0.4;
        else if (diff === 1) weight = 1.0;
        else if (diff === 2) weight = 0.6;
        else if (diff === 4) weight = 0.5;
        row.push(weight);
      }
      m.push(row);
    }
    return normalizeMatrix(m);
  }

  function normalizeMatrix(matrix) {
    var normalized = [];
    for (var r = 0; r < matrix.length; r++) {
      var sum = 0;
      for (var c = 0; c < matrix[r].length; c++) {
        sum += Math.max(0, matrix[r][c]);
      }

      var newRow = [];
      if (sum === 0) {
        // Fallback: uniform distribution if entire row is zero
        for (var c2 = 0; c2 < matrix[r].length; c2++) {
          newRow.push(1 / matrix[r].length);
        }
      } else {
        for (var c3 = 0; c3 < matrix[r].length; c3++) {
          newRow.push(Math.max(0, matrix[r][c3]) / sum);
        }
      }
      normalized.push(newRow);
    }
    return normalized;
  }

  function sampleNextState(matrix, currentState, randomValue) {
    var rand = (randomValue !== undefined) ? randomValue : Math.random();
    var row = matrix[currentState];
    if (!row) return 0;

    var cumSum = 0;
    for (var i = 0; i < row.length; i++) {
      cumSum += row[i];
      if (rand <= cumSum || i === row.length - 1) {
        return i;
      }
    }
    return 0;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function MarkovComposer(options) {
    this.options = Object.assign({
      scale: 'pentatonic',
      tempo: 120,
      stepChance: 0.9,
      container: null
    }, options);

    this.matrix = createInitialMatrix();
    this.currentState = 0;
    this.nextState = 0;
    this.isPlaying = false;
    this.audioCtx = null;
    this.timerId = null;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  MarkovComposer.prototype.getAudioContext = function () {
    if (!this.audioCtx && typeof window !== 'undefined') {
      var AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    }
    return this.audioCtx;
  };

  MarkovComposer.prototype.step = function () {
    this.nextState = sampleNextState(this.matrix, this.currentState);
    var fromState = this.currentState;
    this.currentState = this.nextState;

    // Play note if random check passes stepChance
    if (Math.random() <= this.options.stepChance) {
      var scaleNotes = SCALES[this.options.scale] || SCALES.pentatonic;
      var midi = scaleNotes[this.currentState];
      this.playSynthNote(midiToFreq(midi), 0.15);
    }

    if (this.matrixGridEl) {
      this.highlightActiveCells(fromState, this.currentState);
    }
  };

  MarkovComposer.prototype.playSynthNote = function (freq, duration) {
    var ctx = this.getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);

    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  };

  MarkovComposer.prototype.start = function () {
    if (this.isPlaying) return;
    this.isPlaying = true;
    var self = this;

    function tick() {
      if (!self.isPlaying) return;
      self.step();
      var intervalMs = (60 / self.options.tempo) * 1000 * 0.5; // 8th notes
      self.timerId = setTimeout(tick, intervalMs);
    }

    tick();
  };

  MarkovComposer.prototype.stop = function () {
    this.isPlaying = false;
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  };

  MarkovComposer.prototype.mutateMatrix = function () {
    for (var r = 0; r < MATRIX_SIZE; r++) {
      for (var c = 0; c < MATRIX_SIZE; c++) {
        this.matrix[r][c] += (Math.random() - 0.5) * 0.4;
      }
    }
    this.matrix = normalizeMatrix(this.matrix);
    this.renderHeatmapCells();
  };

  MarkovComposer.prototype.resetMatrix = function () {
    this.matrix = createInitialMatrix();
    this.renderHeatmapCells();
  };

  MarkovComposer.prototype.renderHeatmapCells = function () {
    if (!this.matrixGridEl) return;
    this.matrixGridEl.innerHTML = '';

    var self = this;
    for (var r = 0; r < MATRIX_SIZE; r++) {
      for (var c = 0; c < MATRIX_SIZE; c++) {
        var cell = document.createElement('div');
        cell.className = 'matrix-cell';
        cell.dataset.r = r;
        cell.dataset.c = c;
        var p = self.matrix[r][c];
        cell.textContent = p.toFixed(2);

        var greenVal = Math.round(p * 200);
        cell.style.backgroundColor = 'rgba(16, 185, 129, ' + (p * 0.8 + 0.1) + ')';

        (function (row, col) {
          cell.addEventListener('click', function () {
            self.matrix[row][col] += 0.35;
            self.matrix = normalizeMatrix(self.matrix);
            self.renderHeatmapCells();
          });
        })(r, c);

        this.matrixGridEl.appendChild(cell);
      }
    }
  };

  MarkovComposer.prototype.highlightActiveCells = function (fromState, toState) {
    if (!this.matrixGridEl) return;
    var cells = this.matrixGridEl.querySelectorAll('.matrix-cell');
    cells.forEach(function (c) {
      c.classList.remove('active-from');
      c.classList.remove('active-to');
    });

    var targetCell = this.matrixGridEl.querySelector('[data-r="' + fromState + '"][data-c="' + toState + '"]');
    if (targetCell) {
      targetCell.classList.add('active-to');
    }
  };

  MarkovComposer.prototype.initDom = function () {
    var c = this.options.container;
    c.innerHTML = [
      '<div class="markov-composer-container">',
      '  <div class="composer-header">',
      '    <h2>Markov Chain Melody Composer</h2>',
      '    <span class="composer-badge">Algorithmic Audio</span>',
      '  </div>',
      '  <div class="composer-layout">',
      '    <div class="matrix-viewport">',
      '      <div class="matrix-title">8x8 Transition Probability Matrix (Click to bias)</div>',
      '      <div class="matrix-grid" id="composer-matrix-grid"></div>',
      '    </div>',
      '    <div class="composer-controls">',
      '      <div class="control-group">',
      '        <label>Scale Mode</label>',
      '        <div class="scale-select-grid">',
      '          <button class="scale-btn active" data-scale="pentatonic">Pentatonic</button>',
      '          <button class="scale-btn" data-scale="dorian">Dorian</button>',
      '          <button class="scale-btn" data-scale="mixolydian">Mixolydian</button>',
      '          <button class="scale-btn" data-scale="blues">Blues</button>',
      '        </div>',
      '      </div>',
      '      <div class="control-group">',
      '        <label>Tempo: <span class="val" id="composer-val-tempo">120 BPM</span></label>',
      '        <input type="range" class="composer-range" id="composer-input-tempo" min="60" max="200" value="120">',
      '      </div>',
      '      <div class="control-group">',
      '        <label>Step Chance: <span class="val" id="composer-val-chance">90%</span></label>',
      '        <input type="range" class="composer-range" id="composer-input-chance" min="0.1" max="1.0" step="0.05" value="0.9">',
      '      </div>',
      '      <div class="composer-actions">',
      '        <button class="composer-btn composer-btn-primary" id="composer-btn-play">Play</button>',
      '        <button class="composer-btn composer-btn-secondary" id="composer-btn-mutate">Mutate</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.matrixGridEl = c.querySelector('#composer-matrix-grid');
    var self = this;

    var btnPlay = c.querySelector('#composer-btn-play');
    var btnMutate = c.querySelector('#composer-btn-mutate');
    var inputTempo = c.querySelector('#composer-input-tempo');
    var valTempo = c.querySelector('#composer-val-tempo');
    var inputChance = c.querySelector('#composer-input-chance');
    var valChance = c.querySelector('#composer-val-chance');
    var scaleBtns = c.querySelectorAll('.scale-btn');

    btnPlay.addEventListener('click', function () {
      if (self.isPlaying) {
        self.stop();
        btnPlay.textContent = 'Play';
      } else {
        self.start();
        btnPlay.textContent = 'Pause';
      }
    });

    btnMutate.addEventListener('click', function () {
      self.mutateMatrix();
    });

    inputTempo.addEventListener('input', function () {
      self.options.tempo = parseInt(inputTempo.value, 10);
      valTempo.textContent = self.options.tempo + ' BPM';
    });

    inputChance.addEventListener('input', function () {
      self.options.stepChance = parseFloat(inputChance.value);
      valChance.textContent = Math.round(self.options.stepChance * 100) + '%';
    });

    scaleBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        scaleBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.options.scale = btn.dataset.scale;
      });
    });

    this.renderHeatmapCells();
  };

  return {
    MATRIX_SIZE: MATRIX_SIZE,
    SCALES: SCALES,
    createInitialMatrix: createInitialMatrix,
    normalizeMatrix: normalizeMatrix,
    sampleNextState: sampleNextState,
    midiToFreq: midiToFreq,
    MarkovComposer: MarkovComposer
  };
});

/* Issue #4385: AudioContext Lifecycle Suspend & ARCADEVERSE_TEARDOWN Cleanup */
(function initAudioLifecycle_4385() {
  const contexts = new Set();
  function register(ctx) { if (ctx) contexts.add(ctx); return ctx; }
  function suspendAll() {
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state === "running" && typeof ctx.suspend === "function") {
        try { ctx.suspend(); } catch (_) {}
      }
    });
  }
  function closeAll() {
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state !== "closed" && typeof ctx.close === "function") {
        try { ctx.close(); } catch (_) {}
      }
    });
    contexts.clear();
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", function () { if (document.hidden) suspendAll(); });
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", function (event) {
      if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") closeAll();
    });
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avAudioLifecycle_4385 = { register, suspendAll, closeAll };
  }
})();
