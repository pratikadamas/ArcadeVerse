(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBarkZwickerMasking = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var BARK_EDGES_HZ = [
    20, 100, 200, 300, 400, 510, 630, 770, 920, 1080, 1270, 1480,
    1720, 2000, 2320, 2700, 3150, 3700, 4400, 5300, 6400, 7700, 9500, 12000, 15500
  ];

  function hzToBark(freqHz) {
    if (typeof freqHz !== 'number' || !Number.isFinite(freqHz) || freqHz <= 0) {
      throw new Error('Frequency must be a positive finite number.');
    }
    return 13 * Math.atan(0.00076 * freqHz) + 3.5 * Math.atan(Math.pow(freqHz / 7500, 2));
  }

  function absoluteThresholdQuiet(freqHz) {
    if (typeof freqHz !== 'number' || !Number.isFinite(freqHz) || freqHz <= 0) {
      throw new Error('Frequency must be a positive finite number.');
    }
    var fk = freqHz / 1000;
    return 3.64 * Math.pow(fk, -0.8) - 6.5 * Math.exp(-0.6 * Math.pow(fk - 3.3, 2)) + 1e-3 * Math.pow(fk, 4);
  }

  function schroederSpreadingDb(dz) {
    var x = dz + 0.474;
    return 15.81 + 7.5 * x - 17.5 * Math.sqrt(1 + x * x);
  }

  function computeMaskingCurve(maskers) {
    if (!Array.isArray(maskers)) {
      throw new Error('Maskers must be an array.');
    }
    for (var m = 0; m < maskers.length; m++) {
      var mk = maskers[m];
      if (!mk || !Number.isFinite(mk.freqHz) || mk.freqHz <= 0 || !Number.isFinite(mk.splDb)) {
        throw new Error('Each masker must have positive finite freqHz and finite splDb.');
      }
    }

    var bands = [];
    for (var b = 0; b < 24; b++) {
      var centerHz = 0.5 * (BARK_EDGES_HZ[b] + BARK_EDGES_HZ[b + 1]);
      var centerBark = b + 0.5;
      var quietDb = absoluteThresholdQuiet(centerHz);
      var powerSum = Math.pow(10, quietDb / 10);

      for (var i = 0; i < maskers.length; i++) {
        var zMasker = hzToBark(maskers[i].freqHz);
        var dz = centerBark - zMasker;
        var spread = schroederSpreadingDb(dz);
        // Tone-masking-noise / masker offset (~14.5 dB)
        var maskedLevel = maskers[i].splDb + spread - 14.5;
        powerSum += Math.pow(10, maskedLevel / 10);
      }

      var maskedDb = 10 * Math.log10(powerSum);
      bands.push({
        band: b + 1,
        centerBark: centerBark,
        centerHz: centerHz,
        quietDb: quietDb,
        maskedDb: maskedDb
      });
    }

    return { bands: bands };
  }

  function isToneMasked(maskers, probeFreqHz, probeSplDb) {
    if (!Number.isFinite(probeFreqHz) || probeFreqHz <= 0 || !Number.isFinite(probeSplDb)) {
      throw new Error('Probe frequency and SPL must be finite (freqHz > 0).');
    }
    var zProbe = hzToBark(probeFreqHz);
    var quietDb = absoluteThresholdQuiet(probeFreqHz);
    var powerSum = Math.pow(10, quietDb / 10);

    for (var i = 0; i < maskers.length; i++) {
      var zMasker = hzToBark(maskers[i].freqHz);
      var dz = zProbe - zMasker;
      var maskedLevel = maskers[i].splDb + schroederSpreadingDb(dz) - 14.5;
      powerSum += Math.pow(10, maskedLevel / 10);
    }

    var thresholdDb = 10 * Math.log10(powerSum);
    return {
      masked: probeSplDb < thresholdDb,
      thresholdDb: thresholdDb,
      marginDb: probeSplDb - thresholdDb
    };
  }

  function mount(container) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var state = { freqHz: 1000, splDb: 75, probeHz: 1250, probeDb: 45 };

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'bzm-root';
    rootEl.innerHTML =
      '<div class="bzm-header"><div class="bzm-title">Bark-Scale Zwicker Masking Analyzer</div></div>' +
      '<div class="bzm-controls">' +
      '  <label class="bzm-row"><span>Masker Hz</span><input type="range" data-k="freqHz" min="100" max="8000" step="50" value="1000"><span data-v="freqHz">1000</span></label>' +
      '  <label class="bzm-row"><span>Masker dB</span><input type="range" data-k="splDb" min="20" max="100" step="1" value="75"><span data-v="splDb">75</span></label>' +
      '  <label class="bzm-row"><span>Probe Hz</span><input type="range" data-k="probeHz" min="100" max="8000" step="50" value="1250"><span data-v="probeHz">1250</span></label>' +
      '  <label class="bzm-row"><span>Probe dB</span><input type="range" data-k="probeDb" min="0" max="100" step="1" value="45"><span data-v="probeDb">45</span></label>' +
      '</div>' +
      '<canvas class="bzm-canvas" width="460" height="200"></canvas>' +
      '<div class="bzm-info"></div>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.bzm-canvas');
    var ctx = canvas.getContext('2d');
    var infoEl = rootEl.querySelector('.bzm-info');

    function render() {
      var maskers = [{ freqHz: state.freqHz, splDb: state.splDb }];
      var curve = computeMaskingCurve(maskers);
      var probeRes = isToneMasked(maskers, state.probeHz, state.probeDb);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      var mapY = function (db) {
        var clamped = Math.max(-10, Math.min(110, db));
        return canvas.height - ((clamped + 10) / 120) * (canvas.height - 20) - 10;
      };

      // Quiet threshold
      ctx.beginPath();
      curve.bands.forEach(function (b, idx) {
        var x = (idx / 23) * (canvas.width - 20) + 10;
        var y = mapY(b.quietDb);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Masked threshold
      ctx.beginPath();
      curve.bands.forEach(function (b, idx) {
        var x = (idx / 23) * (canvas.width - 20) + 10;
        var y = mapY(b.maskedDb);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Probe dot
      var pz = hzToBark(state.probeHz);
      var px = (Math.min(23.5, Math.max(0.5, pz)) / 24) * (canvas.width - 20) + 10;
      var py = mapY(state.probeDb);
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fillStyle = probeRes.masked ? '#ef4444' : '#10b981';
      ctx.fill();

      infoEl.textContent = (probeRes.masked ? 'MASKED' : 'AUDIBLE') +
        ' | Threshold at ' + state.probeHz + ' Hz: ' + probeRes.thresholdDb.toFixed(1) +
        ' dB SPL (Margin: ' + probeRes.marginDb.toFixed(1) + ' dB)';
    }

    rootEl.querySelector('.bzm-controls').addEventListener('input', function (evt) {
      var k = evt.target.getAttribute('data-k');
      if (!k) return;
      state[k] = parseFloat(evt.target.value);
      rootEl.querySelector('[data-v="' + k + '"]').textContent = String(state[k]);
      render();
    });

    render();

    return {
      render: render,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    BARK_EDGES_HZ: BARK_EDGES_HZ,
    hzToBark: hzToBark,
    absoluteThresholdQuiet: absoluteThresholdQuiet,
    schroederSpreadingDb: schroederSpreadingDb,
    computeMaskingCurve: computeMaskingCurve,
    isToneMasked: isToneMasked,
    mount: mount
  };
}));
