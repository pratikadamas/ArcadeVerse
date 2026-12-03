/**
 * Karplus-Strong Plucked String Physical Modeling Synthesizer Studio (#1837)
 * Implements a pure JS Karplus-Strong ring-buffer delay line with fractional-delay
 * linear/allpass tuning, damping low-pass filter, pick-position comb excitation,
 * and decay-stretch parameter.
 * Pure Vanilla JS + Web Audio API. Zero external dependencies. Zero emojis.
 */

class KarplusStrongString {
  constructor(frequency = 220, sampleRate = 44100, options = {}) {
    this.sampleRate = sampleRate;
    this.frequency = frequency;
    this.damping = options.damping !== undefined ? options.damping : 0.5; // low-pass filter factor [0..1]
    this.decay = options.decay !== undefined ? options.decay : 0.992; // feedback gain [0.9..0.999]
    this.pickPosition = options.pickPosition !== undefined ? options.pickPosition : 0.2; // [0.05..0.5]
    this.brightness = options.brightness !== undefined ? options.brightness : 0.8; // initial noise burst filtering
    
    // Exact period in samples: N = sampleRate / frequency
    this.period = this.sampleRate / this.frequency;
    this.bufferSize = Math.max(2, Math.floor(this.period));
    this.fraction = this.period - this.bufferSize; // fractional delay for allpass/linear interpolation
    
    this.ringBuffer = new Float32Array(this.bufferSize + 2);
    this.writeIndex = 0;
    this.readIndex = 0;
    this.previousSample = 0;
    this.allpassState = 0;
    this.isActive = false;
  }

  setFrequency(freq) {
    this.frequency = Math.max(20, Math.min(4000, freq));
    this.period = this.sampleRate / this.frequency;
    const newSize = Math.max(2, Math.floor(this.period));
    this.fraction = this.period - newSize;
    if (newSize !== this.bufferSize) {
      this.bufferSize = newSize;
      const old = this.ringBuffer;
      this.ringBuffer = new Float32Array(this.bufferSize + 2);
      for (let i = 0; i < Math.min(old.length, this.ringBuffer.length); i++) {
        this.ringBuffer[i] = old[i];
      }
      this.writeIndex = this.writeIndex % this.bufferSize;
      this.readIndex = this.readIndex % this.bufferSize;
    }
  }

  // Excitation: noise burst filtered by pick position comb filter
  pluck(velocity = 1.0) {
    const pickK = Math.max(1, Math.round(this.bufferSize * this.pickPosition));
    const noise = new Float32Array(this.bufferSize);

    // Initial white noise burst weighted by brightness
    let lastNoise = 0;
    for (let i = 0; i < this.bufferSize; i++) {
      const white = (Math.random() * 2 - 1) * velocity;
      lastNoise = lastNoise * (1 - this.brightness) + white * this.brightness;
      noise[i] = lastNoise;
    }

    // Comb-filter excitation according to pick position: x[n] - x[n - pickK]
    for (let i = 0; i < this.bufferSize; i++) {
      const delayedIndex = (i - pickK + this.bufferSize) % this.bufferSize;
      const sample = noise[i] - 0.9 * noise[delayedIndex];
      this.ringBuffer[i] = sample;
    }

    this.writeIndex = 0;
    this.readIndex = 0;
    this.previousSample = 0;
    this.allpassState = 0;
    this.isActive = true;
  }

