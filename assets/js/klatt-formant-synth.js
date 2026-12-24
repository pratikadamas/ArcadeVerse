(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKlattFormantSynth = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VOWEL_PRESETS = {
    a: {
      name: '/a/',
      f0: 120,
      formants: [
        { freq: 730, bw: 80 },
        { freq: 1090, bw: 100 },
        { freq: 2440, bw: 120 },
        { freq: 3400, bw: 150 }
      ]
    },
    i: {
      name: '/i/',
      f0: 120,
      formants: [
        { freq: 270, bw: 60 },
        { freq: 2290, bw: 90 },
        { freq: 3010, bw: 120 },
        { freq: 3500, bw: 150 }
      ]
    },
    u: {
      name: '/u/',
      f0: 120,
      formants: [
        { freq: 300, bw: 65 },
        { freq: 870, bw: 80 },
        { freq: 2240, bw: 110 },
        { freq: 3300, bw: 150 }
      ]
    }
  };

  function createResonator(freq, bw, sampleRate) {
    if (!Number.isFinite(freq) || freq <= 0 || !Number.isFinite(bw) || bw <= 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new Error('Resonator freq, bw, and sampleRate must be positive finite numbers.');
    }
    var r = Math.exp((-Math.PI * bw) / sampleRate);
    var c = -r * r;
    var b = 2 * r * Math.cos((2 * Math.PI * freq) / sampleRate);
    var a = 1 - b - c;
    var y1 = 0;
    var y2 = 0;

    return function (x) {
      var y = a * x + b * y1 + c * y2;
      y2 = y1;
      y1 = y;
      return y;
    };
  }

  function createAntiResonator(freq, bw, sampleRate) {
    if (!Number.isFinite(freq) || freq <= 0 || !Number.isFinite(bw) || bw <= 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new Error('Anti-resonator freq, bw, and sampleRate must be positive finite numbers.');
    }
    var r = Math.exp((-Math.PI * bw) / sampleRate);
    var c = -r * r;
    var b = 2 * r * Math.cos((2 * Math.PI * freq) / sampleRate);
    var denom = 1 - b - c;
    var a = Math.abs(denom) > 1e-12 ? 1 / denom : 1;
    var x1 = 0;
    var x2 = 0;

    return function (x) {
      var y = a * (x - b * x1 - c * x2);
      x2 = x1;
      x1 = x;
      return y;
    };
  }

  function rosenbergPulse(phase, oq, sq) {
    var openEnd = oq * sq;
    var closeEnd = oq;
    if (phase < openEnd) {
      return 0.5 * (1 - Math.cos((Math.PI * phase) / openEnd));
    }
    if (phase < closeEnd) {
      return Math.cos((Math.PI * (phase - openEnd)) / (2 * (closeEnd - openEnd)));
    }
    return 0;
  }

  /**
   * Synthesizes a vowel waveform using a Rosenberg glottal pulse train
   * cascaded through 2nd-order vocal-tract formant resonators.
   */
  function synthesizeVowel(presetOrParams, durationSec, sampleRate, f0Override) {
    var cfg = typeof presetOrParams === 'string' ? VOWEL_PRESETS[presetOrParams] : presetOrParams;
    if (!cfg || !Array.isArray(cfg.formants) || cfg.formants.length === 0) {
      throw new Error('Invalid vowel preset or formant configuration.');
    }
    var sr = typeof sampleRate === 'number' && sampleRate > 0 ? sampleRate : 16000;
    var dur = typeof durationSec === 'number' && durationSec > 0 ? durationSec : 0.25;
    var f0 = typeof f0Override === 'number' && f0Override > 0 ? f0Override : (cfg.f0 || 120);

    var resonators = cfg.formants.map(function (f) {
      return createResonator(f.freq, f.bw, sr);
    });
    var anti = cfg.nasalZero ? createAntiResonator(cfg.nasalZero.freq, cfg.nasalZero.bw, sr) : null;

    var numSamples = Math.floor(sr * dur);
    var out = new Float32Array(numSamples);
    var phase = 0;
    var phaseInc = f0 / sr;
    var maxAbs = 0;

    for (var i = 0; i < numSamples; i++) {
      var glottal = rosenbergPulse(phase, 0.55, 0.7);
      phase += phaseInc;
      if (phase >= 1) phase -= 1;

      var sig = glottal;
      if (anti) sig = anti(sig);
      for (var r = 0; r < resonators.length; r++) {
        sig = resonators[r](sig);
      }
      out[i] = sig;
      var a = Math.abs(sig);
      if (a > maxAbs) maxAbs = a;
    }

    if (maxAbs > 1e-9) {
      for (var j = 0; j < numSamples; j++) {
        out[j] /= maxAbs;
      }
    }
    return out;
  }

  /**
   * Computes Hann-windowed DFT magnitude spectrum for spectral peak verification.
   */
  function computeMagnitudeSpectrum(samples, sampleRate, fftSize) {
    var N = typeof fftSize === 'number' && fftSize >= 64 ? fftSize : 1024;
    var start = Math.max(0, Math.floor((samples.length - N) / 2));
    var mags = [];
    var half = Math.floor(N / 2);

    for (var k = 0; k <= half; k++) {
      var re = 0;
      var im = 0;
      var omega = (2 * Math.PI * k) / N;
      for (var n = 0; n < N; n++) {
        var s = start + n < samples.length ? samples[start + n] : 0;
        var win = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (N - 1)));
        var v = s * win;
        re += v * Math.cos(omega * n);
        im -= v * Math.sin(omega * n);
      }
      mags.push({
        freq: (k * sampleRate) / N,
        mag: Math.hypot(re, im)
      });
    }
    return mags;
  }

  function findSpectralPeaks(spectrum, minFreq, maxFreq, limit) {
    var peaks = [];
    for (var i = 1; i < spectrum.length - 1; i++) {
      var f = spectrum[i].freq;
      if (f < minFreq || f > maxFreq) continue;
      if (spectrum[i].mag > spectrum[i - 1].mag && spectrum[i].mag > spectrum[i + 1].mag) {
        peaks.push(spectrum[i]);
      }
    }
    peaks.sort(function (a, b) { return b.mag - a.mag; });
    return typeof limit === 'number' ? peaks.slice(0, limit) : peaks;
  }

  function mount(container) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var currentVowel = 'a';
    var f0 = 120;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'kfs-root';
    rootEl.innerHTML =
      '<div class="kfs-header">' +
      '  <div class="kfs-title">Klatt Formant Vowel Synthesizer</div>' +
      '  <div class="kfs-controls">' +
      '    <select class="kfs-select" data-role="vowel">' +
      '      <option value="a">Vowel /a/</option>' +
      '      <option value="i">Vowel /i/</option>' +
      '      <option value="u">Vowel /u/</option>' +
      '    </select>' +
      '    <button type="button" class="kfs-btn" data-role="play">Play Vowel</button>' +
      '  </div>' +
      '</div>' +
      '<canvas class="kfs-canvas" width="460" height="180"></canvas>' +
      '<div class="kfs-info"></div>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.kfs-canvas');
    var ctx = canvas.getContext('2d');
    var vowelSelect = rootEl.querySelector('[data-role="vowel"]');
    var playBtn = rootEl.querySelector('[data-role="play"]');
    var infoEl = rootEl.querySelector('.kfs-info');

    function render() {
      var sr = 16000;
      var samples = synthesizeVowel(currentVowel, 0.2, sr, f0);
      var spec = computeMagnitudeSpectrum(samples, sr, 512);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var maxMag = 1e-6;
      for (var i = 0; i < spec.length; i++) {
        if (spec[i].mag > maxMag) maxMag = spec[i].mag;
      }

      ctx.beginPath();
      for (var j = 0; j < spec.length; j++) {
        var x = (j / (spec.length - 1)) * canvas.width;
        var y = canvas.height - (spec[j].mag / maxMag) * (canvas.height - 20) - 10;
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();

      var preset = VOWEL_PRESETS[currentVowel];
      infoEl.textContent = 'Preset ' + preset.name + ' | F1: ' + preset.formants[0].freq +
        ' Hz | F2: ' + preset.formants[1].freq + ' Hz | F3: ' + preset.formants[2].freq + ' Hz';
    }

    vowelSelect.addEventListener('change', function () {
      currentVowel = vowelSelect.value;
      render();
    });

    playBtn.addEventListener('click', function () {
      var AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return;
      var actx = new AudioCtx();
      var sr = actx.sampleRate || 16000;
      var samples = synthesizeVowel(currentVowel, 0.45, sr, f0);
      var buf = actx.createBuffer(1, samples.length, sr);
      buf.getChannelData(0).set(samples);
      var src = actx.createBufferSource();
      src.buffer = buf;
      src.connect(actx.destination);
      src.start();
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
    VOWEL_PRESETS: VOWEL_PRESETS,
    createResonator: createResonator,
    createAntiResonator: createAntiResonator,
    rosenbergPulse: rosenbergPulse,
    synthesizeVowel: synthesizeVowel,
    computeMagnitudeSpectrum: computeMagnitudeSpectrum,
    findSpectralPeaks: findSpectralPeaks,
    mount: mount
  };
}));
