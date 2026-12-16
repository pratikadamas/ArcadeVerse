/**
 * Chrono Heist - Multi-Timeline Self-Coop Platformer with Ghost Clone Recording
 * Fixed-timestep (60Hz) AABB platformer, coyote time, jump buffering, and ghost playback.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChronoHeist = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GRAVITY = 1100;
  var MOVE_SPEED = 210;
  var JUMP_FORCE = -460;
  var COYOTE_TIME = 0.1;
  var JUMP_BUFFER = 0.12;

  function checkAABB(b1, b2) {
    return (
      b1.x < b2.x + b2.w &&
      b1.x + b1.w > b2.x &&
      b1.y < b2.y + b2.h &&
      b1.y + b1.h > b2.y
    );
  }

  function resolveAABBCollision(actor, solid) {
    // Determine penetration vector
    var dx = (actor.x + actor.w / 2) - (solid.x + solid.w / 2);
    var dy = (actor.y + actor.h / 2) - (solid.y + solid.h / 2);
    var halfW = (actor.w + solid.w) / 2;
    var halfH = (actor.h + solid.h) / 2;

    var ox = halfW - Math.abs(dx);
    var oy = halfH - Math.abs(dy);

    if (ox > 0 && oy > 0) {
      if (ox < oy) {
        if (dx > 0) {
          actor.x += ox;
          actor.vx = Math.max(0, actor.vx);
        } else {
          actor.x -= ox;
          actor.vx = Math.min(0, actor.vx);
        }
      } else {
        if (dy > 0) {
          actor.y += oy;
          actor.vy = Math.max(0, actor.vy);
        } else {
          actor.y -= oy;
          actor.vy = 0;
          actor.grounded = true;
        }
      }
      return true;
    }
    return false;
  }

  // 8 Curated Multi-Clone Infiltration Stages
  var STAGES = [
    {
      id: 1,
      name: 'Single Lever Door',
      loopDuration: 12.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 800, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 }
      ],
      switches: [
        { id: 's1', x: 380, y: 470, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 620, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 2,
      name: 'Double Gate Sync',
      loopDuration: 14.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 810, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 }
      ],
      switches: [
        { id: 's1', x: 260, y: 470, w: 40, h: 10, pressed: false },
        { id: 's2', x: 520, y: 470, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 400, y: 360, w: 16, h: 120, open: false },
        { id: 'g2', switchId: 's2', x: 700, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 3,
      name: 'Living Stepping Stone',
      loopDuration: 12.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 780, y: 160, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 650, y: 200, w: 200, h: 20 } // High vault ledge (too high for 1 jump)
      ],
      switches: [
        { id: 's1', x: 700, y: 190, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 750, y: 100, w: 16, h: 100, open: false }
      ]
    },
    {
      id: 4,
      name: 'Elevated Pressure Grid',
      loopDuration: 15.0,
      spawn: { x: 50, y: 440 },
      vault: { x: 800, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 200, y: 340, w: 140, h: 20 },
        { x: 420, y: 240, w: 140, h: 20 }
      ],
      switches: [
        { id: 's1', x: 250, y: 330, w: 40, h: 10, pressed: false },
        { id: 's2', x: 470, y: 230, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 380, y: 360, w: 16, h: 120, open: false },
        { id: 'g2', switchId: 's2', x: 640, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 5,
      name: 'Chasm Crossing',
      loopDuration: 14.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 800, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 300, h: 40 },
        { x: 580, y: 480, w: 300, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 400, y: 360, w: 80, h: 20 }
      ],
      switches: [
        { id: 's1', x: 420, y: 350, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 700, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 6,
      name: 'Twin Tier Relay',
      loopDuration: 16.0,
      spawn: { x: 50, y: 440 },
      vault: { x: 800, y: 160, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 0, y: 280, w: 600, h: 20 },
        { x: 680, y: 200, w: 180, h: 20 }
      ],
      switches: [
        { id: 's1', x: 150, y: 270, w: 40, h: 10, pressed: false },
        { id: 's2', x: 480, y: 270, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 300, y: 180, w: 16, h: 100, open: false },
        { id: 'g2', switchId: 's2', x: 620, y: 100, w: 16, h: 100, open: false }
      ]
    },
    {
      id: 7,
      name: 'Triple Cascade Sequence',
      loopDuration: 18.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 810, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 160, y: 350, w: 100, h: 20 },
        { x: 380, y: 250, w: 100, h: 20 }
      ],
      switches: [
        { id: 's1', x: 190, y: 340, w: 40, h: 10, pressed: false },
        { id: 's2', x: 410, y: 240, w: 40, h: 10, pressed: false },
        { id: 's3', x: 550, y: 470, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 320, y: 360, w: 16, h: 120, open: false },
        { id: 'g2', switchId: 's2', x: 500, y: 360, w: 16, h: 120, open: false },
        { id: 'g3', switchId: 's3', x: 720, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 8,
      name: 'The Chrono Vault Core',
      loopDuration: 20.0,
      spawn: { x: 50, y: 440 },
      vault: { x: 800, y: 80, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 200, y: 380, w: 200, h: 20 },
        { x: 480, y: 260, w: 200, h: 20 },
        { x: 720, y: 120, w: 140, h: 20 }
      ],
      switches: [
        { id: 's1', x: 260, y: 370, w: 40, h: 10, pressed: false },
        { id: 's2', x: 540, y: 250, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 440, y: 280, w: 16, h: 100, open: false },
        { id: 'g2', switchId: 's2', x: 700, y: 140, w: 16, h: 120, open: false }
      ]
    }
  ];

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};
    this.stageIndex = 0;

    this.player = {
      x: 0,
      y: 0,
      w: 20,
      h: 30,
      vx: 0,
      vy: 0,
      grounded: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0
    };

    this.clones = []; // Max 2 recorded clone timelines
    this.currentRecording = [];
    this.frameIndex = 0;
    this.loopFrames = 600; // 10s at 60Hz
    this.stageTime = 0;
    this.keys = {};
    this.soundEnabled = true;
    this.audioCtx = null;

    this.loadStage(0);
    this.bindEvents();
  }

  Game.prototype.playTone = function (freq, type, duration) {
    if (!this.soundEnabled || typeof window === 'undefined') return;
    try {
      if (!this.audioCtx) {
        var AudioContext = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AudioContext();
        if (!this._teardownBound) {
          this._teardownBound = true;
          var self = this;
          window.addEventListener('message', function (e) {
            if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
              if (self.audioCtx && self.audioCtx.state !== 'closed') {
                try { self.audioCtx.close(); } catch (_) {}
              }
              self.audioCtx = null;
            }
          });
        }
      }
      var osc = this.audioCtx.createOscillator();
      var gain = this.audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch (e) {}
  };

  Game.prototype.loadStage = function (idx) {
    this.stageIndex = idx;
    var stage = STAGES[idx];
    this.loopFrames = Math.round(stage.loopDuration * 60);

    this.player.x = stage.spawn.x;
    this.player.y = stage.spawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = false;

    this.clones = [];
    this.currentRecording = [];
    this.frameIndex = 0;
    this.stageTime = 0;

    this.solids = JSON.parse(JSON.stringify(stage.solids));
    this.switches = JSON.parse(JSON.stringify(stage.switches));
    this.gates = JSON.parse(JSON.stringify(stage.gates));
    this.vault = JSON.parse(JSON.stringify(stage.vault));

    this.updateHud();
    if (this.hud.modal) {
      this.hud.modal.classList.add('hidden');
    }
  };

  Game.prototype.rewindAndRecordClone = function () {
    if (this.currentRecording.length > 30) {
      if (this.clones.length >= 2) {
        this.clones.shift(); // Evict oldest clone
      }
      this.clones.push(this.currentRecording);
      this.playTone(400, 'square', 0.2);
    }

    // Reset loop
    var stage = STAGES[this.stageIndex];
    this.player.x = stage.spawn.x;
    this.player.y = stage.spawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = false;

    this.currentRecording = [];
    this.frameIndex = 0;
    this.stageTime = 0;

    this.updateHud();
  };

  Game.prototype.updateHud = function () {
    if (this.hud.level) this.hud.level.textContent = (this.stageIndex + 1) + '/' + STAGES.length;

    var timeLeft = Math.max(0, (this.loopFrames - this.frameIndex) / 60);
    if (this.hud.time) this.hud.time.textContent = timeLeft.toFixed(1) + 's';

    var progressBar = (typeof document !== 'undefined') ? document.getElementById('loop-progress') : null;
    if (progressBar) {
      var pct = (this.frameIndex / this.loopFrames) * 100;
      progressBar.style.width = pct + '%';
    }

    // Slot badges
    var slot0 = (typeof document !== 'undefined') ? document.getElementById('slot-0') : null;
    var slot1 = (typeof document !== 'undefined') ? document.getElementById('slot-1') : null;
    var slot2 = (typeof document !== 'undefined') ? document.getElementById('slot-2') : null;

    if (slot0) slot0.textContent = 'Active: Live';
    if (slot1) {
      if (this.clones[0]) {
        slot1.className = 'slot-badge';
        slot1.textContent = 'Timeline A: Active';
      } else {
        slot1.className = 'slot-badge empty';
        slot1.textContent = 'Timeline A: Empty';
      }
    }
    if (slot2) {
      if (this.clones[1]) {
        slot2.className = 'slot-badge';
        slot2.textContent = 'Timeline B: Active';
      } else {
        slot2.className = 'slot-badge empty';
        slot2.textContent = 'Timeline B: Empty';
      }
    }
  };

  Game.prototype.stepFixedTimestep = function () {
    var dt = 1 / 60; // Strict deterministic 60Hz physics
    this.stageTime += dt;
    this.frameIndex++;

    // Record snapshot of live player
    this.currentRecording.push({
      x: this.player.x,
      y: this.player.y,
      vx: this.player.vx,
      vy: this.player.vy,
      w: this.player.w,
      h: this.player.h
    });

    // Auto-loop when timer expires
    if (this.frameIndex >= this.loopFrames) {
      this.rewindAndRecordClone();
      return;
    }

    // Jump Buffering and Coyote Time
    if (this.player.grounded) {
      this.player.coyoteTimer = COYOTE_TIME;
    } else {
      this.player.coyoteTimer -= dt;
    }

    if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['Space']) {
      this.player.jumpBufferTimer = JUMP_BUFFER;
    } else {
      this.player.jumpBufferTimer -= dt;
    }

    if (this.player.jumpBufferTimer > 0 && this.player.coyoteTimer > 0) {
      this.player.vy = JUMP_FORCE;
      this.player.jumpBufferTimer = 0;
      this.player.coyoteTimer = 0;
      this.player.grounded = false;
      this.playTone(520, 'sine', 0.1);
    }

    // Horizontal Movement
    var moveDir = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveDir -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveDir += 1;

    this.player.vx = moveDir * MOVE_SPEED;
    this.player.vy += GRAVITY * dt;

    // Move player
    this.player.x += this.player.vx * dt;
    this.player.grounded = false;

    // Solid collisions with environment & closed gates
    var activeSolids = this.solids.slice();
    for (var g = 0; g < this.gates.length; g++) {
      if (!this.gates[g].open) {
        activeSolids.push(this.gates[g]);
      }
    }

    for (var s = 0; s < activeSolids.length; s++) {
      resolveAABBCollision(this.player, activeSolids[s]);
    }

    this.player.y += this.player.vy * dt;
    for (var s2 = 0; s2 < activeSolids.length; s2++) {
      resolveAABBCollision(this.player, activeSolids[s2]);
    }

    // Clones act as solid jump platforms for live player!
    for (var c = 0; c < this.clones.length; c++) {
      var cloneFrames = this.clones[c];
      var cFrame = cloneFrames[Math.min(this.frameIndex, cloneFrames.length - 1)];
      if (cFrame) {
        resolveAABBCollision(this.player, cFrame);
      }
    }

    // Pressure plate activation (player or any ghost clone can trigger!)
    for (var sw = 0; sw < this.switches.length; sw++) {
      var swObj = this.switches[sw];
      var isDepressed = checkAABB(this.player, swObj);

      if (!isDepressed) {
        for (var ci = 0; ci < this.clones.length; ci++) {
          var cSnap = this.clones[ci][Math.min(this.frameIndex, this.clones[ci].length - 1)];
          if (cSnap && checkAABB(cSnap, swObj)) {
            isDepressed = true;
            break;
          }
        }
      }

      swObj.pressed = isDepressed;
    }

    // Open gates connected to active switches
    for (var gi = 0; gi < this.gates.length; gi++) {
      var gate = this.gates[gi];
      var matchingSwitch = this.switches.find(function (swItem) { return swItem.id === gate.switchId; });
      gate.open = matchingSwitch ? matchingSwitch.pressed : false;
    }

    // Check Vault Win Condition
    if (checkAABB(this.player, this.vault)) {
      this.handleStageWin();
    }

    this.updateHud();
  };

  Game.prototype.handleStageWin = function () {
    if (this.hud.modal && this.hud.modal.classList.contains('hidden')) {
      this.playTone(880, 'triangle', 0.35);
      var stars = '3 Stars (Flawless)';
      if (this.clones.length > 1) stars = '2 Stars (Tactical)';

      try {
        localStorage.setItem('chrono-stage-' + (this.stageIndex + 1), stars);
      } catch (e) {}

      if (this.hud.modalStars) this.hud.modalStars.textContent = stars;
      this.hud.modal.classList.remove('hidden');
    }
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = '#0a101d';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < w; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (var gy = 0; gy < h; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // Solids
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    for (var s = 0; s < this.solids.length; s++) {
      var solid = this.solids[s];
      ctx.fillRect(solid.x, solid.y, solid.w, solid.h);
      ctx.strokeRect(solid.x, solid.y, solid.w, solid.h);
    }

    // Pressure Switches
    for (var sw = 0; sw < this.switches.length; sw++) {
      var swPlate = this.switches[sw];
      ctx.fillStyle = swPlate.pressed ? '#10b981' : '#f59e0b';
      ctx.fillRect(swPlate.x, swPlate.y + (swPlate.pressed ? 5 : 0), swPlate.w, swPlate.h - (swPlate.pressed ? 5 : 0));
    }

    // Laser Gates
    for (var g = 0; g < this.gates.length; g++) {
      var gate = this.gates[g];
      if (!gate.open) {
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
        ctx.fillRect(gate.x, gate.y, gate.w, gate.h);
        ctx.shadowBlur = 0;
      } else {
        // Open gate faint outline
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.2)';
        ctx.strokeRect(gate.x, gate.y, gate.w, gate.h);
      }
    }

    // Exit Vault
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.fillRect(this.vault.x, this.vault.y, this.vault.w, this.vault.h);
    ctx.shadowBlur = 0;

    // Draw Ghost Clones
    var cloneColors = ['rgba(147, 51, 234, 0.65)', 'rgba(59, 130, 246, 0.65)'];
    for (var c = 0; c < this.clones.length; c++) {
      var cRecord = this.clones[c];
      var frame = cRecord[Math.min(this.frameIndex, cRecord.length - 1)];
      if (frame) {
        ctx.fillStyle = cloneColors[c % cloneColors.length];
        ctx.fillRect(frame.x, frame.y, frame.w, frame.h);

        // Holographic scanline
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(frame.x, frame.y + 10);
        ctx.lineTo(frame.x + frame.w, frame.y + 10);
        ctx.stroke();
      }
    }

    // Live Player
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 10;
    ctx.fillRect(this.player.x, this.player.y, this.player.w, this.player.h);
    ctx.shadowBlur = 0;

    // Visor eye
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(this.player.x + 10, this.player.y + 6, 8, 4);
  };

  Game.prototype.bindEvents = function () {
    var self = this;
    if (typeof window === 'undefined') return;

    window.addEventListener('keydown', function (e) {
      self.keys[e.code] = true;
      if (e.code === 'KeyR') {
        self.rewindAndRecordClone();
      }
    });

    window.addEventListener('keyup', function (e) {
      self.keys[e.code] = false;
    });

    if (this.hud.btnRewind) {
      this.hud.btnRewind.addEventListener('click', function () {
        self.rewindAndRecordClone();
      });
    }

    if (this.hud.btnReset) {
      this.hud.btnReset.addEventListener('click', function () {
        self.loadStage(self.stageIndex);
      });
    }

    if (this.hud.btnNext) {
      this.hud.btnNext.addEventListener('click', function () {
        self.loadStage((self.stageIndex + 1) % STAGES.length);
      });
    }

    if (this.hud.btnRetry) {
      this.hud.btnRetry.addEventListener('click', function () {
        self.loadStage(self.stageIndex);
      });
    }

    // Render stage pills
    var pillsBar = document.getElementById('level-pills');
    if (pillsBar) {
      pillsBar.innerHTML = '';
      STAGES.forEach(function (stg, idx) {
        var pill = document.createElement('button');
        pill.className = 'level-pill' + (idx === self.stageIndex ? ' active' : '');
        pill.textContent = 'Stage ' + (idx + 1);
        pill.addEventListener('click', function () {
          self.loadStage(idx);
          var all = pillsBar.querySelectorAll('.level-pill');
          all.forEach(function (p) { p.classList.remove('active'); });
          pill.classList.add('active');
        });
        pillsBar.appendChild(pill);
      });
    }

    function animate() {
      self.stepFixedTimestep();
      self.draw();
      requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
  };

  // Browser bootstrapper
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var canvas = document.getElementById('game-canvas');
      if (canvas) {
        var hud = {
          level: document.getElementById('hud-level'),
          time: document.getElementById('hud-time'),
          btnRewind: document.getElementById('btn-rewind'),
          btnReset: document.getElementById('btn-reset'),
          modal: document.getElementById('modal-overlay'),
          modalStars: document.getElementById('modal-stars'),
          btnNext: document.getElementById('btn-next'),
          btnRetry: document.getElementById('btn-retry')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    checkAABB: checkAABB,
    resolveAABBCollision: resolveAABBCollision,
    STAGES: STAGES,
    Game: Game
  };
});
