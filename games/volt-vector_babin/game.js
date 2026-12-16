/**
 * Volt Vector - Dual-Polarity Magnetic Rail-Grinding Arcade Speedrunner
 * Polarity attraction/repulsion dynamics, procedural track generation, and barrier phasing.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VoltVector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var POLARITY_NORTH = 1;  // Cyan (+1)
  var POLARITY_SOUTH = -1; // Magenta (-1)

  function computeMagneticForce(playerPolarity, railPolarity, distance, railNormalY) {
    // Distance softening to prevent infinite acceleration
    var dist = Math.max(12, distance);
    var magConst = 45000;

    // Like polarities repel (sign > 0), opposite attract (sign < 0)
    var interactionSign = (playerPolarity === railPolarity) ? 1 : -1;

    // Normal force directed away from (repel) or toward (attract) the rail surface
    // railNormalY: +1 for floor rail (normal points UP), -1 for ceiling rail (normal points DOWN)
    var forceY = interactionSign * railNormalY * (magConst / (dist * dist));
    return forceY;
  }

  function canPhaseBarrier(playerPolarity, barrierPolarity) {
    // Only matching polarity allows seamless safe passing
    return playerPolarity === barrierPolarity;
  }

  function generateProceduralSegment(startX, length, segmentIndex) {
    // Generates a guaranteed-clearable section of ceiling and floor magnetic rails with barriers
    var rails = [];
    var barriers = [];

    // Floor rail
    var floorPolarity = (segmentIndex % 2 === 0) ? POLARITY_NORTH : POLARITY_SOUTH;
    // Ceiling rail
    var ceilPolarity = -floorPolarity;

    // Leave jump chasm gaps every few segments
    var hasChasm = (segmentIndex > 1 && segmentIndex % 3 === 0);

    if (!hasChasm) {
      rails.push({
        type: 'floor',
        x: startX,
        y: 400,
        w: length,
        h: 20,
        polarity: floorPolarity,
        normalY: -1 // points up
      });
    }

    rails.push({
      type: 'ceiling',
      x: startX,
      y: 40,
      w: length,
      h: 20,
      polarity: ceilPolarity,
      normalY: 1 // points down
    });

    // Add energy barrier halfway if long segment
    if (length > 300 && segmentIndex > 0) {
      var barrierPolarity = (Math.sin(segmentIndex * 7.1) > 0) ? POLARITY_NORTH : POLARITY_SOUTH;
      barriers.push({
        x: startX + length / 2,
        y: 60,
        w: 16,
        h: 340,
        polarity: barrierPolarity
      });
    }

    return {
      rails: rails,
      barriers: barriers,
      endX: startX + length
    };
  }

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};

    this.player = {
      x: 120,
      y: 200,
      w: 24,
      h: 24,
      vy: 0,
      polarity: POLARITY_NORTH
    };

    this.worldSpeed = 380;
    this.distance = 0;
    this.bestDistance = 0;
    this.combo = 1;
    this.rails = [];
    this.barriers = [];
    this.sparks = [];
    this.segmentIndex = 0;
    this.nextSegmentX = 0;
    this.isRunning = true;
    this.audioCtx = null;
    this.soundEnabled = true;

    try {
      this.bestDistance = parseInt(localStorage.getItem('volt-best-dist') || '0', 10);
    } catch (e) {}

    this.initTrack();
    this.bindEvents();
    this.updateHud();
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

  Game.prototype.initTrack = function () {
    this.rails = [];
    this.barriers = [];
    this.sparks = [];
    this.nextSegmentX = 0;
    this.segmentIndex = 0;

    for (var i = 0; i < 5; i++) {
      var seg = generateProceduralSegment(this.nextSegmentX, 450, this.segmentIndex);
      this.rails = this.rails.concat(seg.rails);
      this.barriers = this.barriers.concat(seg.barriers);
      this.nextSegmentX = seg.endX;
      this.segmentIndex++;
    }
  };

  Game.prototype.togglePolarity = function () {
    this.player.polarity = (this.player.polarity === POLARITY_NORTH) ? POLARITY_SOUTH : POLARITY_NORTH;
    this.playTone(this.player.polarity === POLARITY_NORTH ? 720 : 440, 'triangle', 0.12);

    // Emit burst of polarity sparks
    for (var i = 0; i < 15; i++) {
      this.sparks.push({
        x: this.player.x + this.player.w / 2,
        y: this.player.y + this.player.h / 2,
        vx: (Math.random() - 0.5) * 300,
        vy: (Math.random() - 0.5) * 300,
        life: 0.35,
        color: (this.player.polarity === POLARITY_NORTH) ? '#06b6d4' : '#ec4899'
      });
    }

    this.updateHud();
  };

  Game.prototype.updateHud = function () {
    if (this.hud.polarity) {
      if (this.player.polarity === POLARITY_NORTH) {
        this.hud.polarity.textContent = 'NORTH';
        this.hud.polarity.className = 'value north';
      } else {
        this.hud.polarity.textContent = 'SOUTH';
        this.hud.polarity.className = 'value south';
      }
    }

    var mach = (this.worldSpeed / 300).toFixed(1);
    if (this.hud.mach) this.hud.mach.textContent = 'Mach ' + mach;
    if (this.hud.combo) this.hud.combo.textContent = 'x' + this.combo;
    if (this.hud.dist) this.hud.dist.textContent = Math.floor(this.distance) + 'm';
  };

  Game.prototype.step = function (dt) {
    if (!this.isRunning) return;
    dt = dt || 0.016;

    this.distance += (this.worldSpeed * dt) / 15;
    this.worldSpeed = Math.min(850, this.worldSpeed + dt * 4); // Accelerating speed curve

    // Scroll world elements
    var scrollDist = this.worldSpeed * dt;
    for (var r = 0; r < this.rails.length; r++) {
      this.rails[r].x -= scrollDist;
    }
    for (var b = 0; b < this.barriers.length; b++) {
      this.barriers[b].x -= scrollDist;
    }
    this.nextSegmentX -= scrollDist;

    // Prune offscreen and generate forward
    this.rails = this.rails.filter(function (rail) { return rail.x + rail.w > -100; });
    this.barriers = this.barriers.filter(function (barr) { return barr.x + barr.w > -100; });

    while (this.nextSegmentX < 1400) {
      var seg = generateProceduralSegment(this.nextSegmentX, 450, this.segmentIndex);
      this.rails = this.rails.concat(seg.rails);
      this.barriers = this.barriers.concat(seg.barriers);
      this.nextSegmentX = seg.endX;
      this.segmentIndex++;
    }

    // Apply Magnetic forces from nearest floor and ceiling rails
    var netForceY = 280; // Default natural gravity down
    for (var ri = 0; ri < this.rails.length; ri++) {
      var rail = this.rails[ri];
      if (this.player.x + this.player.w > rail.x && this.player.x < rail.x + rail.w) {
        var dist = (rail.type === 'floor') ? (rail.y - (this.player.y + this.player.h)) : (this.player.y - (rail.y + rail.h));
        if (dist > -10 && dist < 220) {
          var f = computeMagneticForce(this.player.polarity, rail.polarity, dist, rail.normalY);
          netForceY += f;
        }
      }
    }

    // Integrate vertical velocity
    this.player.vy += netForceY * dt;
    this.player.vy = Math.max(-600, Math.min(600, this.player.vy));
    this.player.y += this.player.vy * dt;

    // Physical Rail Snap / Boundary clamping
    for (var rj = 0; rj < this.rails.length; rj++) {
      var rObj = this.rails[rj];
      if (this.player.x + this.player.w > rObj.x && this.player.x < rObj.x + rObj.w) {
        if (rObj.type === 'floor' && this.player.y + this.player.h > rObj.y) {
          this.player.y = rObj.y - this.player.h;
          this.player.vy = 0;
        } else if (rObj.type === 'ceiling' && this.player.y < rObj.y + rObj.h) {
          this.player.y = rObj.y + rObj.h;
          this.player.vy = 0;
        }
      }
    }

    // Barrier collisions & phasing
    for (var bi = 0; bi < this.barriers.length; bi++) {
      var barr = this.barriers[bi];
      if (this.player.x + this.player.w > barr.x && this.player.x < barr.x + barr.w) {
        if (this.player.y + this.player.h > barr.y && this.player.y < barr.y + barr.h) {
          if (!canPhaseBarrier(this.player.polarity, barr.polarity)) {
            this.handleCrash();
            return;
          } else {
            // Phased successfully!
            if (!barr.passed) {
              barr.passed = true;
              this.combo++;
              this.playTone(880, 'sine', 0.1);
            }
          }
        }
      }
    }

    // Bottom out into chasm
    if (this.player.y > 480 || this.player.y < -30) {
      this.handleCrash();
      return;
    }

    // Update sparks
    for (var s = this.sparks.length - 1; s >= 0; s--) {
      var sp = this.sparks[s];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.sparks.splice(s, 1);
    }

    this.updateHud();
  };

  Game.prototype.handleCrash = function () {
    this.isRunning = false;
    this.playTone(150, 'sawtooth', 0.35);

    if (this.distance > this.bestDistance) {
      this.bestDistance = Math.floor(this.distance);
      try {
        localStorage.setItem('volt-best-dist', this.bestDistance);
      } catch (e) {}
    }

    if (this.hud.modal) {
      if (this.hud.modalDist) this.hud.modalDist.textContent = Math.floor(this.distance) + 'm';
      if (this.hud.modalMach) this.hud.modalMach.textContent = 'Mach ' + (this.worldSpeed / 300).toFixed(1);
      if (this.hud.modalBest) this.hud.modalBest.textContent = this.bestDistance + 'm';
      this.hud.modal.classList.remove('hidden');
    }
  };

  Game.prototype.restart = function () {
    this.player.y = 200;
    this.player.vy = 0;
    this.player.polarity = POLARITY_NORTH;
    this.worldSpeed = 380;
    this.distance = 0;
    this.combo = 1;
    this.isRunning = true;
    this.initTrack();

    if (this.hud.modal) {
      this.hud.modal.classList.add('hidden');
    }
    this.updateHud();
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#020306';
    ctx.fillRect(0, 0, w, h);

    // Speed lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 8; i++) {
      var ly = 50 + i * 50;
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(w, ly);
      ctx.stroke();
    }

    // Draw Magnetic Rails
    for (var r = 0; r < this.rails.length; r++) {
      var rail = this.rails[r];
      var isNorth = (rail.polarity === POLARITY_NORTH);
      ctx.fillStyle = isNorth ? '#0891b2' : '#be185d';
      ctx.fillRect(rail.x, rail.y, rail.w, rail.h);

      // Core glow
      ctx.fillStyle = isNorth ? '#06b6d4' : '#ec4899';
      ctx.fillRect(rail.x, rail.y + 6, rail.w, rail.h - 12);
    }

    // Draw Barriers
    for (var b = 0; b < this.barriers.length; b++) {
      var barr = this.barriers[b];
      var bIsNorth = (barr.polarity === POLARITY_NORTH);
      ctx.fillStyle = bIsNorth ? 'rgba(6, 182, 212, 0.5)' : 'rgba(236, 72, 153, 0.5)';
      ctx.shadowColor = bIsNorth ? '#06b6d4' : '#ec4899';
      ctx.shadowBlur = 12;
      ctx.fillRect(barr.x, barr.y, barr.w, barr.h);
      ctx.shadowBlur = 0;
    }

    // Draw Sparks
    for (var s = 0; s < this.sparks.length; s++) {
      var spk = this.sparks[s];
      ctx.fillStyle = spk.color;
      ctx.beginPath();
      ctx.arc(spk.x, spk.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Player
    var isPlayerNorth = (this.player.polarity === POLARITY_NORTH);
    var pColor = isPlayerNorth ? '#06b6d4' : '#ec4899';
    ctx.fillStyle = pColor;
    ctx.shadowColor = pColor;
    ctx.shadowBlur = 14;
    ctx.fillRect(this.player.x, this.player.y, this.player.w, this.player.h);
    ctx.shadowBlur = 0;

    // Inner core
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(this.player.x + 6, this.player.y + 6, this.player.w - 12, this.player.h - 12);
  };

  Game.prototype.bindEvents = function () {
    var self = this;
    if (typeof window === 'undefined') return;

    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space') {
        self.togglePolarity();
      }
    });

    this.canvas.addEventListener('click', function () {
      self.togglePolarity();
    });

    if (this.hud.btnRestart) {
      this.hud.btnRestart.addEventListener('click', function () {
        self.restart();
      });
    }

    if (this.hud.btnRetry) {
      this.hud.btnRetry.addEventListener('click', function () {
        self.restart();
      });
    }

    function animate() {
      self.step(0.016);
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
          polarity: document.getElementById('hud-polarity'),
          mach: document.getElementById('hud-mach'),
          combo: document.getElementById('hud-combo'),
          dist: document.getElementById('hud-dist'),
          btnRestart: document.getElementById('btn-restart'),
          modal: document.getElementById('modal-overlay'),
          modalDist: document.getElementById('modal-dist'),
          modalMach: document.getElementById('modal-mach'),
          modalBest: document.getElementById('modal-best'),
          btnRetry: document.getElementById('btn-retry')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    POLARITY_NORTH: POLARITY_NORTH,
    POLARITY_SOUTH: POLARITY_SOUTH,
    computeMagneticForce: computeMagneticForce,
    canPhaseBarrier: canPhaseBarrier,
    generateProceduralSegment: generateProceduralSegment,
    Game: Game
  };
});
