/**
 * Euclidean Polyrhythm Matrix & Bjorklund Rhythm Generator Sequencer Engine
 * Pure Vanilla JS, HTML5 Canvas, Web Audio API. Zero external libs. Zero emojis.
 */

// Exact Bjorklund Euclidean Rhythm algorithm E(k, n)
function bjorklund(k, n) {
  if (k <= 0) return new Array(n).fill(0);
  if (k >= n) return new Array(n).fill(1);

  let pattern = [];
  let remainder = [];

  for (let i = 0; i < k; i++) pattern.push([1]);
  for (let i = 0; i < n - k; i++) remainder.push([0]);

  while (remainder.length > 0) {
    const minLength = Math.min(pattern.length, remainder.length);
    for (let i = 0; i < minLength; i++) {
      pattern[i] = pattern[i].concat(remainder[i]);
    }

    if (pattern.length > remainder.length) {
      remainder = pattern.splice(remainder.length);
    } else {
      remainder.splice(0, pattern.length);
    }
  }

  const result = [];
  for (let i = 0; i < pattern.length; i++) {
    for (let j = 0; j < pattern[i].length; j++) {
      result.push(pattern[i][j]);
    }
  }
  return result;
}

// Rotate an array by offset
function rotatePattern(arr, offset) {
  const len = arr.length;
  if (len === 0) return arr;
  const shift = ((offset % len) + len) % len;
  return arr.slice(shift).concat(arr.slice(0, shift));
}

class EuclideanTrack {
  constructor(name, k, n, rotation = 0, sound = 'kick', color = '#ef4444') {
    this.name = name;
    this.k = k; // pulses
    this.n = n; // steps
    this.rotation = rotation;
    this.sound = sound; // 'kick', 'snare', 'hihat', 'rim'
    this.color = color;
    this.mute = false;
    this.solo = false;
    this.volume = 0.8;
    this.pattern = this.computePattern();
  }

  computePattern() {
    const base = bjorklund(this.k, this.n);
    return rotatePattern(base, this.rotation);
  }

  setParams(k, n, rotation) {
    this.k = Math.max(0, Math.min(n, k));
    this.n = Math.max(1, Math.min(32, n));
    this.rotation = rotation;
    this.pattern = this.computePattern();
  }
}

class EuclideanRhythmLab {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.bpm = 120;
    this.isPlaying = false;
    this.currentStep = 0;
    this.lookaheadMs = 25.0;
    this.scheduleAheadTime = 0.1;
    this.nextStepTime = 0.0;
    this.timerID = null;

    this.tracks = [
      new EuclideanTrack('Kick', 4, 16, 0, 'kick', '#ef4444'),
      new EuclideanTrack('Snare', 5, 8, 2, 'snare', '#38bdf8'),
      new EuclideanTrack('Hi-Hat', 7, 12, 0, 'hihat', '#fbbf24'),
      new EuclideanTrack('Rim', 3, 8, 1, 'rim', '#10b981')
    ];

