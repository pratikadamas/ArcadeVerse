(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LeslieHornCabinet = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function computeDopplerShift(baseFreq, rotorRpm, radiusM, angleRad) {
    const omega = (rotorRpm * 2 * Math.PI) / 60;
    const vTangential = omega * radiusM * Math.sin(angleRad);
    const cSound = 343.0;
    return baseFreq * (cSound / (cSound - vTangential));
  }

  function computeAmplitudeMod(angleRad, depth) {
    const d = Math.max(0, Math.min(1, depth));
    return 1 - d * 0.5 * (1 - Math.cos(angleRad));
  }

  var _modal = null;
  function renderLeslie(canvas, rpm, radius) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = 0; x < w; x++) {
      var ang = (x / w) * Math.PI * 2;
      var f = computeDopplerShift(440, rpm, radius, ang);
      var y = h * 0.5 - (f - 440) * 8;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#22c55e';
    ctx.beginPath();
    for (var j = 0; j < w; j++) {
      var am = computeAmplitudeMod((j / w) * Math.PI * 2, 0.85);
      var ay = h - 20 - am * (h * 0.45);
      if (j === 0) ctx.moveTo(j, ay);
      else ctx.lineTo(j, ay);
    }
    ctx.stroke();
  }
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-leslie-cabinet-modal';
    _modal.innerHTML = '<div class="av-leslie-cabinet"><div class="av-leslie-cabinet-head"><h2 class="av-leslie-cabinet-title">Dual-Rotor Leslie Horn &amp; Drum Modulator</h2><button class="av-leslie-cabinet-close" aria-label="Close">x</button></div><div class="av-leslie-cabinet-body"><canvas class="av-leslie-cabinet-canvas" width="660" height="220"></canvas><div class="av-leslie-cabinet-controls"><label>Horn RPM <input type="range" min="40" max="420" value="380" id="av-leslie-rpm"></label><span id="av-leslie-readout">380 RPM</span></div></div><div class="av-leslie-cabinet-stats"><span>Cyan: Doppler Pitch Shift</span><span>Green: Directional AM Envelope</span></div></div>';
    document.body.appendChild(_modal);
    var cvs = _modal.querySelector('canvas');
    var slider = _modal.querySelector('#av-leslie-rpm');
    var out = _modal.querySelector('#av-leslie-readout');
    _modal.querySelector('.av-leslie-cabinet-close').addEventListener('click', closeModal);
    slider.addEventListener('input', function () {
      var rpm = Number(slider.value);
      out.textContent = rpm + ' RPM | Peak=' + computeDopplerShift(440, rpm, 0.2, Math.PI / 2).toFixed(2) + ' Hz';
      renderLeslie(cvs, rpm, 0.2);
    });
    renderLeslie(cvs, 380, 0.2);
  }

  return { computeDopplerShift, computeAmplitudeMod, openModal, closeModal };
}));
