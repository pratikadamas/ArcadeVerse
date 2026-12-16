/**
 * Bastion Siege - Physics Trebuchet Trajectory and Structural Block Demolition
 * Pure Vanilla 2D impulse physics, multi-material block destruction, wind dynamics, 8 levels.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BastionSiege = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GRAVITY = 980;

  // Materials Definition
  var MAT_GLASS = { name: 'glass', mass: 1.0, hp: 35, color: '#38bdf8', restitution: 0.2 };
  var MAT_TIMBER = { name: 'timber', mass: 2.2, hp: 90, color: '#b45309', restitution: 0.35 };
  var MAT_STONE = { name: 'stone', mass: 5.0, hp: 220, color: '#64748b', restitution: 0.15 };
  var MAT_CORE = { name: 'core', mass: 3.0, hp: 50, color: '#ef4444', restitution: 0.2, isCore: true };

  function integrateProjectile(proj, windX, dt) {
    dt = dt || 0.016;
    proj.vx += windX * dt;
    proj.vy += GRAVITY * dt;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;

    if (!proj.trail) proj.trail = [];
    proj.trail.push({ x: proj.x, y: proj.y });
    if (proj.trail.length > 80) proj.trail.shift();
  }

  function checkCircleBoxCollision(circle, box) {
    var closestX = Math.max(box.x, Math.min(circle.x, box.x + box.w));
    var closestY = Math.max(box.y, Math.min(circle.y, box.y + box.h));

    var dx = circle.x - closestX;
    var dy = circle.y - closestY;
    var distSq = dx * dx + dy * dy;

    if (distSq < circle.r * circle.r) {
      var dist = Math.sqrt(distSq);
      var nx = (dist === 0) ? 0 : dx / dist;
      var ny = (dist === 0) ? -1 : dy / dist;
      return {
        hit: true,
        nx: nx,
        ny: ny,
        depth: circle.r - dist,
        point: { x: closestX, y: closestY }
      };
    }
    return { hit: false };
  }

  function resolveBlockImpact(projectile, block) {
    var col = checkCircleBoxCollision(projectile, block);
    if (!col.hit) return false;

    // Calculate relative impact momentum
    var relVx = projectile.vx - (block.vx || 0);
    var relVy = projectile.vy - (block.vy || 0);
    var impactSpeed = Math.sqrt(relVx * relVx + relVy * relVy);
    var momentum = projectile.mass * impactSpeed;

    // Damage block based on momentum threshold
    var damage = momentum * 0.45;
    block.hp -= damage;

    // Impulse transfer
    var impulse = momentum * (1 + block.material.restitution) * 0.5;
    if (!block.static) {
      block.vx = (block.vx || 0) + (projectile.vx / impactSpeed) * (impulse / block.material.mass);
      block.vy = (block.vy || 0) + (projectile.vy / impactSpeed) * (impulse / block.material.mass);
    }

    // Bounce / slow down projectile
    projectile.vx *= 0.4;
    projectile.vy *= 0.4;

    return true;
  }

  function splitClusterProjectile(parentProj) {
    // Splits cluster bomb into 3 spread child projectiles
    var subProjs = [];
    var angles = [-0.25, 0, 0.25];

    for (var i = 0; i < angles.length; i++) {
      var cosA = Math.cos(angles[i]);
      var sinA = Math.sin(angles[i]);
      var nvx = parentProj.vx * cosA - parentProj.vy * sinA;
      var nvy = parentProj.vx * sinA + parentProj.vy * cosA;

      subProjs.push({
        x: parentProj.x,
        y: parentProj.y,
        vx: nvx * 1.1,
        vy: nvy * 1.1,
        r: parentProj.r * 0.65,
        mass: parentProj.mass / 3,
        type: 'sub-cluster',
        active: true,
        trail: []
      });
    }

    return subProjs;
  }

  // 8 Handcrafted Fortress Levels
  var FORTRESS_LEVELS = [
    {
      id: 1,
      name: 'Timber Outpost',
      wind: 20,
      shots: 4,
      blocks: [
        { x: 700, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 770, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 685, y: 410, w: 130, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 735, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 } // Red Core
      ]
    },
    {
      id: 2,
      name: 'Glass Watchtower',
      wind: -30,
      shots: 4,
      blocks: [
        { x: 680, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 760, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 670, y: 410, w: 130, h: 30, material: MAT_STONE, hp: 220 },
        { x: 720, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 3,
      name: 'Stone Bastion',
      wind: 40,
      shots: 5,
      blocks: [
        { x: 650, y: 440, w: 40, h: 80, material: MAT_STONE, hp: 220 },
        { x: 750, y: 440, w: 40, h: 80, material: MAT_STONE, hp: 220 },
        { x: 640, y: 400, w: 160, h: 40, material: MAT_STONE, hp: 220 },
        { x: 700, y: 350, w: 40, h: 50, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 4,
      name: 'Double Tower Vault',
      wind: -15,
      shots: 5,
      blocks: [
        { x: 600, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 660, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 590, y: 410, w: 110, h: 30, material: MAT_GLASS, hp: 35 },
        { x: 635, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 },

        { x: 780, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 840, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 770, y: 410, w: 110, h: 30, material: MAT_STONE, hp: 220 },
        { x: 815, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 5,
      name: 'High Pierced Keep',
      wind: 50,
      shots: 5,
      blocks: [
        { x: 700, y: 440, w: 40, h: 80, material: MAT_STONE, hp: 220 },
        { x: 780, y: 440, w: 40, h: 80, material: MAT_STONE, hp: 220 },
        { x: 690, y: 400, w: 140, h: 40, material: MAT_TIMBER, hp: 90 },
        { x: 710, y: 320, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 770, y: 320, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 700, y: 290, w: 110, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 740, y: 240, w: 30, h: 50, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 6,
      name: 'Tiered Zig-Zag Castle',
      wind: -45,
      shots: 6,
      blocks: [
        { x: 620, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 720, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 610, y: 410, w: 150, h: 30, material: MAT_STONE, hp: 220 },
        { x: 660, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 },

        { x: 800, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 860, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 790, y: 410, w: 110, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 835, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 7,
      name: 'Triple Vault Spire',
      wind: 60,
      shots: 6,
      blocks: [
        { x: 580, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 640, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 570, y: 410, w: 110, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 615, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 },

        { x: 720, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 780, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 710, y: 410, w: 110, h: 30, material: MAT_STONE, hp: 220 },
        { x: 755, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 },

        { x: 850, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 910, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 840, y: 410, w: 110, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 885, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 8,
      name: 'The Iron Citadel',
      wind: -70,
      shots: 7,
      blocks: [
        { x: 680, y: 440, w: 50, h: 80, material: MAT_STONE, hp: 220 },
        { x: 780, y: 440, w: 50, h: 80, material: MAT_STONE, hp: 220 },
        { x: 670, y: 390, w: 170, h: 50, material: MAT_STONE, hp: 220 },
        { x: 710, y: 330, w: 40, h: 60, material: MAT_TIMBER, hp: 90 },
        { x: 770, y: 330, w: 40, h: 60, material: MAT_TIMBER, hp: 90 },
        { x: 700, y: 290, w: 120, h: 40, material: MAT_GLASS, hp: 35 },
        { x: 745, y: 240, w: 35, h: 50, material: MAT_CORE, hp: 50 }
      ]
    }
  ];

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};
    this.currentLevelIdx = 0;

    this.launcher = { x: 140, y: 450, r: 20 };
    this.isDragging = false;
    this.dragPos = { x: 140, y: 450 };
    this.ammoType = 'boulder'; // boulder, cluster, piercer
    this.projectiles = [];
    this.blocks = [];
    this.wind = 0;
    this.shotsLeft = 4;
    this.cameraX = 0;
    this.soundEnabled = true;
    this.audioCtx = null;

    this.loadLevel(0);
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

  Game.prototype.loadLevel = function (idx) {
    this.currentLevelIdx = idx;
    var lvl = FORTRESS_LEVELS[idx];
    this.wind = lvl.wind;
    this.shotsLeft = lvl.shots;
    this.projectiles = [];
    this.blocks = JSON.parse(JSON.stringify(lvl.blocks)).map(function (b) {
      b.vx = 0;
      b.vy = 0;
      return b;
    });

    this.cameraX = 0;
    this.updateHud();

    if (this.hud.modal) {
      this.hud.modal.classList.add('hidden');
    }
  };

  Game.prototype.updateHud = function () {
    if (this.hud.level) this.hud.level.textContent = (this.currentLevelIdx + 1) + '/' + FORTRESS_LEVELS.length;
    if (this.hud.shots) this.hud.shots.textContent = this.shotsLeft;

    var totalCores = this.blocks.filter(function (b) { return b.material.isCore; }).length;
    var destroyedCores = this.blocks.filter(function (b) { return b.material.isCore && b.hp <= 0; }).length;
    if (this.hud.cores) this.hud.cores.textContent = destroyedCores + '/' + totalCores;

    if (this.hud.wind) {
      var sign = (this.wind >= 0) ? '+' : '';
      this.hud.wind.textContent = sign + this.wind;
    }
  };

  Game.prototype.fireProjectile = function () {
    if (this.shotsLeft <= 0) return;
    this.shotsLeft--;

    var pullX = this.launcher.x - this.dragPos.x;
    var pullY = this.launcher.y - this.dragPos.y;

    var powerMult = 3.6;
    var mass = 4.0;
    var radius = 12;

    if (this.ammoType === 'cluster') {
      mass = 3.5;
      radius = 11;
    } else if (this.ammoType === 'piercer') {
      mass = 8.0;
      radius = 9;
      powerMult = 4.2;
    }

    this.projectiles.push({
      x: this.launcher.x,
      y: this.launcher.y,
      vx: pullX * powerMult,
      vy: pullY * powerMult,
      r: radius,
      mass: mass,
      type: this.ammoType,
      active: true,
      trail: []
    });

    this.playTone(320, 'triangle', 0.2);
    this.updateHud();
  };

  Game.prototype.triggerClusterSplit = function () {
    for (var i = 0; i < this.projectiles.length; i++) {
      var p = this.projectiles[i];
      if (p.active && p.type === 'cluster') {
        p.active = false;
        var subProjs = splitClusterProjectile(p);
        this.projectiles = this.projectiles.concat(subProjs);
        this.playTone(650, 'square', 0.15);
        break;
      }
    }
  };

  Game.prototype.step = function (dt) {
    dt = dt || 0.016;

    // Step projectiles
    for (var p = this.projectiles.length - 1; p >= 0; p--) {
      var proj = this.projectiles[p];
      if (!proj.active) continue;

      integrateProjectile(proj, this.wind, dt);

      // Check floor collision
      if (proj.y + proj.r >= 520) {
        proj.y = 520 - proj.r;
        proj.vy = -proj.vy * 0.35;
        proj.vx *= 0.6;
        if (Math.abs(proj.vy) < 20 && Math.abs(proj.vx) < 10) {
          proj.active = false;
        }
      }

      // Check block collisions
      for (var b = 0; b < this.blocks.length; b++) {
        var blk = this.blocks[b];
        if (blk.hp <= 0) continue;

        if (resolveBlockImpact(proj, blk)) {
          this.playTone(220, 'sawtooth', 0.15);
          if (proj.type !== 'piercer') {
            proj.active = false;
          }
          break;
        }
      }

      // Camera follows active projectile
      if (proj.active) {
        this.cameraX = Math.max(0, Math.min(200, proj.x - 300));
      }
    }

    // Step block physics & gravity
    for (var bi = 0; bi < this.blocks.length; bi++) {
      var block = this.blocks[bi];
      if (block.hp <= 0) continue;

      block.vy = (block.vy || 0) + GRAVITY * dt;
      block.y += block.vy * dt;
      block.x += (block.vx || 0) * dt;

      // Floor clamp
      if (block.y + block.h >= 520) {
        block.y = 520 - block.h;
        block.vy = 0;
        block.vx = (block.vx || 0) * 0.8;
      }
    }

    this.updateHud();
    this.checkWinCondition();
  };

  Game.prototype.checkWinCondition = function () {
    var cores = this.blocks.filter(function (b) { return b.material.isCore; });
    var allCoresDestroyed = cores.length > 0 && cores.every(function (c) { return c.hp <= 0; });

    if (allCoresDestroyed && this.hud.modal && this.hud.modal.classList.contains('hidden')) {
      this.playTone(740, 'triangle', 0.4);
      this.hud.modal.classList.remove('hidden');
    }
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(-this.cameraX, 0);

    // Ground floor
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-200, 520, w + 600, 40);

    // Draw Blocks
    for (var b = 0; b < this.blocks.length; b++) {
      var blk = this.blocks[b];
      if (blk.hp <= 0) continue;

      ctx.fillStyle = blk.material.color;
      ctx.fillRect(blk.x, blk.y, blk.w, blk.h);

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(blk.x, blk.y, blk.w, blk.h);
    }

    // Draw Trajectory Aim Preview
    if (this.isDragging && this.shotsLeft > 0) {
      var pullX = this.launcher.x - this.dragPos.x;
      var pullY = this.launcher.y - this.dragPos.y;
      var v0x = pullX * 3.6;
      var v0y = pullY * 3.6;

      ctx.strokeStyle = 'rgba(249, 115, 22, 0.4)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(this.launcher.x, this.launcher.y);

      var simX = this.launcher.x;
      var simY = this.launcher.y;
      var simVx = v0x;
      var simVy = v0y;

      for (var s = 0; s < 25; s++) {
        simVx += this.wind * 0.04;
        simVy += GRAVITY * 0.04;
        simX += simVx * 0.04;
        simY += simVy * 0.04;
        ctx.lineTo(simX, simY);
        if (simY >= 520) break;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Slingshot / Launcher
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(this.launcher.x, this.launcher.y);
    ctx.lineTo(this.launcher.x, 520);
    ctx.stroke();

    if (this.isDragging) {
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.launcher.x, this.launcher.y);
      ctx.lineTo(this.dragPos.x, this.dragPos.y);
      ctx.stroke();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(this.dragPos.x, this.dragPos.y, 10, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(this.launcher.x, this.launcher.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Projectiles
    for (var p = 0; p < this.projectiles.length; p++) {
      var proj = this.projectiles[p];
      if (!proj.active) continue;

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  Game.prototype.bindEvents = function () {
    var self = this;
    if (typeof window === 'undefined') return;

    this.canvas.addEventListener('mousedown', function (e) {
      var rect = self.canvas.getBoundingClientRect();
      var x = (e.clientX - rect.left) * (self.canvas.width / rect.width) + self.cameraX;
      var y = (e.clientY - rect.top) * (self.canvas.height / rect.height);

      var dx = x - self.launcher.x;
      var dy = y - self.launcher.y;
      if (Math.sqrt(dx * dx + dy * dy) < 45) {
        self.isDragging = true;
        self.dragPos = { x: x, y: y };
      } else {
        self.triggerClusterSplit();
      }
    });

    window.addEventListener('mousemove', function (e) {
      if (self.isDragging) {
        var rect = self.canvas.getBoundingClientRect();
        var x = (e.clientX - rect.left) * (self.canvas.width / rect.width) + self.cameraX;
        var y = (e.clientY - rect.top) * (self.canvas.height / rect.height);
        self.dragPos = { x: x, y: y };
      }
    });

    window.addEventListener('mouseup', function () {
      if (self.isDragging) {
        self.isDragging = false;
        self.fireProjectile();
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space') {
        self.triggerClusterSplit();
      }
    });

    if (this.hud.btnRestart) {
      this.hud.btnRestart.addEventListener('click', function () {
        self.loadLevel(self.currentLevelIdx);
      });
    }

    if (this.hud.btnModalNext) {
      this.hud.btnModalNext.addEventListener('click', function () {
        self.loadLevel((self.currentLevelIdx + 1) % FORTRESS_LEVELS.length);
      });
    }

    if (this.hud.btnModalRetry) {
      this.hud.btnModalRetry.addEventListener('click', function () {
        self.loadLevel(self.currentLevelIdx);
      });
    }

    var ammoBtns = document.querySelectorAll('.ammo-btn');
    ammoBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        ammoBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.ammoType = btn.dataset.type;
      });
    });

    // Render stage pills
    var pillsBar = document.getElementById('level-pills');
    if (pillsBar) {
      pillsBar.innerHTML = '';
      FORTRESS_LEVELS.forEach(function (lvl, idx) {
        var pill = document.createElement('button');
        pill.className = 'level-pill' + (idx === self.currentLevelIdx ? ' active' : '');
        pill.textContent = 'Stage ' + (idx + 1);
        pill.addEventListener('click', function () {
          self.loadLevel(idx);
          var all = pillsBar.querySelectorAll('.level-pill');
          all.forEach(function (p) { p.classList.remove('active'); });
          pill.classList.add('active');
        });
        pillsBar.appendChild(pill);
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
          level: document.getElementById('hud-level'),
          shots: document.getElementById('hud-shots'),
          cores: document.getElementById('hud-cores'),
          wind: document.getElementById('hud-wind'),
          btnRestart: document.getElementById('btn-restart'),
          modal: document.getElementById('modal-overlay'),
          btnModalNext: document.getElementById('btn-modal-next'),
          btnModalRetry: document.getElementById('btn-modal-retry')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    MAT_GLASS: MAT_GLASS,
    MAT_TIMBER: MAT_TIMBER,
    MAT_STONE: MAT_STONE,
    MAT_CORE: MAT_CORE,
    integrateProjectile: integrateProjectile,
    checkCircleBoxCollision: checkCircleBoxCollision,
    resolveBlockImpact: resolveBlockImpact,
    splitClusterProjectile: splitClusterProjectile,
    FORTRESS_LEVELS: FORTRESS_LEVELS,
    Game: Game
  };
});
