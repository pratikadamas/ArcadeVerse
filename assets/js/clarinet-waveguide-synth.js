(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeClarinetWaveguideSynth = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * Non-linear single-reed reflection table.
   * Maps pressure difference deltaP = p_bore - p_mouth to reflection coeff in [-1, 1].
   */
  function reedReflectionTable(deltaP, stiffness, offset) {
    var k = typeof stiffness === "number" ? stiffness : 0.7;
    var b = typeof offset === "number" ? offset : 0.7;
    var r = b - k * deltaP;
    if (r > 1.0) return 1.0;
    if (r < -1.0) return -1.0;
    return r;
  }

  /**
   * Create a cylindrical-bore clarinet waveguide voice state.
   */
  function createClarinetVoice(freq, sampleRate, opts) {
    var sr = sampleRate || 44100;
    var f0 = Math.max(80, Math.min(2000, freq || 261.63));
    var options = opts || {};
    // Half-wavelength delay line: phase-inverting bell reflection doubles effective period
    var delayLen = Math.max(4, Math.round(sr / (2 * f0)) - 1);
    return {
      freq: f0,
      sampleRate: sr,
      delayLine: new Float32Array(delayLen),
      writeIdx: 0,
      bellFilterState: 0,
      breathPressure: typeof options.breathPressure === "number" ? options.breathPressure : 0.65,
      reedStiffness: typeof options.reedStiffness === "number" ? options.reedStiffness : 0.7,
      reedOffset: typeof options.reedOffset === "number" ? options.reedOffset : 0.7,
      bellDamping: typeof options.bellDamping === "number" ? options.bellDamping : 0.35,
      bellReflectionGain: typeof options.bellReflectionGain === "number" ? options.bellReflectionGain : 0.96,
      noiseLevel: typeof options.noiseLevel === "number" ? options.noiseLevel : 0.018
    };
  }

  /**
   * Advance a clarinet voice by one sample.
   */
  function stepClarinetVoice(voice, envGain) {
    var len = voice.delayLine.length;
    var readIdx = voice.writeIdx;
    var boreOut = voice.delayLine[readIdx];

    // Phase-inverting open-bell reflection lowpass
    var a = 1.0 - voice.bellDamping;
    voice.bellFilterState = a * boreOut + voice.bellDamping * voice.bellFilterState;
    var bellReflected = -voice.bellReflectionGain * voice.bellFilterState;

    // Breath pressure with subtle turbulence noise
    var noise = (Math.random() * 2.0 - 1.0) * voice.noiseLevel;
    var pMouth = voice.breathPressure * envGain + noise;

    // Pressure difference across reed
    var deltaP = bellReflected - pMouth;
    var refl = reedReflectionTable(deltaP, voice.reedStiffness, voice.reedOffset);

    // Traveling wave injected into bore
    var boreIn = pMouth + deltaP * refl;
    if (boreIn > 1.0) boreIn = 1.0;
    if (boreIn < -1.0) boreIn = -1.0;

    voice.delayLine[voice.writeIdx] = boreIn;
    voice.writeIdx = (readIdx + 1) % len;

    // Output taken from bell radiation (high-pass difference of bore wave)
    var out = boreOut - voice.bellFilterState * 0.5;
    if (out > 1.0) out = 1.0;
    if (out < -1.0) out = -1.0;
    return out;
  }

  /**
   * Render a complete clarinet note buffer with breath pressure envelope.
   */
  function renderClarinetNote(freq, durationSec, sampleRate, opts) {
    var sr = sampleRate || 44100;
    var dur = durationSec || 0.6;
    var totalSamples = Math.max(1, Math.floor(sr * dur));
    var voice = createClarinetVoice(freq, sr, opts);
    var out = new Float32Array(totalSamples);

    var attackSamples = Math.max(1, Math.floor(sr * 0.035));
    var releaseSamples = Math.max(1, Math.floor(sr * 0.08));
    var releaseStart = Math.max(attackSamples, totalSamples - releaseSamples);

    for (var i = 0; i < totalSamples; i++) {
      var env = 1.0;
      if (i < attackSamples) {
        env = i / attackSamples;
      } else if (i >= releaseStart) {
        env = Math.max(0, (totalSamples - i) / releaseSamples);
      }
      out[i] = stepClarinetVoice(voice, env);
    }
    return out;
  }

  /**
   * Compute harmonic magnitudes at integer multiples of f0 using Goertzel/DFT.
   * Returns an array of magnitudes for harmonics 1..maxHarmonic.
   */
  function computeHarmonicMagnitudes(signal, sampleRate, f0, maxHarmonic) {
    var nMax = maxHarmonic || 6;
    var N = signal.length;
    var start = Math.floor(N * 0.25);
    var len = N - start;
    var mags = [];
    for (var h = 1; h <= nMax; h++) {
      var freq = f0 * h;
      var omega = (2.0 * Math.PI * freq) / sampleRate;
      var re = 0;
      var im = 0;
      for (var i = 0; i < len; i++) {
        var s = signal[start + i];
        re += s * Math.cos(omega * i);
        im -= s * Math.sin(omega * i);
      }
      mags.push(Math.sqrt(re * re + im * im) / len);
    }
    return mags;
  }

  // --- Browser UI & Web Audio Polyphonic Engine ---
  var state = {
    modalEl: null,
    audioCtx: null,
    breathPressure: 0.65,
    reedStiffness: 0.7,
    bellDamping: 0.35,
    activeNotes: 0,
    lastBuffer: null
  };

  var NOTES = [
    { name: "C4", freq: 261.63 },
    { name: "D4", freq: 293.66 },
    { name: "E4", freq: 329.63 },
    { name: "F4", freq: 349.23 },
    { name: "G4", freq: 392.00 },
    { name: "A4", freq: 440.00 },
    { name: "B4", freq: 493.88 },
    { name: "C5", freq: 523.25 }
  ];

  function ensureAudioCtx() {
    if (!state.audioCtx && typeof window !== "undefined") {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) state.audioCtx = new Ctx();
    }
    if (state.audioCtx && state.audioCtx.state === "suspended") {
      state.audioCtx.resume();
    }
    return state.audioCtx;
  }

  function playNote(freq) {
    var ctx = ensureAudioCtx();
    var sr = ctx ? ctx.sampleRate : 44100;
    var bufData = renderClarinetNote(freq, 0.75, sr, {
      breathPressure: state.breathPressure,
      reedStiffness: state.reedStiffness,
      bellDamping: state.bellDamping
    });
    state.lastBuffer = bufData;
    drawSpectrum(bufData, sr, freq);

    if (!ctx) return;
    var audioBuf = ctx.createBuffer(1, bufData.length, sr);
    audioBuf.getChannelData(0).set(bufData);
    var src = ctx.createBufferSource();
    src.buffer = audioBuf;
    var gain = ctx.createGain();
    gain.gain.value = 0.55;
    src.connect(gain);
    gain.connect(ctx.destination);
    state.activeNotes++;
    updateStats();
    src.onended = function () {
      state.activeNotes = Math.max(0, state.activeNotes - 1);
      updateStats();
    };
    src.start();
  }

  function drawSpectrum(bufData, sr, f0) {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("cws-spectrum-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var mags = computeHarmonicMagnitudes(bufData, sr, f0, 8);
    var maxMag = Math.max.apply(null, mags) || 1e-6;
    var barW = (w - 40) / mags.length;

    for (var i = 0; i < mags.length; i++) {
      var norm = mags[i] / maxMag;
      var barH = norm * (h - 44);
      var x = 20 + i * barW + 6;
      var y = h - 24 - barH;
      var isOdd = (i + 1) % 2 === 1;
      ctx.fillStyle = isOdd ? "#f59e0b" : "#334155";
      ctx.fillRect(x, y, barW - 12, barH);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px sans-serif";
      ctx.fillText("H" + (i + 1), x + 4, h - 8);
    }
  }

  function updateStats() {
    if (typeof document === "undefined") return;
    var el = document.getElementById("cws-stats-text");
    if (el) {
      el.textContent =
        "Active Voices: " +
        state.activeNotes +
        " | Breath: " +
        state.breathPressure.toFixed(2) +
        " | Stiffness: " +
        state.reedStiffness.toFixed(2);
    }
  }

  function openModal() {
    if (typeof document === "undefined") return;
    if (state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "cws-modal";
    modal.innerHTML =
      '<div class="cws-panel">' +
      '  <div class="cws-header">' +
      '    <h2 class="cws-title">Clarinet Waveguide Synthesizer</h2>' +
      '    <button class="cws-close-btn" id="cws-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="cws-body">' +
      '    <div class="cws-scope-wrap">' +
      '      <canvas id="cws-spectrum-canvas" width="440" height="220"></canvas>' +
      '      <div class="cws-keyboard" id="cws-keyboard"></div>' +
      "    </div>" +
      '    <div class="cws-controls">' +
      '      <div class="cws-control-group">' +
      '        <div class="cws-control-row"><span>Breath Pressure</span><span class="cws-val" id="cws-breath-val">0.65</span></div>' +
      '        <input class="cws-slider" id="cws-breath" type="range" min="0.2" max="1.0" step="0.01" value="0.65">' +
      "      </div>" +
      '      <div class="cws-control-group">' +
      '        <div class="cws-control-row"><span>Reed Stiffness</span><span class="cws-val" id="cws-stiff-val">0.70</span></div>' +
      '        <input class="cws-slider" id="cws-stiff" type="range" min="0.3" max="1.2" step="0.01" value="0.70">' +
      "      </div>" +
      '      <div class="cws-control-group">' +
      '        <div class="cws-control-row"><span>Bell Damping</span><span class="cws-val" id="cws-damp-val">0.35</span></div>' +
      '        <input class="cws-slider" id="cws-damp" type="range" min="0.05" max="0.85" step="0.01" value="0.35">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="cws-stats"><span id="cws-stats-text">Ready</span><span>Odd-Harmonic Cylindrical Bore</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var kb = document.getElementById("cws-keyboard");
    NOTES.forEach(function (n) {
      var btn = document.createElement("button");
      btn.className = "cws-key-btn";
      btn.textContent = n.name;
      btn.addEventListener("click", function () {
        playNote(n.freq);
      });
      kb.appendChild(btn);
    });

    document.getElementById("cws-close-btn").addEventListener("click", closeModal);
    document.getElementById("cws-breath").addEventListener("input", function (e) {
      state.breathPressure = parseFloat(e.target.value);
      document.getElementById("cws-breath-val").textContent = state.breathPressure.toFixed(2);
      updateStats();
    });
    document.getElementById("cws-stiff").addEventListener("input", function (e) {
      state.reedStiffness = parseFloat(e.target.value);
      document.getElementById("cws-stiff-val").textContent = state.reedStiffness.toFixed(2);
      updateStats();
    });
    document.getElementById("cws-damp").addEventListener("input", function (e) {
      state.bellDamping = parseFloat(e.target.value);
      document.getElementById("cws-damp-val").textContent = state.bellDamping.toFixed(2);
    });
    updateStats();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    reedReflectionTable: reedReflectionTable,
    createClarinetVoice: createClarinetVoice,
    stepClarinetVoice: stepClarinetVoice,
    renderClarinetNote: renderClarinetNote,
    computeHarmonicMagnitudes: computeHarmonicMagnitudes,
    openModal: openModal,
    closeModal: closeModal
  };
});
