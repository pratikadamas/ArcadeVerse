/**
 * assets/js/piano-roll-sequencer.js
 * Multi-Track Piano Roll MIDI Sequencer with Velocity Lanes & Web Audio Synth
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PianoRollSequencer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // MIDI Note to Frequency (A4 = 69 = 440 Hz)
  function midiToFreq(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  // Note Name representation
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function midiToNoteName(note) {
    const name = NOTE_NAMES[note % 12];
    const octave = Math.floor(note / 12) - 1;
    return `${name}${octave}`;
  }

  function isBlackKey(note) {
    const rem = note % 12;
    return [1, 3, 6, 8, 10].includes(rem);
  }

  // Quantization snapping (step to beat fraction)
  function quantizeStep(step, snapFraction = 1) {
    return Math.round(step / snapFraction) * snapFraction;
  }

  // Instrument Track Presets
  const TRACK_PRESETS = [
    { id: 0, name: 'Lead Square', type: 'square', color: '#38bdf8', filterCutoff: 3000, decay: 0.25 },
    { id: 1, name: 'Warm Saw', type: 'sawtooth', color: '#ec4899', filterCutoff: 1800, decay: 0.4 },
    { id: 2, name: 'Sub Bass', type: 'triangle', color: '#a855f7', filterCutoff: 600, decay: 0.3 },
    { id: 3, name: 'Pluck Bell', type: 'sine', color: '#22c55e', filterCutoff: 4500, decay: 0.15 }
  ];

  // Built-in Demo Songs
  const DEMO_SONGS = {
    'cyber_loop': {
      bpm: 128,
      steps: 32,
      tracks: [
        {
          id: 0,
          muted: false,
          solo: false,
          notes: [
            { pitch: 60, start: 0, duration: 2, velocity: 0.8 },
            { pitch: 63, start: 4, duration: 2, velocity: 0.85 },
            { pitch: 67, start: 8, duration: 4, velocity: 0.9 },
            { pitch: 65, start: 16, duration: 2, velocity: 0.8 },
            { pitch: 63, start: 20, duration: 2, velocity: 0.75 },
            { pitch: 60, start: 24, duration: 4, velocity: 0.95 }
          ]
        },
        {
          id: 1,
          muted: false,
          solo: false,
          notes: [
            { pitch: 48, start: 0, duration: 16, velocity: 0.6 },
            { pitch: 46, start: 16, duration: 16, velocity: 0.6 }
          ]
        },
        {
          id: 2,
          muted: false,
          solo: false,
          notes: [
            { pitch: 36, start: 0, duration: 2, velocity: 0.9 },
            { pitch: 36, start: 4, duration: 2, velocity: 0.8 },
            { pitch: 36, start: 8, duration: 2, velocity: 0.9 },
            { pitch: 34, start: 16, duration: 2, velocity: 0.9 },
            { pitch: 34, start: 20, duration: 2, velocity: 0.8 }
          ]
        },
        {
          id: 3,
          muted: false,
          solo: false,
          notes: [
            { pitch: 72, start: 2, duration: 1, velocity: 0.7 },
            { pitch: 75, start: 6, duration: 1, velocity: 0.7 },
            { pitch: 79, start: 10, duration: 1, velocity: 0.8 },
            { pitch: 82, start: 14, duration: 1, velocity: 0.85 }
          ]
        }
      ]
    }
  };

  class PianoRollEngine {
    constructor(options = {}) {
      this.bpm = options.bpm || 120;
      this.totalSteps = options.totalSteps || 32;
      this.minPitch = options.minPitch || 48; // C3
      this.maxPitch = options.maxPitch || 72; // C5
      this.tracks = [];
      this.activeTrackId = 0;
      this.isPlaying = false;
      this.currentStep = 0;
      this.audioCtx = null;
      this.schedulerTimer = null;
      this.lookaheadTime = 0.05; // 50ms scheduler window
      this.scheduleAheadTime = 0.1;
      this.nextNoteTime = 0;

      this.initTracks();
    }

    initTracks() {
      this.tracks = TRACK_PRESETS.map(p => ({
        ...p,
        muted: false,
        solo: false,
        notes: [] // [ { pitch, start, duration, velocity } ]
      }));
    }

    initAudio() {
      if (typeof window === 'undefined') return;
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtxClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
    }

    playNote(pitch, velocity = 0.8, trackId = 0, time = 0) {
      if (!this.audioCtx) return;
      const t = time || this.audioCtx.currentTime;
      const track = this.tracks[trackId] || this.tracks[0];

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      const filter = this.audioCtx.createBiquadFilter();

      osc.type = track.type;
      osc.frequency.setValueAtTime(midiToFreq(pitch), t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(track.filterCutoff, t);

      const peakGain = Math.max(0.01, Math.min(1.0, velocity)) * 0.35;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(peakGain, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + track.decay + 0.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(t);
      osc.stop(t + track.decay + 0.25);
    }

    addNote(pitch, start, duration = 2, velocity = 0.8, trackId = this.activeTrackId) {
      const track = this.tracks[trackId];
      if (!track) return null;

      // Remove any overlapping note starting at exact same cell and pitch
      track.notes = track.notes.filter(n => !(n.pitch === pitch && n.start === start));

      const note = {
        pitch,
        start,
        duration: Math.max(1, duration),
        velocity: Math.max(0.1, Math.min(1.0, velocity))
      };
      track.notes.push(note);
      return note;
    }

    deleteNote(pitch, start, trackId = this.activeTrackId) {
      const track = this.tracks[trackId];
      if (!track) return false;
      const initialLen = track.notes.length;
      track.notes = track.notes.filter(n => !(n.pitch === pitch && start >= n.start && start < n.start + n.duration));
      return track.notes.length < initialLen;
    }

    exportJSON() {
      return JSON.stringify({
        bpm: this.bpm,
        totalSteps: this.totalSteps,
        minPitch: this.minPitch,
        maxPitch: this.maxPitch,
        tracks: this.tracks.map(t => ({
          id: t.id,
          name: t.name,
          muted: t.muted,
          solo: t.solo,
          notes: t.notes
        }))
      }, null, 2);
    }

    importJSON(jsonStr) {
      const data = JSON.parse(jsonStr);
      this.bpm = data.bpm || 120;
      this.totalSteps = data.totalSteps || 32;
      this.minPitch = data.minPitch || 48;
      this.maxPitch = data.maxPitch || 72;

      for (const t of data.tracks) {
        const local = this.tracks.find(lt => lt.id === t.id);
        if (local) {
          local.notes = t.notes || [];
          local.muted = t.muted || false;
          local.solo = t.solo || false;
        }
      }
    }

    startPlayback(stepCallback) {
      this.initAudio();
      this.isPlaying = true;
      this.currentStep = 0;
      this.nextNoteTime = this.audioCtx ? this.audioCtx.currentTime + 0.05 : 0;

      const scheduleLoop = () => {
        if (!this.isPlaying) return;
        const secondsPerStep = (60.0 / this.bpm) / 4.0; // 16th notes

        if (this.audioCtx) {
          while (this.nextNoteTime < this.audioCtx.currentTime + this.scheduleAheadTime) {
            this.scheduleStep(this.currentStep, this.nextNoteTime);
            if (stepCallback) stepCallback(this.currentStep);

            this.nextNoteTime += secondsPerStep;
            this.currentStep = (this.currentStep + 1) % this.totalSteps;
          }
        }
        this.schedulerTimer = setTimeout(scheduleLoop, this.lookaheadTime * 1000);
      };

      scheduleLoop();
    }

    scheduleStep(step, time) {
      const hasSolo = this.tracks.some(t => t.solo);

      for (const track of this.tracks) {
        if (track.muted) continue;
        if (hasSolo && !track.solo) continue;

        for (const n of track.notes) {
          if (n.start === step) {
            this.playNote(n.pitch, n.velocity, track.id, time);
          }
        }
      }
    }

    stopPlayback() {
      this.isPlaying = false;
      if (this.schedulerTimer) clearTimeout(this.schedulerTimer);
      this.schedulerTimer = null;
      this.currentStep = 0;
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="piano-roll-workbench">
        <div class="pr-header">
          <div class="pr-title">Multi-Track Piano Roll MIDI Sequencer</div>
        </div>
        <div class="pr-transport-bar">
          <div class="pr-track-tabs" id="pr-track-tabs">
            <button class="pr-track-tab active-track1" data-track="0">Track 1: Lead</button>
            <button class="pr-track-tab" data-track="1">Track 2: Saw</button>
            <button class="pr-track-tab" data-track="2">Track 3: Bass</button>
            <button class="pr-track-tab" data-track="3">Track 4: Bell</button>
          </div>
          <button class="pr-btn pr-btn-primary" id="pr-btn-play">Play / Pause</button>
          <button class="pr-btn" id="pr-btn-clear">Clear Track</button>
          <button class="pr-btn" id="pr-btn-demo">Load Demo Loop</button>
          <div style="font-size:0.8rem; font-family:monospace; margin-left:auto;">
            BPM: <input type="number" id="pr-bpm-input" value="128" min="60" max="220" style="width:50px; background:#090c10; color:#fff; border:1px solid #30363d; border-radius:3px; padding:2px 4px;">
          </div>
        </div>
        <div class="pr-editor-frame">
          <div class="pr-piano-keys" id="pr-keys"></div>
          <div class="pr-canvas-container">
            <canvas id="pr-grid-canvas" width="800" height="480" class="pr-grid-canvas"></canvas>
            <canvas id="pr-velocity-canvas" width="800" height="70" class="pr-velocity-lane"></canvas>
          </div>
        </div>
      </div>
    `;

    const gridCanvas = container.querySelector('#pr-grid-canvas');
    const gridCtx = gridCanvas.getContext('2d');
    const velCanvas = container.querySelector('#pr-velocity-canvas');
    const velCtx = velCanvas.getContext('2d');
    const keysContainer = container.querySelector('#pr-keys');
    const playBtn = container.querySelector('#pr-btn-play');
    const clearBtn = container.querySelector('#pr-btn-clear');
    const demoBtn = container.querySelector('#pr-btn-demo');
    const bpmInput = container.querySelector('#pr-bpm-input');
    const trackTabs = container.querySelectorAll('.pr-track-tab');

    const engine = new PianoRollEngine({
      bpm: 128,
      totalSteps: 32,
      minPitch: 48, // C3
      maxPitch: 71  // B4 (24 pitches = 2 octaves)
    });

    const numPitches = engine.maxPitch - engine.minPitch + 1; // 24
    const rowH = gridCanvas.height / numPitches; // 20px
    const colW = gridCanvas.width / engine.totalSteps; // 25px

    function renderKeys() {
      let html = '';
      for (let p = engine.maxPitch; p >= engine.minPitch; p--) {
        const isBlack = isBlackKey(p);
        const name = midiToNoteName(p);
        html += `<div class="pr-key-item ${isBlack ? 'black-key' : 'white-key'}" data-pitch="${p}">${name}</div>`;
      }
      keysContainer.innerHTML = html;

      keysContainer.querySelectorAll('.pr-key-item').forEach(k => {
        k.addEventListener('click', () => {
          engine.initAudio();
          engine.playNote(parseInt(k.getAttribute('data-pitch'), 10), 0.8, engine.activeTrackId);
        });
      });
    }

    function renderGrid() {
      gridCtx.fillStyle = '#06090e';
      gridCtx.fillRect(0, 0, gridCanvas.width, gridCanvas.height);

      // Pitch row backgrounds
      for (let i = 0; i < numPitches; i++) {
        const p = engine.maxPitch - i;
        if (isBlackKey(p)) {
          gridCtx.fillStyle = 'rgba(255, 255, 255, 0.02)';
          gridCtx.fillRect(0, i * rowH, gridCanvas.width, rowH);
        }
        gridCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        gridCtx.beginPath();
        gridCtx.moveTo(0, (i + 1) * rowH);
        gridCtx.lineTo(gridCanvas.width, (i + 1) * rowH);
        gridCtx.stroke();
      }

      // Step column lines (beat emphasis)
      for (let c = 0; c <= engine.totalSteps; c++) {
        gridCtx.strokeStyle = (c % 4 === 0) ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.05)';
        gridCtx.lineWidth = (c % 4 === 0) ? 1.5 : 1;
        gridCtx.beginPath();
        gridCtx.moveTo(c * colW, 0);
        gridCtx.lineTo(c * colW, gridCanvas.height);
        gridCtx.stroke();
      }

      // Draw Notes across tracks
      for (const track of engine.tracks) {
        const isCurrent = track.id === engine.activeTrackId;
        gridCtx.fillStyle = track.color;
        gridCtx.globalAlpha = isCurrent ? 0.9 : 0.25;

        for (const n of track.notes) {
          if (n.pitch >= engine.minPitch && n.pitch <= engine.maxPitch) {
            const rowIndex = engine.maxPitch - n.pitch;
            const x = n.start * colW;
            const y = rowIndex * rowH;
            const w = n.duration * colW;

            gridCtx.fillRect(x + 1, y + 1, w - 2, rowH - 2);

            if (isCurrent) {
              gridCtx.strokeStyle = '#ffffff';
              gridCtx.lineWidth = 1;
              gridCtx.strokeRect(x + 1, y + 1, w - 2, rowH - 2);
            }
          }
        }
      }
      gridCtx.globalAlpha = 1.0;

      // Draw Playhead
      if (engine.isPlaying) {
        const playX = engine.currentStep * colW;
        gridCtx.strokeStyle = '#facc15';
        gridCtx.lineWidth = 2;
        gridCtx.beginPath();
        gridCtx.moveTo(playX, 0);
        gridCtx.lineTo(playX, gridCanvas.height);
        gridCtx.stroke();
      }

      renderVelocity();
    }

    function renderVelocity() {
      velCtx.fillStyle = '#090c10';
      velCtx.fillRect(0, 0, velCanvas.width, velCanvas.height);

      const track = engine.tracks[engine.activeTrackId];
      if (!track) return;

      velCtx.fillStyle = track.color;
      for (const n of track.notes) {
        const x = n.start * colW;
        const barH = n.velocity * (velCanvas.height - 10);
        velCtx.fillRect(x + 2, velCanvas.height - barH, colW * 0.75, barH);
      }
    }

    gridCanvas.addEventListener('mousedown', (e) => {
      const rect = gridCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const step = Math.floor(x / colW);
      const pitchIdx = Math.floor(y / rowH);
      const pitch = engine.maxPitch - pitchIdx;

      if (e.button === 2) {
        // Right-click delete
        engine.deleteNote(pitch, step);
      } else {
        // Left-click toggle note
        const existing = engine.tracks[engine.activeTrackId].notes.find(
          n => n.pitch === pitch && step >= n.start && step < n.start + n.duration
        );
        if (existing) {
          engine.deleteNote(pitch, step);
        } else {
          engine.initAudio();
          engine.addNote(pitch, step, 2, 0.85);
          engine.playNote(pitch, 0.85, engine.activeTrackId);
        }
      }
      renderGrid();
    });

    gridCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

    trackTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        trackTabs.forEach(t => t.className = 'pr-track-tab');
        const tId = parseInt(tab.getAttribute('data-track'), 10);
        engine.activeTrackId = tId;
        tab.classList.add(`active-track${tId + 1}`);
        renderGrid();
      });
    });

    playBtn.addEventListener('click', () => {
      if (!engine.isPlaying) {
        engine.startPlayback(() => renderGrid());
        playBtn.textContent = 'Pause';
      } else {
        engine.stopPlayback();
        playBtn.textContent = 'Play';
        renderGrid();
      }
    });

    clearBtn.addEventListener('click', () => {
      engine.tracks[engine.activeTrackId].notes = [];
      renderGrid();
    });

    demoBtn.addEventListener('click', () => {
      engine.importJSON(JSON.stringify(DEMO_SONGS['cyber_loop']));
      bpmInput.value = engine.bpm;
      renderGrid();
    });

    bpmInput.addEventListener('change', (e) => {
      engine.bpm = Math.max(60, Math.min(240, parseInt(e.target.value, 10) || 120));
    });

    renderKeys();
    renderGrid();

    return {
      engine,
      renderGrid
    };
  }

  return {
    midiToFreq,
    midiToNoteName,
    isBlackKey,
    quantizeStep,
    TRACK_PRESETS,
    DEMO_SONGS,
    PianoRollEngine,
    initWorkbench
  };
});
