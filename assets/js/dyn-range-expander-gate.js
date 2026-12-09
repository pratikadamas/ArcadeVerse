(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDynRangeExpanderGate = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function linearToDb(x) {
    return 20.0 * Math.log10(Math.max(1e-7, Math.abs(x)));
  }

  function dbToLinear(db) {
    return Math.pow(10.0, db / 20.0);
  }

  function createNoiseGate(opts) {
    var o = opts || {};
    var lookahead = Math.max(0, (o.lookaheadSamples || 64) | 0);
    return {
      openThreshDb: typeof o.openThreshDb === "number" ? o.openThreshDb : -24,
      closeThreshDb: typeof o.closeThreshDb === "number" ? o.closeThreshDb : -34,
      holdSamples: typeof o.holdSamples === "number" ? o.holdSamples : 256,
      lookaheadSamples: lookahead,
      floorDb: typeof o.floorDb === "number" ? o.floorDb : -60,
      ratio: typeof o.ratio === "number" ? o.ratio : 4.0,
      detectorMode: o.detectorMode === "rms" ? "rms" : "peak",
      ring: new Float32Array(Math.max(1, lookahead)),
      ringIdx: 0,
      isOpen: false,
      holdCounter: 0,
      gain: dbToLinear(typeof o.floorDb === "number" ? o.floorDb : -60),
      rmsSq: 0
    };
  }

  function processGateSample(gate, sample) {
    var absS = Math.abs(sample);
    var envVal = absS;
    if (gate.detectorMode === "rms") {
      gate.rmsSq = 0.98 * gate.rmsSq + 0.02 * (sample * sample);
      envVal = Math.sqrt(gate.rmsSq);
    }
    var envDb = linearToDb(envVal);

    // Dual-threshold Schmitt hysteresis
    if (!gate.isOpen) {
      if (envDb >= gate.openThreshDb) {
        gate.isOpen = true;
        gate.holdCounter = gate.holdSamples;
      }
    } else {
      if (envDb >= gate.closeThreshDb) {
        gate.holdCounter = gate.holdSamples;
      } else if (gate.holdCounter > 0) {
        gate.holdCounter--;
      } else {
        gate.isOpen = false;
      }
    }

    var targetGain = gate.isOpen ? 1.0 : dbToLinear(gate.floorDb);
    var coeff = targetGain > gate.gain ? 0.25 : 0.04;
    gate.gain += coeff * (targetGain - gate.gain);

    var delayed = sample;
    if (gate.lookaheadSamples > 0) {
      delayed = gate.ring[gate.ringIdx];
      gate.ring[gate.ringIdx] = sample;
      gate.ringIdx = (gate.ringIdx + 1) % gate.lookaheadSamples;
    }

    return delayed * gate.gain;
  }

  function processGateBuffer(gate, input) {
    var out = new Float32Array(input.length);
    var gains = new Float32Array(input.length);
    var openStates = new Uint8Array(input.length);
    for (var i = 0; i < input.length; i++) {
      out[i] = processGateSample(gate, input[i]);
      gains[i] = gate.gain;
      openStates[i] = gate.isOpen ? 1 : 0;
    }
    return { output: out, gains: gains, openStates: openStates };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    openDb: -24,
    closeDb: -34,
    lookahead: 64
  };

  function drawTransferCurve() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("drg-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();

    // Transfer curve (-60 dB to 0 dB)
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (var px = 0; px <= w; px += 4) {
      var inDb = -60 + (px / w) * 60;
      var outDb = inDb >= state.openDb ? inDb : Math.max(-60, inDb - (state.openDb - inDb) * 2.0);
      var py = h - ((outDb + 60) / 60) * h;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Hysteresis band
    var openX = ((state.openDb + 60) / 60) * w;
    var closeX = ((state.closeDb + 60) / 60) * w;
    ctx.fillStyle = "rgba(245, 158, 11, 0.16)";
    ctx.fillRect(closeX, 0, Math.max(2, openX - closeX), h);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "drg-modal";
    modal.innerHTML =
      '<div class="drg-panel">' +
      '  <div class="drg-header">' +
      '    <h2 class="drg-title">Lookahead Noise-Gate & Expander Lab</h2>' +
      '    <button class="drg-close-btn" id="drg-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="drg-body">' +
      '    <canvas id="drg-canvas" width="360" height="240"></canvas>' +
      '    <div class="drg-controls">' +
      '      <div class="drg-group">' +
      '        <div class="drg-row"><span>Open Thresh (dB)</span><span class="drg-val" id="drg-open-val">-24</span></div>' +
      '        <input class="drg-slider" id="drg-open" type="range" min="-50" max="-6" value="-24">' +
      '        <div class="drg-row"><span>Close Thresh (dB)</span><span class="drg-val" id="drg-close-val">-34</span></div>' +
      '        <input class="drg-slider" id="drg-close" type="range" min="-60" max="-12" value="-34">' +
      '        <div class="drg-row"><span>Lookahead (samples)</span><span class="drg-val" id="drg-la-val">64</span></div>' +
      '        <input class="drg-slider" id="drg-la" type="range" min="0" max="256" step="16" value="64">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="drg-stats"><span>Schmitt Hysteresis Band</span><span>Zero-Overshoot Ring Buffer</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("drg-open").addEventListener("input", function (e) {
      state.openDb = parseInt(e.target.value, 10);
      document.getElementById("drg-open-val").textContent = String(state.openDb);
      drawTransferCurve();
    });
    document.getElementById("drg-close").addEventListener("input", function (e) {
      state.closeDb = parseInt(e.target.value, 10);
      document.getElementById("drg-close-val").textContent = String(state.closeDb);
      drawTransferCurve();
    });
    document.getElementById("drg-la").addEventListener("input", function (e) {
      state.lookahead = parseInt(e.target.value, 10);
      document.getElementById("drg-la-val").textContent = String(state.lookahead);
    });
    document.getElementById("drg-close-btn").addEventListener("click", closeModal);
    drawTransferCurve();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    linearToDb: linearToDb,
    dbToLinear: dbToLinear,
    createNoiseGate: createNoiseGate,
    processGateSample: processGateSample,
    processGateBuffer: processGateBuffer,
    openModal: openModal,
    closeModal: closeModal
  };
});