    this.audioCtx = null;
    if (this.container) {
      this.initUI();
    }
  }

  initAudio() {
    if (this.audioCtx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.audioCtx = new AudioCtx();
  }

  playDrumSound(type, time, vol = 0.8) {
    if (!this.audioCtx) return;
    const ctx = this.audioCtx;

    if (type === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(35, time + 0.12);
      gain.gain.setValueAtTime(vol * 0.9, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.25);
    } else if (type === 'snare') {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.frequency.setValueAtTime(180, time);
      oscGain.gain.setValueAtTime(vol * 0.4, time);
      oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.1);

      // Noise
      const bufferSize = ctx.sampleRate * 0.15;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'highpass';
      noiseFilter.frequency.setValueAtTime(1000, time);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(vol * 0.5, time);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(time);
    } else if (type === 'hihat') {
      const bufferSize = ctx.sampleRate * 0.05;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(8000, time);
      noiseFilter.Q.setValueAtTime(2.0, time);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(vol * 0.4, time);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(time);
    } else if (type === 'rim') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(800, time);
      gain.gain.setValueAtTime(vol * 0.6, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.04);
    }
  }

  scheduler() {
    while (this.nextStepTime < this.audioCtx.currentTime + this.scheduleAheadTime) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      const secondsPerBeat = 60.0 / this.bpm;
      const stepDuration = secondsPerBeat / 4; // 16th-note base division
      this.nextStepTime += stepDuration;
      this.currentStep++;
    }
    this.timerID = setTimeout(() => this.scheduler(), this.lookaheadMs);
  }

  scheduleStep(stepIndex, time) {
    const hasSolo = this.tracks.some(t => t.solo);
    this.tracks.forEach(track => {
      if (track.mute) return;
      if (hasSolo && !track.solo) return;

      const trackStep = stepIndex % track.n;
      if (track.pattern[trackStep] === 1) {
        this.playDrumSound(track.sound, time, track.volume);
      }
    });
  }

  start() {
    this.initAudio();
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    this.isPlaying = true;
    this.currentStep = 0;
    this.nextStepTime = this.audioCtx.currentTime;
    this.scheduler();
  }

  stop() {
    this.isPlaying = false;
    clearTimeout(this.timerID);
  }

  initUI() {
    this.container.innerHTML = `
      <div class="euclidean-lab-wrapper">
        <header class="euclidean-header">
          <h2>Euclidean Polyrhythm Matrix & Bjorklund Sequencer</h2>
          <div class="euclidean-transport">
            <button id="euclid-play-btn" class="euclid-btn">Start</button>
            <div class="bpm-control">
              <label>BPM: <span id="val-bpm">${this.bpm}</span></label>
              <input type="range" id="euclid-bpm" min="60" max="180" step="1" value="${this.bpm}">
            </div>
          </div>
        </header>

        <div class="euclidean-grid">
          <!-- Concentric Euclidean Rings Canvas -->
          <div class="euclidean-canvas-card">
            <canvas id="euclid-canvas" width="400" height="400"></canvas>
          </div>

          <!-- Track Controls -->
          <div class="euclidean-tracks-card">
            ${this.tracks.map((t, idx) => `
              <div class="track-row" style="border-left-color: ${t.color}">
                <div class="track-title">${t.name} <span class="tag">E(${t.k}, ${t.n})</span></div>
                <div class="track-sliders">
                  <label>Pulses (k): <span id="val-k-${idx}">${t.k}</span></label>
                  <input type="range" id="k-slider-${idx}" min="0" max="${t.n}" value="${t.k}">
                  <label>Steps (n): <span id="val-n-${idx}">${t.n}</span></label>
                  <input type="range" id="n-slider-${idx}" min="2" max="32" value="${t.n}">
                  <label>Rotation: <span id="val-rot-${idx}">${t.rotation}</span></label>
                  <input type="range" id="rot-slider-${idx}" min="0" max="${t.n - 1}" value="${t.rotation}">
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
    this.initCanvasAnimation();
  }

  bindEvents() {
    const playBtn = this.container.querySelector('#euclid-play-btn');
    playBtn.addEventListener('click', () => {
      if (this.isPlaying) {
        this.stop();
        playBtn.textContent = 'Start';
        playBtn.classList.remove('active');
      } else {
        this.start();
        playBtn.textContent = 'Stop';
        playBtn.classList.add('active');
      }
    });

    const bpmSlider = this.container.querySelector('#euclid-bpm');
    const bpmLabel = this.container.querySelector('#val-bpm');
    bpmSlider.addEventListener('input', (e) => {
      this.bpm = parseInt(e.target.value, 10);
      bpmLabel.textContent = this.bpm;
    });

    this.tracks.forEach((track, idx) => {
      const kSlider = this.container.querySelector(`#k-slider-${idx}`);
      const nSlider = this.container.querySelector(`#n-slider-${idx}`);
      const rotSlider = this.container.querySelector(`#rot-slider-${idx}`);

      const kLabel = this.container.querySelector(`#val-k-${idx}`);
      const nLabel = this.container.querySelector(`#val-n-${idx}`);
      const rotLabel = this.container.querySelector(`#val-rot-${idx}`);

      const updateTrack = () => {
        const k = parseInt(kSlider.value, 10);
        const n = parseInt(nSlider.value, 10);
        const rot = parseInt(rotSlider.value, 10);

        kSlider.max = n;
        rotSlider.max = n - 1;

        track.setParams(k, n, rot);
        kLabel.textContent = track.k;
        nLabel.textContent = track.n;
        rotLabel.textContent = track.rotation;
      };

      kSlider.addEventListener('input', updateTrack);
      nSlider.addEventListener('input', updateTrack);
      rotSlider.addEventListener('input', updateTrack);
    });
  }

  initCanvasAnimation() {
    const canvas = this.container.querySelector('#euclid-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    const render = () => {
      requestAnimationFrame(render);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Render concentric rings from outer to inner
      const baseRadius = 160;
      const ringSpacing = 35;

      this.tracks.forEach((track, tIdx) => {
        const r = baseRadius - tIdx * ringSpacing;
        const n = track.n;
        const pattern = track.pattern;

        // Draw background circle
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();

        // Draw step vertices
        for (let i = 0; i < n; i++) {
          const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
          const vx = cx + Math.cos(angle) * r;
          const vy = cy + Math.sin(angle) * r;

          const isPulse = pattern[i] === 1;
          ctx.beginPath();
          ctx.arc(vx, vy, isPulse ? 6 : 3, 0, Math.PI * 2);
          ctx.fillStyle = isPulse ? track.color : '#475569';
          ctx.fill();
        }

        // Draw connected Euclidean polygon for active pulses
        const activeCoords = [];
        for (let i = 0; i < n; i++) {
          if (pattern[i] === 1) {
            const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
            activeCoords.push({
              x: cx + Math.cos(angle) * r,
              y: cy + Math.sin(angle) * r
            });
          }
        }

        if (activeCoords.length > 1) {
          ctx.strokeStyle = track.color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(activeCoords[0].x, activeCoords[0].y);
          for (let p = 1; p < activeCoords.length; p++) {
            ctx.lineTo(activeCoords[p].x, activeCoords[p].y);
          }
          ctx.closePath();
          ctx.stroke();
        }
      });

      // Draw sweeping playhead radial line if playing
      if (this.isPlaying && this.audioCtx) {
        const secondsPerBeat = 60.0 / this.bpm;
        const stepDuration = secondsPerBeat / 4;
        const elapsed = this.audioCtx.currentTime % (stepDuration * 16);
        const playAngle = (elapsed / (stepDuration * 16)) * Math.PI * 2 - Math.PI / 2;

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(playAngle) * 175, cy + Math.sin(playAngle) * 175);
        ctx.stroke();
      }
    };
    render();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { bjorklund, rotatePattern, EuclideanTrack, EuclideanRhythmLab };
}