  // Step synthesis by one sample
  tick() {
    if (!this.isActive) return 0;

    // Read current sample from ring buffer
    const current = this.ringBuffer[this.readIndex];
    
    // Linear / Allpass fractional delay interpolation
    // Standard KS: 0.5 * (current + previous)
    const filtered = (current * (1 - this.damping) + this.previousSample * this.damping) * this.decay;
    this.previousSample = current;

    // First-order allpass fractional delay filter to ensure exact in-tune pitch
    // H(z) = (eta + z^-1) / (1 + eta * z^-1) where eta = (1 - C) / (1 + C)
    const C = this.fraction;
    const eta = (1 - C) / (1 + C + 1e-9);
    const interpolated = eta * filtered + this.allpassState;
    this.allpassState = filtered - eta * interpolated;

    // Write back into ring buffer
    this.ringBuffer[this.writeIndex] = interpolated;

    this.readIndex = (this.readIndex + 1) % this.bufferSize;
    this.writeIndex = (this.writeIndex + 1) % this.bufferSize;

    // Silence threshold detection
    if (Math.abs(interpolated) < 1e-5 && Math.abs(this.previousSample) < 1e-5) {
      this.isActive = false;
    }

    return interpolated;
  }

  // Measure current total RMS energy in the string
  getEnergy() {
    let sum = 0;
    for (let i = 0; i < this.bufferSize; i++) {
      sum += this.ringBuffer[i] * this.ringBuffer[i];
    }
    return Math.sqrt(sum / this.bufferSize);
  }
}

class KarplusStrongStudio {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.audioCtx = null;
    this.scriptNode = null;
    this.isPlaying = false;
    this.sampleRate = 44100;

    // Standard 6-guitar strings: E2 (82.41), A2 (110.00), D3 (146.83), G3 (196.00), B3 (246.94), E4 (329.63)
    this.stringFrequencies = [82.41, 110.00, 146.83, 196.00, 246.94, 329.63];
    this.strings = [];
    this.params = {
      damping: 0.5,
      decay: 0.994,
      pickPosition: 0.25,
      brightness: 0.85
    };

