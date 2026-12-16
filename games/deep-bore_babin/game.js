/**
 * Deep Bore - Procedural Destructible Voxel Drill and Oxygen Management Roguelite
 * Chunk grid generation, falling boulder destabilization, oxygen depletion, and upgrades.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DeepBore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TILE_SIZE = 32;
  var CHUNK_WIDTH = 25; // 800px / 32 = 25 tiles wide
  var CHUNK_HEIGHT = 16; // 16 tiles per vertical chunk

  // Tile Types
  var T_EMPTY = 0;
  var T_DIRT = 1;
  var T_GRANITE = 2;
  var T_BOULDER = 3;
  var T_COPPER = 4;
  var T_COBALT = 5;
  var T_QUANTUM = 6;
  var T_SURFACE = 7;

  var TILE_HARDNESS = {};
  TILE_HARDNESS[T_EMPTY] = 0;
  TILE_HARDNESS[T_DIRT] = 1;
  TILE_HARDNESS[T_GRANITE] = 3;
  TILE_HARDNESS[T_BOULDER] = 999; // Indestructible by standard drill
  TILE_HARDNESS[T_COPPER] = 2;
  TILE_HARDNESS[T_COBALT] = 3;
  TILE_HARDNESS[T_QUANTUM] = 5;
  TILE_HARDNESS[T_SURFACE] = 0;

  var ORE_VALUES = {};
  ORE_VALUES[T_COPPER] = 25;
  ORE_VALUES[T_COBALT] = 60;
  ORE_VALUES[T_QUANTUM] = 180;

  function generateSubterraneanChunk(chunkY, seed) {
    var tiles = [];
    seed = (seed !== undefined) ? seed : 12345;

    for (var y = 0; y < CHUNK_HEIGHT; y++) {
      var row = [];
      var worldY = chunkY * CHUNK_HEIGHT + y;

      for (var x = 0; x < CHUNK_WIDTH; x++) {
        if (worldY < 2) {
          row.push(T_SURFACE);
          continue;
        }

        // Pseudo-random deterministic noise
        var hash = Math.sin(worldY * 12.9898 + x * 78.233 + seed) * 43758.5453;
        var rand = hash - Math.floor(hash);

        // Biome Strata
        if (worldY < 15) {
          // Topsoil
          if (rand < 0.08) row.push(T_BOULDER);
          else if (rand < 0.16) row.push(T_COPPER);
          else if (rand < 0.3) row.push(T_GRANITE);
          else row.push(T_DIRT);
        } else if (worldY < 35) {
          // Basalt
          if (rand < 0.1) row.push(T_BOULDER);
          else if (rand < 0.18) row.push(T_COBALT);
          else if (rand < 0.24) row.push(T_COPPER);
          else if (rand < 0.6) row.push(T_GRANITE);
          else row.push(T_DIRT);
        } else {
          // Crystal Cavern & Magma Crust
          if (rand < 0.12) row.push(T_BOULDER);
          else if (rand < 0.18) row.push(T_QUANTUM);
          else if (rand < 0.28) row.push(T_COBALT);
          else row.push(T_GRANITE);
        }
      }
      tiles.push(row);
    }
    return tiles;
  }

  function simulateBoulderFalling(grid, width, height) {
    var moved = false;
    // Iterate from bottom up so falling boulders drop correctly
    for (var y = height - 2; y >= 0; y--) {
      for (var x = 0; x < width; x++) {
        if (grid[y][x] === T_BOULDER) {
          if (grid[y + 1][x] === T_EMPTY) {
            // Destabilized boulder drops!
            grid[y][x] = T_EMPTY;
            grid[y + 1][x] = T_BOULDER;
            moved = true;
          }
        }
      }
    }
    return moved;
  }

  function getUpgradeCost(tier, baseCost) {
    return Math.round(baseCost * Math.pow(1.65, tier - 1));
  }

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};

    this.rig = {
      x: 12 * TILE_SIZE,
      y: 0,
      w: 24,
      h: 24,
      vx: 0,
      vy: 0,
      speed: 130,
      hp: 100,
      maxHp: 100,
      oxygen: 100,
      maxOxygen: 100,
      cargo: 0,
      maxCargo: 15,
      drillPower: 1,
      credits: 0,
      drillTier: 1,
      o2Tier: 1,
      cargoTier: 1,
      hullTier: 1
    };

    this.deepestDepth = 0;
    this.chunks = {};
    this.totalHeight = 60; // 60 rows initially
    this.cameraY = 0;
    this.keys = {};
    this.audioCtx = null;
    this.soundEnabled = true;

    this.initWorld();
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

  Game.prototype.initWorld = function () {
    this.worldGrid = [];
    for (var c = 0; c < 4; c++) {
      var chunk = generateSubterraneanChunk(c, 1000 + c);
      for (var r = 0; r < chunk.length; r++) {
        this.worldGrid.push(chunk[r]);
      }
    }
  };

  Game.prototype.updateHud = function () {
    var depth = Math.max(0, Math.floor(this.rig.y / TILE_SIZE));
    if (depth > this.deepestDepth) {
      this.deepestDepth = depth;
    }

    if (this.hud.depth) this.hud.depth.textContent = depth + 'm';
    if (this.hud.hp) this.hud.hp.textContent = Math.round(this.rig.hp) + '/' + this.rig.maxHp;
    if (this.hud.oxygen) this.hud.oxygen.textContent = Math.max(0, Math.round(this.rig.oxygen)) + '%';
    if (this.hud.cargo) this.hud.cargo.textContent = this.rig.cargo + '/' + this.rig.maxCargo;
    if (this.hud.credits) this.hud.credits.textContent = '$' + this.rig.credits;
  };

  Game.prototype.drillTile = function (gx, gy) {
    if (gy < 0 || gy >= this.worldGrid.length || gx < 0 || gx >= CHUNK_WIDTH) return;
    var t = this.worldGrid[gy][gx];
    if (t === T_EMPTY || t === T_SURFACE || t === T_BOULDER) return;

    // Collect mineral if ore
    if (t === T_COPPER || t === T_COBALT || t === T_QUANTUM) {
      if (this.rig.cargo < this.rig.maxCargo) {
        this.rig.cargo++;
        this.rig.credits += ORE_VALUES[t];
        this.playTone(600, 'sine', 0.1);
      }
    } else {
      this.playTone(180, 'sawtooth', 0.08);
    }

    this.worldGrid[gy][gx] = T_EMPTY;
    simulateBoulderFalling(this.worldGrid, CHUNK_WIDTH, this.worldGrid.length);
  };

  Game.prototype.step = function (dt) {
    dt = dt || 0.016;

    // Oxygen depletion
    if (this.rig.y > TILE_SIZE * 2) {
      this.rig.oxygen -= dt * 1.8;
      if (this.rig.oxygen <= 0) {
        this.rig.oxygen = 0;
        this.rig.hp -= dt * 15; // Asphyxiation damage
      }
    } else {
      // Refill at surface
      this.rig.oxygen = Math.min(this.rig.maxOxygen, this.rig.oxygen + dt * 45);
    }

    // Input Movement & Drilling
    var mx = 0, my = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) mx -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) mx += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) my += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) my -= 1;

    var speed = this.rig.speed;
    var targetX = this.rig.x + mx * speed * dt;
    var targetY = this.rig.y + my * speed * dt;

    // Horizontal check
    var gx1 = Math.floor(targetX / TILE_SIZE);
    var gx2 = Math.floor((targetX + this.rig.w) / TILE_SIZE);
    var gy1 = Math.floor(this.rig.y / TILE_SIZE);
    var gy2 = Math.floor((this.rig.y + this.rig.h) / TILE_SIZE);

    if (mx > 0) {
      this.drillTile(gx2, gy1);
      this.drillTile(gx2, gy2);
    } else if (mx < 0) {
      this.drillTile(gx1, gy1);
      this.drillTile(gx1, gy2);
    }

    // Vertical check
    var nextGy2 = Math.floor((targetY + this.rig.h) / TILE_SIZE);
    var nextGy1 = Math.floor(targetY / TILE_SIZE);

    if (my > 0) {
      this.drillTile(gx1, nextGy2);
      this.drillTile(gx2, nextGy2);
    } else if (my < 0) {
      this.drillTile(gx1, nextGy1);
      this.drillTile(gx2, nextGy1);
    }

    this.rig.x = Math.max(0, Math.min((CHUNK_WIDTH - 1) * TILE_SIZE, targetX));
    this.rig.y = Math.max(0, targetY);

    // Gravity boulder crush damage
    var currGx = Math.floor((this.rig.x + this.rig.w / 2) / TILE_SIZE);
    var currGy = Math.floor((this.rig.y + this.rig.h / 2) / TILE_SIZE);

    if (currGy >= 0 && currGy < this.worldGrid.length && this.worldGrid[currGy][currGx] === T_BOULDER) {
      this.rig.hp -= 35 * dt;
      this.playTone(110, 'sawtooth', 0.2);
    }

    // Camera follow rig
    this.cameraY = Math.max(0, this.rig.y - 240);

    this.updateHud();

    // Check Death
    if (this.rig.hp <= 0) {
      this.handleGameOver();
    }
  };

  Game.prototype.handleGameOver = function () {
    if (this.hud.gameOverModal && this.hud.gameOverModal.classList.contains('hidden')) {
      if (this.hud.deathDepth) this.hud.deathDepth.textContent = this.deepestDepth + 'm';
      if (this.hud.deathCredits) this.hud.deathCredits.textContent = '$' + this.rig.credits;
      this.hud.gameOverModal.classList.remove('hidden');
    }
  };

  Game.prototype.openShop = function () {
    if (this.hud.shopModal) {
      this.hud.shopModal.classList.remove('hidden');
    }
  };

  Game.prototype.closeShop = function () {
    if (this.hud.shopModal) {
      this.hud.shopModal.classList.add('hidden');
    }
    this.rig.cargo = 0; // Sold
    this.rig.oxygen = this.rig.maxOxygen;
    this.rig.hp = this.rig.maxHp;
    this.updateHud();
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#030508';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(0, -this.cameraY);

    // Sky at surface
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, -100, w, 100 + TILE_SIZE * 2);

    // Render Tiles
    var startRow = Math.max(0, Math.floor(this.cameraY / TILE_SIZE));
    var endRow = Math.min(this.worldGrid.length - 1, Math.floor((this.cameraY + h) / TILE_SIZE) + 1);

    for (var y = startRow; y <= endRow; y++) {
      for (var x = 0; x < CHUNK_WIDTH; x++) {
        var tile = this.worldGrid[y][x];
        var px = x * TILE_SIZE;
        var py = y * TILE_SIZE;

        if (tile === T_DIRT) {
          ctx.fillStyle = '#78350f';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        } else if (tile === T_GRANITE) {
          ctx.fillStyle = '#334155';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        } else if (tile === T_BOULDER) {
          ctx.fillStyle = '#64748b';
          ctx.beginPath();
          ctx.arc(px + TILE_SIZE / 2, py + TILE_SIZE / 2, TILE_SIZE / 2 - 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (tile === T_COPPER) {
          ctx.fillStyle = '#b45309';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(px + 8, py + 8, 16, 16);
        } else if (tile === T_COBALT) {
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(px + 8, py + 8, 16, 16);
        } else if (tile === T_QUANTUM) {
          ctx.fillStyle = '#581c87';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = '#c084fc';
          ctx.fillRect(px + 8, py + 8, 16, 16);
        }
      }
    }

    // Render Drill Rig
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(this.rig.x, this.rig.y, this.rig.w, this.rig.h);

    // Drill Bit Head
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(this.rig.x + 4, this.rig.y + this.rig.h);
    ctx.lineTo(this.rig.x + this.rig.w / 2, this.rig.y + this.rig.h + 8);
    ctx.lineTo(this.rig.x + this.rig.w - 4, this.rig.y + this.rig.h);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  };

  Game.prototype.bindEvents = function () {
    var self = this;
    if (typeof window === 'undefined') return;

    window.addEventListener('keydown', function (e) {
      self.keys[e.code] = true;
    });

    window.addEventListener('keyup', function (e) {
      self.keys[e.code] = false;
    });

    if (this.hud.btnSurface) {
      this.hud.btnSurface.addEventListener('click', function () {
        self.rig.y = TILE_SIZE;
        self.openShop();
      });
    }

    if (this.hud.btnRestart) {
      this.hud.btnRestart.addEventListener('click', function () {
        self.initWorld();
        self.rig.y = 0;
        self.rig.hp = self.rig.maxHp;
        self.rig.oxygen = self.rig.maxOxygen;
        self.rig.cargo = 0;
        self.updateHud();
      });
    }

    if (this.hud.btnDiveAgain) {
      this.hud.btnDiveAgain.addEventListener('click', function () {
        self.closeShop();
      });
    }

    if (this.hud.btnDeathRetry) {
      this.hud.btnDeathRetry.addEventListener('click', function () {
        self.initWorld();
        self.rig.y = 0;
        self.rig.hp = self.rig.maxHp;
        self.rig.oxygen = self.rig.maxOxygen;
        self.rig.cargo = 0;
        if (self.hud.gameOverModal) self.hud.gameOverModal.classList.add('hidden');
        self.updateHud();
      });
    }

    // Upgrades
    var buyDrill = document.getElementById('buy-drill');
    if (buyDrill) {
      buyDrill.addEventListener('click', function () {
        var cost = getUpgradeCost(self.rig.drillTier, 150);
        if (self.rig.credits >= cost) {
          self.rig.credits -= cost;
          self.rig.drillTier++;
          self.rig.speed += 25;
          buyDrill.textContent = '$' + getUpgradeCost(self.rig.drillTier, 150) + ' (Tier ' + self.rig.drillTier + ')';
          self.updateHud();
        }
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
          depth: document.getElementById('hud-depth'),
          hp: document.getElementById('hud-hp'),
          oxygen: document.getElementById('hud-oxygen'),
          cargo: document.getElementById('hud-cargo'),
          credits: document.getElementById('hud-credits'),
          btnSurface: document.getElementById('btn-surface'),
          btnRestart: document.getElementById('btn-restart'),
          shopModal: document.getElementById('shop-overlay'),
          btnDiveAgain: document.getElementById('btn-dive-again'),
          gameOverModal: document.getElementById('game-over-overlay'),
          deathDepth: document.getElementById('death-depth'),
          deathCredits: document.getElementById('death-credits'),
          btnDeathRetry: document.getElementById('btn-death-retry')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    T_EMPTY: T_EMPTY,
    T_DIRT: T_DIRT,
    T_GRANITE: T_GRANITE,
    T_BOULDER: T_BOULDER,
    T_COPPER: T_COPPER,
    T_COBALT: T_COBALT,
    T_QUANTUM: T_QUANTUM,
    generateSubterraneanChunk: generateSubterraneanChunk,
    simulateBoulderFalling: simulateBoulderFalling,
    getUpgradeCost: getUpgradeCost,
    Game: Game
  };
});
