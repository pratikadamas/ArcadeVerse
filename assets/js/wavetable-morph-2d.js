(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWavetableMorph2D = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function buildBandLimitedFrame(harmonics, tableSize, maxHarmonic) {
    var N = tableSize || 256;
    var limit = Math.max(1, Math.min(harmonics.length, maxHarmonic || harmonics.length));
    var table = new Float32Array(N);
    for (var i = 0; i < N; i++) {
      var phase = (i / N) * Math.PI * 2;
      var sum = 0;
      for (var h = 0; h < limit; h++) {
        sum += harmonics[h] * Math.sin((h + 1) * phase);
      }
      table[i] = sum;
    }
    return table;
  }

  function computeNyquistMaxHarmonic(freqHz, sampleRate) {
    var f = Math.max(20, Number.isFinite(freqHz) ? freqHz : 220);
    var sr = sampleRate || 44100;
    return Math.max(1, Math.floor((sr * 0.48) / f));
  }

  function createWavetableGrid(nx, ny, tableSize, maxHarmonic) {
    var cols = Math.max(2, nx || 4);
    var rows = Math.max(2, ny || 4);
    var N = tableSize || 256;
    var numH = 24;

    var frames = [];
    for (var y = 0; y < rows; y++) {
      var row = [];
      var ty = y / (rows - 1);
      for (var x = 0; x < cols; x++) {
        var tx = x / (cols - 1);
        var harmonics = new Array(numH);
        for (var h = 1; h <= numH; h++) {
          var sine = h === 1 ? 1 : 0;
          var saw = (h % 2 === 0 ? -1 : 1) / h;
          var sq = h % 2 === 1 ? 1 / h : 0;
          var tri = h % 2 === 1 ? ((h % 4 === 1 ? 1 : -1) / (h * h)) : 0;
          var top = sine * (1 - tx) + saw * tx;
          var bot = tri * (1 - tx) + sq * tx;
          harmonics[h - 1] = (top * (1 - ty) + bot * ty) * 0.65;
        }
        row.push(buildBandLimitedFrame(harmonics, N, maxHarmonic));
      }
      frames.push(row);
    }

    return { cols: cols, rows: rows, tableSize: N, frames: frames };
  }

  function sampleFrame(table, phase) {
    var N = table.length;
    var p = (phase - Math.floor(phase)) * N;
    var i0 = Math.floor(p) % N;
    var i1 = (i0 + 1) % N;
    var frac = p - Math.floor(p);
    return table[i0] * (1 - frac) + table[i1] * frac;
  }

  function sampleBilinearWavetable(grid, morphX, morphY, phase) {
    var mx = Math.max(0, Math.min(1, Number.isFinite(morphX) ? morphX : 0));
    var my = Math.max(0, Math.min(1, Number.isFinite(morphY) ? morphY : 0));
    var gx = mx * (grid.cols - 1);
    var gy = my * (grid.rows - 1);

    var x0 = Math.floor(gx);
    var y0 = Math.floor(gy);
    var x1 = Math.min(grid.cols - 1, x0 + 1);
    var y1 = Math.min(grid.rows - 1, y0 + 1);
    var fx = gx - x0;
    var fy = gy - y0;

    var v00 = sampleFrame(grid.frames[y0][x0], phase);
    var v10 = sampleFrame(grid.frames[y0][x1], phase);
    var v01 = sampleFrame(grid.frames[y1][x0], phase);
    var v11 = sampleFrame(grid.frames[y1][x1], phase);

    var top = v00 * (1 - fx) + v10 * fx;
    var bot = v01 * (1 - fx) + v11 * fx;
    return top * (1 - fy) + bot * fy;
  }

  function renderWavetableSynth(freqHz, length, sampleRate, opts) {
    var options = opts || {};
    var sr = sampleRate || 44100;
    var n = Math.max(64, Math.round(length || sr));
    var f = Math.max(20, Math.min(sr * 0.45, Number.isFinite(freqHz) ? freqHz : 220));
    var maxH = computeNyquistMaxHarmonic(f, sr);
    var grid = createWavetableGrid(4, 4, 256, maxH);
    var mx = options.morphX !== undefined ? options.morphX : 0.5;
    var my = options.morphY !== undefined ? options.morphY : 0.5;

    var out = new Float32Array(n);
    var phase = 0;
    var inc = f / sr;
    for (var i = 0; i < n; i++) {
      var s = sampleBilinearWavetable(grid, mx, my, phase);
      out[i] = Number.isFinite(s) ? s : 0;
      phase += inc;
    }
    return { samples: out, maxHarmonic: maxH };
  }

  var modalEl = null;
  var audioCtx = null;

  function playBuffer(samples, sampleRate) {
    if (typeof window === 'undefined') return;
    if (!audioCtx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    var buf = audioCtx.createBuffer(1, samples.length, sampleRate);
    buf.getChannelData(0).set(samples);
    var src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);
    src.start();
  }

  function drawWaterfall(canvas, grid, mx, my) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    var slices = 10;
    for (var s = 0; s < slices; s++) {
      var yOff = 40 + s * 18;
      var xOff = 20 + s * 6;
      ctx.strokeStyle = s === Math.round(my * (slices - 1)) ? '#f59e0b' : 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var i = 0; i <= 120; i++) {
        var ph = i / 120;
        var val = sampleBilinearWavetable(grid, mx, s / (slices - 1), ph);
        var px = xOff + ph * (w - 100);
        var py = yOff - val * 26;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'wtm-modal is-open';
    modalEl.innerHTML =
      '<div class="wtm-dialog" role="dialog" aria-modal="true" aria-label="2D Bilinear Wavetable Morphing Synth">' +
      '  <div class="wtm-header">' +
      '    <h2>2D Bilinear Wavetable Spectral Morphing Synth</h2>' +
      '    <button type="button" class="wtm-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="wtm-controls">' +
      '    <label>Morph X: <input type="range" id="wtm-mx" min="0" max="1" step="0.02" value="0.5"></label>' +
      '    <label>Morph Y: <input type="range" id="wtm-my" min="0" max="1" step="0.02" value="0.5"></label>' +
      '    <label>Pitch (Hz): <input type="range" id="wtm-freq" min="110" max="880" step="10" value="220"></label>' +
      '    <button type="button" id="wtm-play">Play Tone</button>' +
      '  </div>' +
      '  <canvas id="wtm-canvas" width="560" height="260"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#wtm-canvas');
    var mxEl = modalEl.querySelector('#wtm-mx');
    var myEl = modalEl.querySelector('#wtm-my');
    var freqEl = modalEl.querySelector('#wtm-freq');
    var grid = createWavetableGrid(4, 4, 256, 24);

    function update() {
      drawWaterfall(canvas, grid, parseFloat(mxEl.value), parseFloat(myEl.value));
    }

    mxEl.addEventListener('input', update);
    myEl.addEventListener('input', update);
    modalEl.querySelector('#wtm-play').addEventListener('click', function () {
      var res = renderWavetableSynth(parseFloat(freqEl.value), 44100 * 0.8, 44100, {
        morphX: parseFloat(mxEl.value),
        morphY: parseFloat(myEl.value)
      });
      playBuffer(res.samples, 44100);
    });
    modalEl.querySelector('.wtm-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    buildBandLimitedFrame: buildBandLimitedFrame,
    computeNyquistMaxHarmonic: computeNyquistMaxHarmonic,
    createWavetableGrid: createWavetableGrid,
    sampleBilinearWavetable: sampleBilinearWavetable,
    renderWavetableSynth: renderWavetableSynth,
    openModal: openModal,
    closeModal: closeModal
  };
});