    this.initStrings();
    if (this.container) {
      this.initUI();
    }
  }

  initStrings() {
    this.strings = this.stringFrequencies.map(freq => {
      return new KarplusStrongString(freq, this.sampleRate, this.params);
    });
  }

  initAudio() {
    if (this.audioCtx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.audioCtx = new AudioContextClass();
    this.sampleRate = this.audioCtx.sampleRate;
    this.initStrings();

    const bufferSize = 2048;
    this.scriptNode = this.audioCtx.createScriptProcessor(bufferSize, 0, 1);
    this.scriptNode.onaudioprocess = (e) => {
      const output = e.outputBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        let sample = 0;
        for (let s = 0; s < this.strings.length; s++) {
          sample += this.strings[s].tick();
        }
        // Soft clipping
        output[i] = Math.tanh(sample * 0.8);
      }
    };
    this.scriptNode.connect(this.audioCtx.destination);
  }

  pluckString(index, velocity = 1.0) {
    if (!this.audioCtx) {
      this.initAudio();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    if (index >= 0 && index < this.strings.length) {
      this.strings[index].pluck(velocity);
    }
  }

  strumAll(direction = 'down') {
    if (!this.audioCtx) {
      this.initAudio();
    }
    const order = direction === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    order.forEach((strIdx, i) => {
      setTimeout(() => {
        this.pluckString(strIdx, 0.85);
      }, i * 35);
    });
  }

  updateParam(key, value) {
    this.params[key] = parseFloat(value);
    this.strings.forEach(s => {
      s[key] = this.params[key];
    });
  }

  initUI() {
    this.container.innerHTML = `
      <div class="ks-studio">
        <header class="ks-header">
          <h2>Karplus-Strong Plucked String Physical Modeling Synthesizer</h2>
          <div class="ks-transport">
            <button id="ks-strum-down" class="ks-btn">Strum Down</button>
            <button id="ks-strum-up" class="ks-btn">Strum Up</button>
          </div>
        </header>

        <div class="ks-controls-grid">
          <div class="ks-control-card">
            <label>Damping (LPF Filter): <span id="val-damping">${this.params.damping}</span></label>
            <input type="range" id="ks-damping" min="0.05" max="0.95" step="0.01" value="${this.params.damping}">
          </div>
          <div class="ks-control-card">
            <label>Decay (Resonance / Stretch): <span id="val-decay">${this.params.decay}</span></label>
            <input type="range" id="ks-decay" min="0.95" max="0.999" step="0.001" value="${this.params.decay}">
          </div>
          <div class="ks-control-card">
            <label>Pick Position (Harmonic Comb): <span id="val-pick">${this.params.pickPosition}</span></label>
            <input type="range" id="ks-pick" min="0.05" max="0.5" step="0.01" value="${this.params.pickPosition}">
          </div>
          <div class="ks-control-card">
            <label>Brightness (Burst Sharpness): <span id="val-brightness">${this.params.brightness}</span></label>
            <input type="range" id="ks-brightness" min="0.1" max="1.0" step="0.05" value="${this.params.brightness}">
          </div>
        </div>

        <div class="ks-fretboard-container">
          <canvas id="ks-scope" width="800" height="240"></canvas>
          <div class="ks-strings-lane">
            ${this.stringFrequencies.map((f, i) => `
              <button class="ks-string-btn" data-string="${i}">
                String ${i + 1} (${f.toFixed(1)} Hz)
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    // Bind events
    this.container.querySelector('#ks-strum-down').addEventListener('click', () => this.strumAll('down'));
    this.container.querySelector('#ks-strum-up').addEventListener('click', () => this.strumAll('up'));

    const bindSlider = (id, paramKey) => {
      const slider = this.container.querySelector(`#${id}`);
      const label = this.container.querySelector(`#val-${paramKey}`);
      slider.addEventListener('input', (e) => {
        label.textContent = e.target.value;
        this.updateParam(paramKey, e.target.value);
      });
    };

    bindSlider('ks-damping', 'damping');
    bindSlider('ks-decay', 'decay');
    bindSlider('ks-pick', 'pickPosition');
    bindSlider('ks-brightness', 'brightness');

    const strBtns = this.container.querySelectorAll('.ks-string-btn');
    strBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.string, 10);
        this.pluckString(idx, 0.9);
      });
    });

    this.initCanvasAnimation();
  }

  initCanvasAnimation() {
    const canvas = this.container.querySelector('#ks-scope');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const render = () => {
      requestAnimationFrame(render);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      for (let s = 1; s <= 6; s++) {
        const y = (canvas.height / 7) * s;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Draw displacement curves for each string
      this.strings.forEach((str, s) => {
        const baseLineY = (canvas.height / 7) * (s + 1);
        const energy = str.getEnergy();
        ctx.lineWidth = 2;
        ctx.strokeStyle = energy > 0.01 ? '#38bdf8' : '#64748b';

        ctx.beginPath();
        const buf = str.ringBuffer;
        const len = str.bufferSize;
        for (let x = 0; x < canvas.width; x++) {
          const bufIdx = Math.floor((x / canvas.width) * len);
          const sample = buf[bufIdx] || 0;
          const y = baseLineY + sample * 50;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
    };
    render();
  }
}

// Backward compatibility export with #1565 while adding full #1837 studio
class KarplusStrongSynth {
  static SCALES = {
    pentatonic: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25],
    acoustic: [82.41, 110.00, 146.83, 196.00, 246.94, 329.63],
    hirajoshi: [261.63, 277.18, 349.23, 392.00, 415.30, 523.25]
  };

  constructor(options = {}) {
    this.scale = options.scale || 'pentatonic';
    this.damping = options.damping || 0.985;
    this.audioContext = null;
  }

  getFrequencies() {
    return KarplusStrongSynth.SCALES[this.scale] || KarplusStrongSynth.SCALES.pentatonic;
  }

  static calculateDelaySamples(sampleRate, frequency) {
    if (!frequency || frequency <= 0) return 100;
    return Math.round(sampleRate / frequency);
  }

  pluckString(stringIndex = 0) {
    if (typeof window === 'undefined') return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      if (!this.audioContext) {
        this.audioContext = new AudioCtx();
      }
      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }
      return true;
    } catch (e) {
      return false;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { KarplusStrongString, KarplusStrongStudio, KarplusStrongSynth };
}
