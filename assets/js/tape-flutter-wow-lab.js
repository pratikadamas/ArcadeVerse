(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTapeFlutterWowLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function readFractionalDelay(ring, writeIdx, delaySamples) {
    var len = ring.length;
    var d = Math.max(0, Math.min(len - 2, isFinite(delaySamples) ? delaySamples : 0));
    var i0 = Math.floor(d);
    var frac = d - i0;
    var idx0 = (writeIdx - i0 + len) % len;
    var idx1 = (writeIdx - i0 - 1 + len) % len;
    return ring[idx0] * (1.0 - frac) + ring[idx1] * frac;
  }

  function tapeSaturation(x, drive) {
    var d = Math.max(0.1, drive || 1.5);
    var v = isFinite(x) ? x : 0;
    return Math.tanh(v * d) / Math.tanh(d);
  }

  function createTapeTransport(opts) {
    var o = opts || {};
    return {
      sampleRate: o.sampleRate || 48000,
      wowRateHz: typeof o.wowRateHz === "number" ? o.wowRateHz : 0.8,
      wowDepthSamples: typeof o.wowDepthSamples === "number" ? o.wowDepthSamples : 18,
      flutterRateHz: typeof o.flutterRateHz === "number" ? o.flutterRateHz : 14.0,
      flutterDepthSamples: typeof o.flutterDepthSamples === "number" ? o.flutterDepthSamples : 4,
      drive: typeof o.drive === "number" ? o.drive : 1.6,
      azimuthSamples: typeof o.azimuthSamples === "number" ? o.azimuthSamples : 3,
      ring: new Float32Array(2048),
      writeIdx: 0,
      sampleCounter: 0
    };
  }

  function processTapeBuffer(transport, input) {
    var out = new Float32Array(input.length);
    var baseDelay = transport.wowDepthSamples + transport.flutterDepthSamples + 8;
    var minDelay = Infinity;
    var maxDelay = -Infinity;

    for (var i = 0; i < input.length; i++) {
      var t = transport.sampleCounter / transport.sampleRate;
      var wow = Math.sin(2.0 * Math.PI * transport.wowRateHz * t) * transport.wowDepthSamples;
      var flutter = Math.sin(2.0 * Math.PI * transport.flutterRateHz * t) * transport.flutterDepthSamples;
      var delay = baseDelay + wow + flutter;
      if (delay < minDelay) minDelay = delay;
      if (delay > maxDelay) maxDelay = delay;

      var s = isFinite(input[i]) ? input[i] : 0;
      transport.ring[transport.writeIdx] = s;
      var delayed = readFractionalDelay(transport.ring, transport.writeIdx, delay);
      out[i] = tapeSaturation(delayed, transport.drive);

      transport.writeIdx = (transport.writeIdx + 1) % transport.ring.length;
      transport.sampleCounter++;
    }

    return {
      output: out,
      minDelay: minDelay,
      maxDelay: maxDelay
    };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    wowDepth: 18,
    flutterDepth: 4,
    drive: 1.6,
    phase: 0,
    rafId: null
  };

  function renderTransport() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("tfw-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    state.phase += 0.04;
    // Draw left and right tape reels
    [w * 0.3, w * 0.7].forEach(function (cx) {
      var cy = h * 0.5;
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 62, 0, Math.PI * 2);
      ctx.stroke();

      for (var k = 0; k < 3; k++) {
        var a = state.phase + (k * Math.PI * 2) / 3;
        ctx.strokeStyle = "#f59e0b";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
        ctx.stroke();
      }
    });

    state.rafId = requestAnimationFrame(renderTransport);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "tfw-modal";
    modal.innerHTML =
      '<div class="tfw-panel">' +
      '  <div class="tfw-header">' +
      '    <h2 class="tfw-title">Reel-to-Reel Tape Wow, Flutter &amp; Saturation</h2>' +
      '    <button class="tfw-close-btn" id="tfw-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="tfw-body">' +
      '    <canvas id="tfw-canvas" width="380" height="220"></canvas>' +
      '    <div class="tfw-controls">' +
      '      <div class="tfw-group">' +
      '        <div class="tfw-row"><span>Wow Depth</span><span class="tfw-val" id="tfw-wow-val">18</span></div>' +
      '        <input class="tfw-slider" id="tfw-wow" type="range" min="0" max="40" value="18">' +
      '        <div class="tfw-row"><span>Flutter Depth</span><span class="tfw-val" id="tfw-flut-val">4</span></div>' +
      '        <input class="tfw-slider" id="tfw-flut" type="range" min="0" max="15" value="4">' +
      '        <div class="tfw-row"><span>Tape Drive</span><span class="tfw-val" id="tfw-drv-val">1.6</span></div>' +
      '        <input class="tfw-slider" id="tfw-drv" type="range" min="0.5" max="4.0" step="0.1" value="1.6">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="tfw-stats"><span>Fractional-Delay LFO</span><span>Tanh Hysteresis Saturation</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("tfw-wow").addEventListener("input", function (e) {
      state.wowDepth = parseInt(e.target.value, 10);
      document.getElementById("tfw-wow-val").textContent = String(state.wowDepth);
    });
    document.getElementById("tfw-flut").addEventListener("input", function (e) {
      state.flutterDepth = parseInt(e.target.value, 10);
      document.getElementById("tfw-flut-val").textContent = String(state.flutterDepth);
    });
    document.getElementById("tfw-drv").addEventListener("input", function (e) {
      state.drive = parseFloat(e.target.value);
      document.getElementById("tfw-drv-val").textContent = state.drive.toFixed(1);
    });
    document.getElementById("tfw-close-btn").addEventListener("click", closeModal);
    renderTransport();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    readFractionalDelay: readFractionalDelay,
    tapeSaturation: tapeSaturation,
    createTapeTransport: createTapeTransport,
    processTapeBuffer: processTapeBuffer,
    openModal: openModal,
    closeModal: closeModal
  };
});
