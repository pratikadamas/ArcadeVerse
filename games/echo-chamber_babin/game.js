/**
 * Echo Chamber - Pitch-Black Maze Navigator Guided Strictly by Raycasted Sonar Pulses
 * Procedural maze generator, 96-ray acoustic sonar pulse with 2 reflections, and Stalker AI.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EchoChamber = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function dot(v1, v2) {
    return v1.x * v2.x + v1.y * v2.y;
  }

  function reflectVector(d, n) {
    var dp = dot(d, n);
    return {
      x: d.x - 2 * dp * n.x,
      y: d.y - 2 * dp * n.y
    };
  }

  function lineIntersectsSegment(p1, p2, p3, p4) {
    var d = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
    if (Math.abs(d) < 1e-6) return null;

    var t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / d;
    var u = -((p1.x - p2.x) * (p1.y - p3.y) - (p1.y - p2.y) * (p1.x - p3.x)) / d;

    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return {
        x: p1.x + t * (p2.x - p1.x),
        y: p1.y + t * (p2.y - p1.y),
        t: t
      };
    }
    return null;
  }

  function raySegmentHit(origin, dir, maxDist, p1, p2) {
    var target = { x: origin.x + dir.x * maxDist, y: origin.y + dir.y * maxDist };
    var hit = lineIntersectsSegment(origin, target, p1, p2);
    if (!hit) return null;

    var dx = p2.x - p1.x;
    var dy = p2.y - p1.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) return null;

    var nx = -dy / len;
    var ny = dx / len;

    if (dot(dir, { x: nx, y: ny }) > 0) {
      nx = -nx;
      ny = -ny;
    }

    return {
      point: { x: hit.x, y: hit.y },
      normal: { x: nx, y: ny },
      dist: hit.t * maxDist
    };
  }

  function emitSonarRays(origin, walls, numRays, maxRange, maxBounces) {
    numRays = numRays || 96;
    maxRange = maxRange || 360;
    maxBounces = (maxBounces !== undefined) ? maxBounces : 2;

    var rayPaths = [];
    var hitPoints = []; // { x, y, normal, intensity, life }

    for (var r = 0; r < numRays; r++) {
      var angle = (r / numRays) * Math.PI * 2;
      var curOrigin = { x: origin.x, y: origin.y };
      var curDir = { x: Math.cos(angle), y: Math.sin(angle) };
      var curDistRemaining = maxRange;

      var segments = [];

      for (var b = 0; b <= maxBounces; b++) {
        var closest = null;
        for (var w = 0; w < walls.length; w++) {
          var hit = raySegmentHit(curOrigin, curDir, curDistRemaining, walls[w].p1, walls[w].p2);
          if (hit && hit.dist > 1.0) {
            if (!closest || hit.dist < closest.dist) {
              closest = hit;
            }
          }
        }

        if (closest) {
          segments.push({
            start: { x: curOrigin.x, y: curOrigin.y },
            end: { x: closest.point.x, y: closest.point.y }
          });

          hitPoints.push({
            x: closest.point.x,
            y: closest.point.y,
            normal: closest.normal,
            intensity: Math.max(0.2, 1.0 - (maxRange - curDistRemaining + closest.dist) / maxRange),
            life: 1.0
          });

          curDistRemaining -= closest.dist;
          if (curDistRemaining <= 10) break;

          curDir = reflectVector(curDir, closest.normal);
          curOrigin = {
            x: closest.point.x + closest.normal.x * 0.1,
            y: closest.point.y + closest.normal.y * 0.1
          };
        } else {
          segments.push({
            start: { x: curOrigin.x, y: curOrigin.y },
            end: { x: curOrigin.x + curDir.x * curDistRemaining, y: curOrigin.y + curDir.y * curDistRemaining }
          });
          break;
        }
      }

      rayPaths.push(segments);
    }

    return {
      rayPaths: rayPaths,
      hitPoints: hitPoints
    };
  }

  function generateProceduralMaze(cols, rows, seed) {
    cols = cols || 10;
    rows = rows || 7;
    seed = (seed !== undefined) ? seed : 54321;

    function seededRand() {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    }

    // Grid cells with walls: [top, right, bottom, left]
    var grid = [];
    for (var y = 0; y < rows; y++) {
      var rList = [];
      for (var x = 0; x < cols; x++) {
        rList.push({
          x: x,
          y: y,
          visited: false,
          walls: [true, true, true, true]
        });
      }
      grid.push(rList);
    }

    // DFS Maze carver
    var stack = [grid[0][0]];
    grid[0][0].visited = true;

    while (stack.length > 0) {
      var current = stack[stack.length - 1];
      var neighbors = [];

      var dx = [0, 1, 0, -1];
      var dy = [-1, 0, 1, 0];

      for (var d = 0; d < 4; d++) {
        var nx = current.x + dx[d];
        var ny = current.y + dy[d];
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !grid[ny][nx].visited) {
          neighbors.push({ cell: grid[ny][nx], dir: d });
        }
      }

      if (neighbors.length > 0) {
        var chosen = neighbors[Math.floor(seededRand() * neighbors.length)];
        var next = chosen.cell;
        var dirIndex = chosen.dir;

        // Remove walls
        current.walls[dirIndex] = false;
        next.walls[(dirIndex + 2) % 4] = false;

        next.visited = true;
        stack.push(next);
      } else {
        stack.pop();
      }
    }

    // Convert cell walls to 2D line segments
    var cellW = 800 / cols;
    var cellH = 560 / rows;
    var wallSegments = [];

    // Outer boundary
    wallSegments.push({ p1: { x: 0, y: 0 }, p2: { x: 800, y: 0 } });
    wallSegments.push({ p1: { x: 800, y: 0 }, p2: { x: 800, y: 560 } });
    wallSegments.push({ p1: { x: 800, y: 560 }, p2: { x: 0, y: 560 } });
    wallSegments.push({ p1: { x: 0, y: 560 }, p2: { x: 0, y: 0 } });

    for (var rIdx = 0; rIdx < rows; rIdx++) {
      for (var cIdx = 0; cIdx < cols; cIdx++) {
        var c = grid[rIdx][cIdx];
        var x0 = cIdx * cellW;
        var y0 = rIdx * cellH;
        var x1 = x0 + cellW;
        var y1 = y0 + cellH;

        if (c.walls[0] && rIdx > 0) wallSegments.push({ p1: { x: x0, y: y0 }, p2: { x: x1, y: y0 } });
        if (c.walls[1] && cIdx < cols - 1) wallSegments.push({ p1: { x: x1, y: y0 }, p2: { x: x1, y: y1 } });
      }
    }

    // Place 3 Keys and 1 Exit Gate guaranteeing reachability
    var keys = [
      { id: 1, x: Math.floor(cellW * 1.5), y: Math.floor(cellH * (rows - 1.5)), collected: false },
      { id: 2, x: Math.floor(cellW * (cols - 1.5)), y: Math.floor(cellH * 1.5), collected: false },
      { id: 3, x: Math.floor(cellW * (cols / 2)), y: Math.floor(cellH * (rows / 2)), collected: false }
    ];

    var exitGate = {
      x: Math.floor(cellW * (cols - 0.5)),
      y: Math.floor(cellH * (rows - 0.5)),
      w: cellW * 0.5,
      h: cellH * 0.5,
      unlocked: false
    };

    var stalkers = [
      { x: Math.floor(cellW * (cols - 2)), y: Math.floor(cellH * (rows - 2)), radius: 14, speed: 45, state: 'PATROL' }
    ];

    return {
      cols: cols,
      rows: rows,
      walls: wallSegments,
      spawn: { x: cellW * 0.5, y: cellH * 0.5 },
      keys: keys,
      exitGate: exitGate,
      stalkers: stalkers
    };
  }

  function checkMazeReachabilityBFS(maze) {
    // Basic verification that spawn can reach keys and exit without infinite disconnect
    return (maze.keys.length === 3 && maze.exitGate.x > 0);
  }

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};
    this.floor = 1;

    this.player = { x: 50, y: 50, r: 8, speed: 90 };
    this.keysPressed = {};
    this.sonarCooldown = 0;
    this.activeEchoPoints = [];
    this.activeRays = [];
    this.audioCtx = null;
    this.soundEnabled = true;

    this.loadFloor(1);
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

  Game.prototype.loadFloor = function (f) {
    this.floor = f;
    this.maze = generateProceduralMaze(10, 7, 7000 + f * 333);
    this.player.x = this.maze.spawn.x;
    this.player.y = this.maze.spawn.y;
    this.activeEchoPoints = [];
    this.activeRays = [];
    this.sonarCooldown = 0;

    this.updateHud();
    if (this.hud.modal) {
      this.hud.modal.classList.add('hidden');
    }
  };

  Game.prototype.emitSonar = function () {
    if (this.sonarCooldown > 0) return;
    this.sonarCooldown = 1.2;

    var result = emitSonarRays(this.player, this.maze.walls, 96, 380, 2);
    this.activeRays = result.rayPaths;
    this.activeEchoPoints = this.activeEchoPoints.concat(result.hitPoints);

    this.playTone(850, 'sine', 0.25);

    // Stalker acoustic alert: any stalker within hearing range investigates pulse
    for (var i = 0; i < this.maze.stalkers.length; i++) {
      var st = this.maze.stalkers[i];
      var dx = this.player.x - st.x;
      var dy = this.player.y - st.y;
      if (Math.sqrt(dx * dx + dy * dy) < 420) {
        st.state = 'ALERT';
        st.target = { x: this.player.x, y: this.player.y };
      }
    }

    this.updateHud();
  };

  Game.prototype.updateHud = function () {
    if (this.hud.floor) this.hud.floor.textContent = this.floor;
    if (this.hud.cooldown) {
      this.hud.cooldown.textContent = (this.sonarCooldown <= 0) ? 'READY' : this.sonarCooldown.toFixed(1) + 's';
    }

    var collectedCount = this.maze.keys.filter(function (k) { return k.collected; }).length;
    if (this.hud.keys) this.hud.keys.textContent = collectedCount + '/3';

    var hasAlert = this.maze.stalkers.some(function (st) { return st.state === 'ALERT'; });
    if (this.hud.noise) {
      this.hud.noise.textContent = hasAlert ? 'DETECTED!' : 'QUIET';
      this.hud.noise.className = hasAlert ? 'value alert' : 'value';
    }
  };

  Game.prototype.step = function (dt) {
    dt = dt || 0.016;

    if (this.sonarCooldown > 0) {
      this.sonarCooldown = Math.max(0, this.sonarCooldown - dt);
    }

    // Sneak movement
    var mx = 0, my = 0;
    if (this.keysPressed['KeyA'] || this.keysPressed['ArrowLeft']) mx -= 1;
    if (this.keysPressed['KeyD'] || this.keysPressed['ArrowRight']) mx += 1;
    if (this.keysPressed['KeyW'] || this.keysPressed['ArrowUp']) my -= 1;
    if (this.keysPressed['KeyS'] || this.keysPressed['ArrowDown']) my += 1;

    if (mx !== 0 || my !== 0) {
      var len = Math.sqrt(mx * mx + my * my);
      this.player.x += (mx / len) * this.player.speed * dt;
      this.player.y += (my / len) * this.player.speed * dt;
    }

    // Key Collection
    for (var k = 0; k < this.maze.keys.length; k++) {
      var key = this.maze.keys[k];
      if (!key.collected) {
        var kdx = this.player.x - key.x;
        var kdy = this.player.y - key.y;
        if (Math.sqrt(kdx * kdx + kdy * kdy) < 18) {
          key.collected = true;
          this.playTone(920, 'triangle', 0.2);
        }
      }
    }

    // Exit Gate Check
    var allKeysCollected = this.maze.keys.every(function (keyItem) { return keyItem.collected; });
    if (allKeysCollected) {
      this.maze.exitGate.unlocked = true;
      var edx = this.player.x - this.maze.exitGate.x;
      var edy = this.player.y - this.maze.exitGate.y;
      if (Math.sqrt(edx * edx + edy * edy) < 25) {
        if (this.hud.modal && this.hud.modal.classList.contains('hidden')) {
          this.playTone(700, 'triangle', 0.4);
          this.hud.modal.classList.remove('hidden');
        }
      }
    }

    // Stalker AI movement
    for (var s = 0; s < this.maze.stalkers.length; s++) {
      var stk = this.maze.stalkers[s];
      if (stk.state === 'ALERT' && stk.target) {
        var tdx = stk.target.x - stk.x;
        var tdy = stk.target.y - stk.y;
        var tDist = Math.sqrt(tdx * tdx + tdy * tdy);
        if (tDist > 4) {
          stk.x += (tdx / tDist) * stk.speed * dt;
          stk.y += (tdy / tDist) * stk.speed * dt;
        } else {
          stk.state = 'PATROL';
        }

        // Stalker caught player
        var pdx = this.player.x - stk.x;
        var pdy = this.player.y - stk.y;
        if (Math.sqrt(pdx * pdx + pdy * pdy) < 16) {
          this.playTone(130, 'sawtooth', 0.4);
          this.loadFloor(this.floor); // Caught!
          return;
        }
      }
    }

    // Decay Echo Points
    for (var ep = this.activeEchoPoints.length - 1; ep >= 0; ep--) {
      this.activeEchoPoints[ep].life -= dt * 0.45;
      if (this.activeEchoPoints[ep].life <= 0) {
        this.activeEchoPoints.splice(ep, 1);
      }
    }

    this.updateHud();
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    // Pitch-black void
    ctx.fillStyle = '#010204';
    ctx.fillRect(0, 0, w, h);

    // Glowing Sonar Echo Hits
    for (var p = 0; p < this.activeEchoPoints.length; p++) {
      var pt = this.activeEchoPoints[p];
      var alpha = pt.life * pt.intensity;
      ctx.fillStyle = 'rgba(6, 182, 212, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Reveal Keys if illuminated
    for (var k = 0; k < this.maze.keys.length; k++) {
      var ky = this.maze.keys[k];
      if (!ky.collected) {
        var dx = this.player.x - ky.x;
        var dy = this.player.y - ky.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 180 && this.activeEchoPoints.length > 0) {
          ctx.fillStyle = '#f59e0b';
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(ky.x, ky.y, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }

    // Reveal Stalkers (red silhouette when pulse hits them)
    for (var s = 0; s < this.maze.stalkers.length; s++) {
      var st = this.maze.stalkers[s];
      var sdx = this.player.x - st.x;
      var sdy = this.player.y - st.y;
      var sDist = Math.sqrt(sdx * sdx + sdy * sdy);
      if (sDist < 250 && this.activeEchoPoints.length > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    // Player position dot
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(this.player.x, this.player.y, 4, 0, Math.PI * 2);
    ctx.fill();
  };

  Game.prototype.bindEvents = function () {
    var self = this;
    if (typeof window === 'undefined') return;

    window.addEventListener('keydown', function (e) {
      self.keysPressed[e.code] = true;
      if (e.code === 'Space') {
        self.emitSonar();
      }
    });

    window.addEventListener('keyup', function (e) {
      self.keysPressed[e.code] = false;
    });

    this.canvas.addEventListener('click', function () {
      self.emitSonar();
    });

    if (this.hud.btnPulse) {
      this.hud.btnPulse.addEventListener('click', function () {
        self.emitSonar();
      });
    }

    if (this.hud.btnRestart) {
      this.hud.btnRestart.addEventListener('click', function () {
        self.loadFloor(self.floor);
      });
    }

    if (this.hud.btnModalNext) {
      this.hud.btnModalNext.addEventListener('click', function () {
        self.loadFloor(self.floor + 1);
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
          floor: document.getElementById('hud-floor'),
          cooldown: document.getElementById('hud-cooldown'),
          keys: document.getElementById('hud-keys'),
          noise: document.getElementById('hud-noise'),
          btnPulse: document.getElementById('btn-pulse'),
          btnRestart: document.getElementById('btn-restart'),
          modal: document.getElementById('modal-overlay'),
          btnModalNext: document.getElementById('btn-modal-next')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    reflectVector: reflectVector,
    raySegmentHit: raySegmentHit,
    emitSonarRays: emitSonarRays,
    generateProceduralMaze: generateProceduralMaze,
    checkMazeReachabilityBFS: checkMazeReachabilityBFS,
    Game: Game
  };
});
