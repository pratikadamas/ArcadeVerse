/**
 * Interactive 2D Double-Slit Wave Interference & Diffraction Simulation Engine
 * Computes wave superposition amplitude A(x,y,t) = sum(sin(k*r_i - omega*t) / sqrt(r_i + 1)),
 * evaluates detector wall intensity profiles, and supports multi-point source dragging.
 * Pure Vanilla JS, Canvas ImageData, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WaveInterference = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  class WaveSimulator {
    constructor(width = 160, height = 160, options = {}) {
      this.width = width;
      this.height = height;
      this.wavelength = options.wavelength || 18;
      this.frequency = options.frequency || 1.8;
      this.slitSeparation = options.slitSeparation || 36;
      this.sources = [];
      this.setupSources(2);
      this.time = 0;
    }

    setupSources(count = 2) {
      this.sources = [];
      const midX = Math.floor(this.width * 0.2);
      const midY = Math.floor(this.height * 0.5);

      if (count === 1) {
        this.sources.push({ x: midX, y: midY });
      } else if (count === 2) {
        const halfD = Math.floor(this.slitSeparation * 0.5);
        this.sources.push({ x: midX, y: Math.max(2, midY - halfD) });
        this.sources.push({ x: midX, y: Math.min(this.height - 3, midY + halfD) });
      } else if (count === 3) {
        const d = Math.floor(this.slitSeparation * 0.5);
        this.sources.push({ x: midX, y: Math.max(2, midY - d) });
        this.sources.push({ x: midX, y: midY });
        this.sources.push({ x: midX, y: Math.min(this.height - 3, midY + d) });
      }
    }

    addCustomSource(x, y) {
      this.sources.push({
        x: Math.max(1, Math.min(this.width - 2, x)),
        y: Math.max(1, Math.min(this.height - 2, y))
      });
    }

    clearSources() {
      this.sources = [];
    }

    /**
     * Computes amplitude at (x, y) at time t.
     * Guarded with softening factor against division by zero.
     */
    computeAmplitude(x, y, t) {
      if (this.sources.length === 0) return 0;
      const k = (2 * Math.PI) / this.wavelength;
      const omega = this.frequency;
      let totalAmp = 0;

      for (let i = 0; i < this.sources.length; i++) {
        const s = this.sources[i];
        const dx = x - s.x;
        const dy = y - s.y;
        const r = Math.sqrt(dx * dx + dy * dy);
        // Softened 1/sqrt(r+1) attenuation to prevent division by zero
        const atten = 1.0 / Math.sqrt(r + 1.0);
        totalAmp += Math.sin(k * r - omega * t) * atten;
      }

      return totalAmp / Math.sqrt(this.sources.length);
    }

    step(dt = 0.05) {
      this.time += dt;
    }

    /**
     * Renders wave field onto ImageData pixel buffer.
     */
    renderToImageData(imgData) {
      const data = imgData.data;
      const w = this.width;
      const h = this.height;
      const t = this.time;
      let pIdx = 0;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const amp = this.computeAmplitude(x, y, t);
          // Normalized mapping to cyan/indigo fringe palette
          const val = Math.max(-1, Math.min(1, amp));
          let r = 0, g = 0, b = 0;

          if (val > 0) {
            // Positive crest: Cyan (#00f2fe)
            r = Math.floor(val * 40);
            g = Math.floor(val * 242);
            b = Math.floor(val * 254);
          } else {
            // Negative trough: Deep Indigo (#6366f1)
            const nVal = -val;
            r = Math.floor(nVal * 99);
            g = Math.floor(nVal * 102);
            b = Math.floor(nVal * 241);
          }

          data[pIdx] = r;
          data[pIdx + 1] = g;
          data[pIdx + 2] = b;
          data[pIdx + 3] = 255;
          pIdx += 4;
        }
      }
    }

    /**
     * Evaluates detector wall intensity profile along right edge x = width - 1.
     * @returns {Float32Array} normalized intensity [0, 1] across each y
     */
    computeDetectorProfile() {
      const profile = new Float32Array(this.height);
      const wallX = this.width - 1;
      const t = this.time;
      let maxI = 0.0001;

      for (let y = 0; y < this.height; y++) {
        const amp = this.computeAmplitude(wallX, y, t);
        const intensity = amp * amp;
        profile[y] = intensity;
        if (intensity > maxI) maxI = intensity;
      }

      for (let y = 0; y < this.height; y++) {
        profile[y] /= maxI;
      }

      return profile;
    }
  }

  function createStudio(container, options = {}) {
    if (!container) return null;

    const sim = new WaveSimulator(160, 160, options);

    container.innerHTML = `
      <div class="wave-sim-container">
        <div class="wave-sim-header">
          <h2 class="wave-sim-title">2D Wave Interference & Diffraction Simulator</h2>
          <span style="font-size:0.85rem;color:var(--wave-muted);">Wave Superposition Model</span>
        </div>
        <div class="wave-sim-workspace">
          <div class="wave-canvas-wrapper">
            <canvas class="wave-canvas" width="160" height="160"></canvas>
          </div>
          <div class="wave-detector-wrapper">
            <span style="font-size:0.7rem;color:var(--wave-muted);margin-bottom:4px;">Intensity</span>
            <canvas class="wave-detector-canvas" width="80" height="160"></canvas>
          </div>
          <div class="wave-controls-panel">
            <div class="wave-control-group">
              <label class="wave-control-label">Slit Configuration</label>
              <select class="wave-select" id="wave-slit-select">
                <option value="2" selected>Double Slit (Standard)</option>
                <option value="1">Single Slit</option>
                <option value="3">Triple Slit</option>
                <option value="custom">Custom Point Sources</option>
              </select>
            </div>
            <div class="wave-control-group">
              <label class="wave-control-label">Wavelength (&lambda;): <span id="wave-val-lambda">${sim.wavelength}</span></label>
              <input type="range" class="wave-range" id="wave-inp-lambda" min="8" max="40" value="${sim.wavelength}" />
            </div>
            <div class="wave-control-group">
              <label class="wave-control-label">Slit Separation (d): <span id="wave-val-sep">${sim.slitSeparation}</span></label>
              <input type="range" class="wave-range" id="wave-inp-sep" min="10" max="70" value="${sim.slitSeparation}" />
            </div>
            <div class="wave-control-group">
              <label class="wave-control-label">Frequency (&omega;): <span id="wave-val-freq">${sim.frequency}</span></label>
              <input type="range" class="wave-range" id="wave-inp-freq" min="0.5" max="4.0" step="0.1" value="${sim.frequency}" />
            </div>
            <div class="wave-btn-row">
              <button class="wave-btn" id="wave-btn-toggle">Pause</button>
              <button class="wave-btn wave-btn-secondary" id="wave-btn-reset">Reset</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const waveCanvas = container.querySelector('.wave-canvas');
    const waveCtx = waveCanvas.getContext('2d');
    const detectorCanvas = container.querySelector('.wave-detector-canvas');
    const detectorCtx = detectorCanvas.getContext('2d');

    const inpLambda = container.querySelector('#wave-inp-lambda');
    const valLambda = container.querySelector('#wave-val-lambda');
    const inpSep = container.querySelector('#wave-inp-sep');
    const valSep = container.querySelector('#wave-val-sep');
    const inpFreq = container.querySelector('#wave-inp-freq');
    const valFreq = container.querySelector('#wave-val-freq');
    const selectSlit = container.querySelector('#wave-slit-select');
    const btnToggle = container.querySelector('#wave-btn-toggle');
    const btnReset = container.querySelector('#wave-btn-reset');

    const imgData = waveCtx.createImageData(160, 160);
    let isRunning = true;
    let animId = null;

    inpLambda.addEventListener('input', (e) => {
      sim.wavelength = parseFloat(e.target.value);
      valLambda.textContent = e.target.value;
    });

    inpSep.addEventListener('input', (e) => {
      sim.slitSeparation = parseFloat(e.target.value);
      valSep.textContent = e.target.value;
      if (selectSlit.value !== 'custom') {
        sim.setupSources(parseInt(selectSlit.value, 10));
      }
    });

    inpFreq.addEventListener('input', (e) => {
      sim.frequency = parseFloat(e.target.value);
      valFreq.textContent = e.target.value;
    });

    selectSlit.addEventListener('change', (e) => {
      if (e.target.value !== 'custom') {
        sim.setupSources(parseInt(e.target.value, 10));
      }
    });

    waveCanvas.addEventListener('click', (e) => {
      const rect = waveCanvas.getBoundingClientRect();
      const clickX = Math.floor((e.clientX - rect.left) * (sim.width / rect.width));
      const clickY = Math.floor((e.clientY - rect.top) * (sim.height / rect.height));
      selectSlit.value = 'custom';
      sim.addCustomSource(clickX, clickY);
    });

    btnToggle.addEventListener('click', () => {
      isRunning = !isRunning;
      btnToggle.textContent = isRunning ? 'Pause' : 'Play';
    });

    btnReset.addEventListener('click', () => {
      sim.setupSources(2);
      selectSlit.value = '2';
      sim.time = 0;
    });

    function loop() {
      if (isRunning) {
        sim.step(0.08);
      }

      sim.renderToImageData(imgData);
      waveCtx.putImageData(imgData, 0, 0);

      // Draw source markers
      waveCtx.fillStyle = '#ffffff';
      sim.sources.forEach(s => {
        waveCtx.beginPath();
        waveCtx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
        waveCtx.fill();
      });

      // Render detector wall profile
      const profile = sim.computeDetectorProfile();
      detectorCtx.clearRect(0, 0, detectorCanvas.width, detectorCanvas.height);
      detectorCtx.strokeStyle = '#00f2fe';
      detectorCtx.lineWidth = 2;
      detectorCtx.beginPath();

      for (let y = 0; y < detectorCanvas.height; y++) {
        const x = profile[y] * (detectorCanvas.width - 8);
        if (y === 0) detectorCtx.moveTo(x, y);
        else detectorCtx.lineTo(x, y);
      }
      detectorCtx.stroke();

      animId = requestAnimationFrame(loop);
    }

    animId = requestAnimationFrame(loop);

    return {
      sim,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    WaveSimulator,
    createStudio
  };
}));
