/**
 * Tectonic Shift - Hex-Grid Plate Subduction and Landmass Stability Strategy
 * Axial (q, r) and Cube (q, r, s) coordinates with cascading quake propagation.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TectonicShift = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Hex Math: Pointy-topped hexes
  var HEX_RADIUS = 36;
  var SQRT3 = Math.sqrt(3);

  function axialToCube(hex) {
    return {
      q: hex.q,
      r: hex.r,
      s: -hex.q - hex.r
    };
  }

  function cubeToAxial(cube) {
    return {
      q: cube.q,
      r: cube.r
    };
  }

  function cubeRound(cube) {
    var q = Math.round(cube.q);
    var r = Math.round(cube.r);
    var s = Math.round(cube.s);

    var qDiff = Math.abs(q - cube.q);
    var rDiff = Math.abs(r - cube.r);
    var sDiff = Math.abs(s - cube.s);

    if (qDiff > rDiff && qDiff > sDiff) {
      q = -r - s;
    } else if (rDiff > sDiff) {
      r = -q - s;
    } else {
      s = -q - r;
    }

    return { q: q, r: r, s: s };
  }

  function hexToPixel(q, r, originX, originY, radius) {
    radius = radius || HEX_RADIUS;
    originX = (originX !== undefined) ? originX : 375;
    originY = (originY !== undefined) ? originY : 280;

    var x = radius * (SQRT3 * q + SQRT3 / 2 * r) + originX;
    var y = radius * (3 / 2 * r) + originY;
    return { x: x, y: y };
  }

  function pixelToHex(px, py, originX, originY, radius) {
    radius = radius || HEX_RADIUS;
    originX = (originX !== undefined) ? originX : 375;
    originY = (originY !== undefined) ? originY : 280;

    var ptX = (px - originX) / radius;
    var ptY = (py - originY) / radius;

    var q = (SQRT3 / 3 * ptX - 1 / 3 * ptY);
    var r = (2 / 3 * ptY);

    var rounded = cubeRound({ q: q, r: r, s: -q - r });
    return cubeToAxial(rounded);
  }

  var HEX_DIRECTIONS = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
    { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
  ];

  function getHexNeighbors(q, r) {
    return HEX_DIRECTIONS.map(function (d) {
      return { q: q + d.q, r: r + d.r };
    });
  }

  function hexKey(q, r) {
    return q + ',' + r;
  }

  function generateHexBoard(radius) {
    radius = radius || 3;
    var board = {};

    for (var q = -radius; q <= radius; q++) {
      var r1 = Math.max(-radius, -q - radius);
      var r2 = Math.min(radius, -q + radius);
      for (var r = r1; r <= r2; r++) {
        board[hexKey(q, r)] = {
          q: q,
          r: r,
          stress: Math.floor(Math.random() * 25),
          maxStress: 100,
          stability: 100,
          hasAnchor: false,
          isCity: false,
          collapsed: false
        };
      }
    }

    // Place 5 cities strategically
    var cityLocations = [
      { q: 0, r: 0 },
      { q: 1, r: -2 },
      { q: -2, r: 1 },
      { q: 2, r: 0 },
      { q: -1, r: -1 }
    ];

    cityLocations.forEach(function (loc) {
      var key = hexKey(loc.q, loc.r);
      if (board[key]) {
        board[key].isCity = true;
        board[key].stress = 0;
      }
    });

    return board;
  }

  function simulateSeismicCascade(board, threshold) {
    threshold = threshold || 75;
    var quakeEvents = [];
    var queue = [];
    var processed = {};

    // Initial critical tiles
    Object.keys(board).forEach(function (k) {
      var hex = board[k];
      if (!hex.collapsed && hex.stress >= threshold) {
        queue.push(k);
        processed[k] = 1;
      }
    });

    var maxSteps = 200; // Guarantee finite termination
    var step = 0;

    while (queue.length > 0 && step < maxSteps) {
      step++;
      var currentKey = queue.shift();
      var tile = board[currentKey];
      if (!tile || tile.collapsed) continue;

      quakeEvents.push({ q: tile.q, r: tile.r, stress: tile.stress });

      // If anchored, it dampens the quake
      if (tile.hasAnchor) {
        tile.stress = Math.max(0, tile.stress - 30);
        tile.hasAnchor = false; // Consumed
        continue;
      }

      // Quake damages stability
      tile.stability -= 35;
      if (tile.stability <= 0) {
        tile.collapsed = true;
      }

      // Distribute excess stress to active neighbors
      var excess = Math.max(15, tile.stress * 0.4);
      tile.stress = Math.max(0, tile.stress - excess);

      var neighbors = getHexNeighbors(tile.q, tile.r);
      var share = excess / neighbors.length;

      for (var n = 0; n < neighbors.length; n++) {
        var nk = hexKey(neighbors[n].q, neighbors[n].r);
        var neighborTile = board[nk];
        if (neighborTile && !neighborTile.collapsed) {
          neighborTile.stress += share;
          if (neighborTile.stress >= threshold && !processed[nk]) {
            processed[nk] = 1;
            queue.push(nk);
          }
        }
      }
    }

    return quakeEvents;
  }

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};

    this.boardRadius = 3;
    this.board = generateHexBoard(this.boardRadius);
    this.wave = 1;
    this.maxAp = 4;
    this.ap = 4;
    this.score = 0;
    this.highScore = 0;
    this.activeTool = 'anchor'; // 'anchor', 'vent', 'shift'
    this.selectedHex = null;
    this.shiftSourceHex = null;
    this.soundEnabled = true;
    this.audioCtx = null;

    try {
      this.highScore = parseInt(localStorage.getItem('tectonic-high-score') || '0', 10);
    } catch (e) {}

    this.updateHud();
    this.bindEvents();
    this.draw();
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

  Game.prototype.updateHud = function () {
    if (this.hud.wave) this.hud.wave.textContent = this.wave;
    if (this.hud.ap) this.hud.ap.textContent = this.ap + '/' + this.maxAp;

    var totalCities = 0;
    var standingCities = 0;
    var self = this;

    Object.keys(this.board).forEach(function (k) {
      if (self.board[k].isCity) {
        totalCities++;
        if (!self.board[k].collapsed) {
          standingCities++;
        }
      }
    });

    if (this.hud.cities) this.hud.cities.textContent = standingCities + '/' + totalCities;
    if (this.hud.score) this.hud.score.textContent = this.score;
    if (this.hud.bestScore) this.hud.bestScore.textContent = 'High Score: ' + Math.max(this.score, this.highScore);
  };

  Game.prototype.applyTool = function (tile) {
    if (!tile || tile.collapsed) return;

    if (this.activeTool === 'anchor') {
      if (this.ap < 1) return;
      if (tile.hasAnchor) return;
      this.ap -= 1;
      tile.hasAnchor = true;
      tile.stability = Math.min(100, tile.stability + 30);
      this.playTone(480, 'triangle', 0.15);
    } else if (this.activeTool === 'vent') {
      if (this.ap < 2) return;
      this.ap -= 2;
      tile.stress = Math.max(0, tile.stress - 40);
      this.playTone(320, 'sine', 0.2);
    } else if (this.activeTool === 'shift') {
      if (!this.shiftSourceHex) {
        this.shiftSourceHex = tile;
        return;
      } else {
        if (this.ap < 2) {
          this.shiftSourceHex = null;
          return;
        }
        var neighbors = getHexNeighbors(this.shiftSourceHex.q, this.shiftSourceHex.r);
        var isAdjacent = neighbors.some(function (n) {
          return n.q === tile.q && n.r === tile.r;
        });

        if (isAdjacent && !tile.isCity) {
          this.ap -= 2;
          var transferred = Math.min(this.shiftSourceHex.stress, 35);
          this.shiftSourceHex.stress -= transferred;
          tile.stress += transferred;
          this.playTone(250, 'sawtooth', 0.2);
        }
        this.shiftSourceHex = null;
      }
    }

    this.updateHud();
    this.draw();
  };

  Game.prototype.endTurn = function () {
    // Escalate seismic pressure
    var self = this;
    var keys = Object.keys(this.board);

    // Random plate strain accumulation
    keys.forEach(function (k) {
      var t = self.board[k];
      if (!t.collapsed) {
        t.stress += Math.floor(Math.random() * (12 + self.wave * 2));
      }
    });

    // Simulate cascade
    var quakes = simulateSeismicCascade(this.board, 70);
    if (quakes.length > 0) {
      this.playTone(160, 'sawtooth', 0.35);
    }

    // Award wave survival score based on standing cities
    var citiesSaved = 0;
    keys.forEach(function (k) {
      if (self.board[k].isCity && !self.board[k].collapsed) {
        citiesSaved++;
      }
    });

    this.score += citiesSaved * 150 + 50;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem('tectonic-high-score', this.highScore);
      } catch (e) {}
    }

    // Advance wave
    this.wave++;
    this.ap = this.maxAp;

    this.updateHud();
    this.draw();

    // Check game over
    if (citiesSaved === 0) {
      if (this.hud.modal) {
        if (this.hud.modalWaves) this.hud.modalWaves.textContent = this.wave - 1;
        if (this.hud.modalScore) this.hud.modalScore.textContent = this.score;
        if (this.hud.modalHigh) this.hud.modalHigh.textContent = this.highScore;
        this.hud.modal.classList.remove('hidden');
      }
    }
  };

  Game.prototype.restart = function () {
    this.board = generateHexBoard(this.boardRadius);
    this.wave = 1;
    this.ap = this.maxAp;
    this.score = 0;
    this.shiftSourceHex = null;
    if (this.hud.modal) {
      this.hud.modal.classList.add('hidden');
    }
    this.updateHud();
    this.draw();
  };

  Game.prototype.drawHexTile = function (hex, px, py, radius) {
    var ctx = this.ctx;
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var angle = (Math.PI / 180) * (60 * i - 30);
      var x = px + radius * Math.cos(angle);
      var y = py + radius * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    if (hex.collapsed) {
      ctx.fillStyle = '#171a21';
      ctx.fill();
      ctx.strokeStyle = '#272d3b';
      ctx.lineWidth = 1;
      ctx.stroke();
      return;
    }

    // Dynamic color depending on stress
    if (hex.stress < 30) {
      ctx.fillStyle = '#166534';
    } else if (hex.stress < 65) {
      ctx.fillStyle = '#9a3412';
    } else {
      ctx.fillStyle = '#991b1b';
    }
    ctx.fill();

    // City outline/fill
    if (hex.isCity) {
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(px, py, radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Anchor badge
    if (hex.hasAnchor) {
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(px, py, radius * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Border
    var isShiftSource = (this.shiftSourceHex && this.shiftSourceHex.q === hex.q && this.shiftSourceHex.r === hex.r);
    ctx.strokeStyle = isShiftSource ? '#fbbf24' : '#0f172a';
    ctx.lineWidth = isShiftSource ? 3 : 1.5;
    ctx.stroke();

    // Stress text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Math.round(hex.stress), px, py + (hex.isCity ? 12 : 0));
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#04060a';
    ctx.fillRect(0, 0, w, h);

    var self = this;
    Object.keys(this.board).forEach(function (k) {
      var hex = self.board[k];
      var center = hexToPixel(hex.q, hex.r, w / 2, h / 2, HEX_RADIUS);
      self.drawHexTile(hex, center.x, center.y, HEX_RADIUS);
    });
  };

  Game.prototype.bindEvents = function () {
    var self = this;

    this.canvas.addEventListener('click', function (e) {
      var rect = self.canvas.getBoundingClientRect();
      var x = (e.clientX - rect.left) * (self.canvas.width / rect.width);
      var y = (e.clientY - rect.top) * (self.canvas.height / rect.height);

      var clickedHexCoords = pixelToHex(x, y, self.canvas.width / 2, self.canvas.height / 2, HEX_RADIUS);
      var key = hexKey(clickedHexCoords.q, clickedHexCoords.r);
      var tile = self.board[key];
      if (tile) {
        self.applyTool(tile);
      }
    });

    if (this.hud.btnEndTurn) {
      this.hud.btnEndTurn.addEventListener('click', function () {
        self.endTurn();
      });
    }

    if (this.hud.btnRestart) {
      this.hud.btnRestart.addEventListener('click', function () {
        self.restart();
      });
    }

    if (this.hud.btnModalRestart) {
      this.hud.btnModalRestart.addEventListener('click', function () {
        self.restart();
      });
    }

    var toolCards = document.querySelectorAll('.tool-card');
    toolCards.forEach(function (card) {
      card.addEventListener('click', function () {
        toolCards.forEach(function (c) { c.classList.remove('active'); });
        card.classList.add('active');
        self.activeTool = card.dataset.tool;
        self.shiftSourceHex = null;
        self.draw();
      });
    });

    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space') {
        self.endTurn();
      }
    });
  };

  // Browser bootstrapper
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var canvas = document.getElementById('game-canvas');
      if (canvas) {
        var hud = {
          wave: document.getElementById('hud-wave'),
          ap: document.getElementById('hud-ap'),
          cities: document.getElementById('hud-cities'),
          score: document.getElementById('hud-score'),
          bestScore: document.getElementById('best-score-txt'),
          btnEndTurn: document.getElementById('btn-end-turn'),
          btnRestart: document.getElementById('btn-restart'),
          modal: document.getElementById('modal-overlay'),
          modalWaves: document.getElementById('modal-waves'),
          modalScore: document.getElementById('modal-score'),
          modalHigh: document.getElementById('modal-high'),
          btnModalRestart: document.getElementById('btn-modal-restart')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    axialToCube: axialToCube,
    cubeToAxial: cubeToAxial,
    cubeRound: cubeRound,
    hexToPixel: hexToPixel,
    pixelToHex: pixelToHex,
    getHexNeighbors: getHexNeighbors,
    hexKey: hexKey,
    generateHexBoard: generateHexBoard,
    simulateSeismicCascade: simulateSeismicCascade,
    Game: Game
  };
});
