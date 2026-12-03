/**
 * assets/js/shepard-tone.js
 * Shepard Tone & Perpetual Pitch Illusion Synthesizer Engine
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ShepardTone = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Gaussian bell curve gain calculator in log-frequency space
  // Normalized x in [0, 1] range representing log-frequency octave position
  function calculateGaussianGain(x, center = 0.5, sigma = 0.18) {
    const diff = x - center;
    return Math.exp(-0.5 * (diff * diff) / (sigma * sigma));
  }

  // Calculate frequency for a partial given normalized position x in [0, 1]
  function calculateFrequency(x, minFreq, maxFreq) {
    // f = f_min * (f_max / f_min)^x
    return minFreq * Math.pow(maxFreq / minFreq, x);
  }

  // Normalize RMS gain across N partials to prevent clipping
  function calculateNormalizedGains(partialPositions, center = 0.5, sigma = 0.18) {
    const rawGains = partialPositions.map(pos => calculateGaussianGain(pos, center, sigma));
    const sumSquares = rawGains.reduce((sum, g) => sum + g * g, 0);
    const rms = Math.sqrt(sumSquares) || 1;
    // Scale so overall signal stays within [-0.7, 0.7] peak
    const scale = 0.7 / rms;
    return rawGains.map(g => g * scale);
  }

  class ShepardToneSynthesizer {
    constructor(options = {}) {
      this.voiceCount = options.voiceCount || 7;
      this.minFreq = options.minFreq || 32.7; // C1
      this.maxFreq = options.maxFreq || 4186.0; // C8
      this.speed = options.speed !== undefined ? options.speed : 0.05; // cycles per second
      this.direction = options.direction || 'ascending'; // 'ascending', 'descending', 'paused'
      this.masterVolume = options.masterVolume !== undefined ? options.masterVolume : 0.6;
      this.center = options.center || 0.5;
      this.sigma = options.sigma || 0.18;

      this.audioCtx = null;
      this.masterGain = null;
      this.voices = [];
      this.phase = 0; // global cycle phase [0, 1)
      this.isPlaying = false;
      this.lastTimestamp = 0;
    }

    initAudio() {
      if (typeof window === 'undefined') return;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      this.audioCtx = new AudioContextClass();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.setValueAtTime(this.masterVolume, this.audioCtx.currentTime);
      this.masterGain.connect(this.audioCtx.destination);

      this.voices = [];
      for (let i = 0; i < this.voiceCount; i++) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        gain.gain.setValueAtTime(0, this.audioCtx.currentTime);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start();

        this.voices.push({
          osc,
          gain,
          offset: i / this.voiceCount
        });
      }
    }

    setVoiceCount(count) {
      const wasPlaying = this.isPlaying;
      if (this.isPlaying) this.stop();
      this.voiceCount = Math.max(4, Math.min(10, count));
      if (wasPlaying) this.start();
    }

    setSpeed(speed) {
      this.speed = Math.max(0.005, Math.min(0.25, speed));
    }

    setDirection(dir) {
      this.direction = dir;
    }

    setMasterVolume(vol) {
      this.masterVolume = Math.max(0, Math.min(1, vol));
      if (this.masterGain && this.audioCtx) {
        this.masterGain.gain.setValueAtTime(this.masterVolume, this.audioCtx.currentTime);
      }
    }

    // Step the mathematical phase state and return current partial telemetry
    update(dt) {
      if (this.direction !== 'paused') {
        const delta = this.speed * dt;
        if (this.direction === 'ascending') {
          this.phase = (this.phase + delta) % 1.0;
        } else {
          this.phase = (this.phase - delta) % 1.0;
          if (this.phase < 0) this.phase += 1.0;
        }
      }

      // Compute normalized positions and frequencies for all voices
      const partials = [];
      for (let i = 0; i < this.voiceCount; i++) {
        const normPos = (this.phase + (i / this.voiceCount)) % 1.0;
        const freq = calculateFrequency(normPos, this.minFreq, this.maxFreq);
        partials.push({
          index: i,
          normPos,
          freq
        });
      }

      const positions = partials.map(p => p.normPos);
      const gains = calculateNormalizedGains(positions, this.center, this.sigma);

      for (let i = 0; i < partials.length; i++) {
        partials[i].gain = gains[i];
      }

      // If active Web Audio nodes exist, update oscillator frequencies and gains
      if (this.audioCtx && this.voices.length === this.voiceCount) {
        const now = this.audioCtx.currentTime;
        for (let i = 0; i < this.voices.length; i++) {
          const v = this.voices[i];
          const p = partials[i];
          v.osc.frequency.setTargetAtTime(p.freq, now, 0.015);
          v.gain.gain.setTargetAtTime(p.gain, now, 0.015);
        }
      }

      return partials;
    }

    start() {
      if (!this.audioCtx) {
        this.initAudio();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      this.isPlaying = true;
    }

    stop() {
      this.isPlaying = false;
      if (this.voices) {
        for (let i = 0; i < this.voices.length; i++) {
          try {
            this.voices[i].osc.stop();
            this.voices[i].osc.disconnect();
            this.voices[i].gain.disconnect();
          } catch (e) {
            // Already disconnected
          }
        }
        this.voices = [];
      }
      if (this.audioCtx) {
        try {
          this.audioCtx.close();
        } catch (e) {}
        this.audioCtx = null;
      }
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="shepard-tone-synth">
        <div class="st-header">
          <div class="st-title">Shepard Tone & Perpetual Pitch Synthesizer</div>
        </div>
        <div class="st-visualizer-box">
          <canvas id="st-canvas" width="800" height="340" class="st-canvas"></canvas>
          <div class="st-stats-badge" id="st-stats">Phase: 0.00 | Voices: 7</div>
        </div>
        <div class="st-controls-grid">
          <div class="st-group">
            <label>Glissando Direction</label>
            <select id="st-dir-select">
              <option value="ascending">Ascending (Infinite Rise)</option>
              <option value="descending">Descending (Infinite Fall)</option>
              <option value="paused">Paused</option>
            </select>
          </div>
          <div class="st-group">
            <label>Octave Voices <span id="st-voice-val">7</span></label>
            <input type="range" id="st-voice-range" min="4" max="10" value="7" step="1">
          </div>
          <div class="st-group">
            <label>Glissando Speed <span id="st-speed-val">0.05</span></label>
            <input type="range" id="st-speed-range" min="0.01" max="0.15" value="0.05" step="0.005">
          </div>
          <div class="st-group">
            <label>Master Volume <span id="st-vol-val">60%</span></label>
            <input type="range" id="st-vol-range" min="0" max="1" value="0.6" step="0.05">
          </div>
        </div>
        <div class="st-btn-bar">
          <button class="st-btn st-btn-primary" id="st-btn-power">Start Synthesizer</button>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#st-canvas');
    const ctx = canvas.getContext('2d');
    const synth = new ShepardToneSynthesizer();
    const powerBtn = container.querySelector('#st-btn-power');
    const dirSel = container.querySelector('#st-dir-select');
    const voiceRange = container.querySelector('#st-voice-range');
    const voiceVal = container.querySelector('#st-voice-val');
    const speedRange = container.querySelector('#st-speed-range');
    const speedVal = container.querySelector('#st-speed-val');
    const volRange = container.querySelector('#st-vol-range');
    const volVal = container.querySelector('#st-vol-val');
    const statsEl = container.querySelector('#st-stats');

    let animId = null;
    let lastTime = performance.now();

    function draw(partials) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const padding = 50;
      const plotW = canvas.width - padding * 2;
      const plotH = canvas.height - padding * 2;
      const baselineY = canvas.height - padding;

      // Draw background grid
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      for (let f = 0; f <= 1.0; f += 0.2) {
        const x = padding + f * plotW;
        ctx.beginPath();
        ctx.moveTo(x, padding);
        ctx.lineTo(x, baselineY);
        ctx.stroke();
      }

      // Draw Gaussian Bell Envelope curve
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 0; px <= plotW; px += 2) {
        const normX = px / plotW;
        const gain = calculateGaussianGain(normX, synth.center, synth.sigma);
        const y = baselineY - gain * (plotH * 0.85);
        if (px === 0) ctx.moveTo(padding + px, y);
        else ctx.lineTo(padding + px, y);
      }
      ctx.stroke();

      // Draw gliding octave partial dots and stems
      for (let i = 0; i < partials.length; i++) {
        const p = partials[i];
        const x = padding + p.normPos * plotW;
        const stemHeight = p.gain * (plotH * 0.85);
        const y = baselineY - stemHeight;

        // Stem
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, baselineY);
        ctx.lineTo(x, y);
        ctx.stroke();

        // Dot
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Label frequency
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(p.freq)} Hz`, x, y - 10);
      }

      statsEl.textContent = `Phase: ${synth.phase.toFixed(2)} | Voices: ${synth.voiceCount} | Dir: ${synth.direction}`;
    }

    function loop(time) {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;

      const partials = synth.update(dt);
      draw(partials);

      animId = requestAnimationFrame(loop);
    }
    animId = requestAnimationFrame(loop);

    powerBtn.addEventListener('click', () => {
      if (!synth.isPlaying) {
        synth.start();
        powerBtn.textContent = 'Stop Synthesizer';
        powerBtn.classList.remove('st-btn-primary');
      } else {
        synth.stop();
        powerBtn.textContent = 'Start Synthesizer';
        powerBtn.classList.add('st-btn-primary');
      }
    });

    dirSel.addEventListener('change', (e) => {
      synth.setDirection(e.target.value);
    });

    voiceRange.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      voiceVal.textContent = v;
      synth.setVoiceCount(v);
    });

    speedRange.addEventListener('input', (e) => {
      const s = parseFloat(e.target.value);
      speedVal.textContent = s.toFixed(3);
      synth.setSpeed(s);
    });

    volRange.addEventListener('input', (e) => {
      const vol = parseFloat(e.target.value);
      volVal.textContent = `${Math.round(vol * 100)}%`;
      synth.setMasterVolume(vol);
    });

    return {
      synth,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
        synth.stop();
      }
    };
  }

  return {
    calculateGaussianGain,
    calculateFrequency,
    calculateNormalizedGains,
    ShepardToneSynthesizer,
    initWorkbench
  };
});
