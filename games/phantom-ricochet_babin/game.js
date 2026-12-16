/**
 * Phantom Ricochet - Top-Down Stealth Mirror-Bounce Sniper and Sonar Arena
 * Ray-segment bullet reflection r = d - 2(d.n)n, guard FOV occlusion, acoustic suspicion FSM.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PhantomRicochet = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Vector Math Helpers
  function dot(v1, v2) {
    return v1.x * v2.x + v1.y * v2.y;
  }

  function normalize(v) {
    var len = Math.sqrt(v.x * v.x + v.y * v.y);
    if (len === 0) return { x: 0, y: 0 };
    return { x: v.x / len, y: v.y / len };
  }

  function reflect(d, n) {
    // r = d - 2*(d.n)*n
    var dp = dot(d, n);
    return {
      x: d.x - 2 * dp * n.x,
      y: d.y - 2 * dp * n.y
    };
  }

  function lineIntersection(p1, p2, p3, p4) {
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

  function raySegmentIntersect(rayOrigin, rayDir, maxDist, segP1, segP2) {
    var rayEnd = {
      x: rayOrigin.x + rayDir.x * maxDist,
      y: rayOrigin.y + rayDir.y * maxDist
    };

    var hit = lineIntersection(rayOrigin, rayEnd, segP1, segP2);
    if (!hit) return null;

    // Normal to line segment (p1 -> p2)
    var dx = segP2.x - segP1.x;
    var dy = segP2.y - segP1.y;
    var segLen = Math.sqrt(dx * dx + dy * dy);
    if (segLen === 0) return null;

    var nx = -dy / segLen;
    var ny = dx / segLen;

    // Ensure normal points against ray
    if (dot(rayDir, { x: nx, y: ny }) > 0) {
      nx = -nx;
      ny = -ny;
    }

    var dist = hit.t * maxDist;
    return {
      point: { x: hit.x, y: hit.y },
      normal: { x: nx, y: ny },
      dist: dist
    };
  }

  function castRicochetPath(origin, dir, walls, maxBounces, maxDistPerBounce) {
    var bounces = [];
    var currentOrigin = { x: origin.x, y: origin.y };
    var currentDir = normalize(dir);
    maxBounces = maxBounces || 4;
    maxDistPerBounce = maxDistPerBounce || 1200;

    for (var b = 0; b <= maxBounces; b++) {
      var closestHit = null;

      for (var w = 0; w < walls.length; w++) {
        var wall = walls[w];
        var hit = raySegmentIntersect(currentOrigin, currentDir, maxDistPerBounce, wall.p1, wall.p2);
        if (hit && hit.dist > 1.0) {
          if (!closestHit || hit.dist < closestHit.dist) {
            closestHit = hit;
            closestHit.wall = wall;
          }
        }
      }

      if (closestHit) {
        bounces.push({
          start: { x: currentOrigin.x, y: currentOrigin.y },
          end: { x: closestHit.point.x, y: closestHit.point.y },
          normal: closestHit.normal,
          dist: closestHit.dist
        });

        // Compute reflection
        currentDir = reflect(currentDir, closestHit.normal);
        currentOrigin = {
          x: closestHit.point.x + closestHit.normal.x * 0.1,
          y: closestHit.point.y + closestHit.normal.y * 0.1
        };
      } else {
        bounces.push({
          start: { x: currentOrigin.x, y: currentOrigin.y },
          end: {
            x: currentOrigin.x + currentDir.x * maxDistPerBounce,
            y: currentOrigin.y + currentDir.y * maxDistPerBounce
          },
          normal: null,
          dist: maxDistPerBounce
        });
        break;
      }
    }

    return bounces;
  }

  function hasLineOfSight(p1, p2, walls) {
    for (var i = 0; i < walls.length; i++) {
      var hit = lineIntersection(p1, p2, walls[i].p1, walls[i].p2);
      if (hit && hit.t > 0.01 && hit.t < 0.99) {
        return false;
      }
    }
    return true;
  }

  function updateGuardState(guard, player, walls, noiseEvents, dt) {
    dt = dt || 0.016;
    // Guard states: PATROL, SUSPICIOUS, ALERT
    var dx = player.x - guard.x;
    var dy = player.y - guard.y;
    var dist = Math.sqrt(dx * dx + dy * dy);

    var facingAngle = guard.angle;
    var angleToPlayer = Math.atan2(dy, dx);
    var diffAngle = Math.atan2(Math.sin(angleToPlayer - facingAngle), Math.cos(angleToPlayer - facingAngle));

    var inFOV = Math.abs(diffAngle) < (guard.fovAngle || Math.PI / 4) && dist < (guard.visionRange || 280);
    var canSee = inFOV && hasLineOfSight({ x: guard.x, y: guard.y }, { x: player.x, y: player.y }, walls);

    if (canSee) {
      guard.suspicion = Math.min(1.0, (guard.suspicion || 0) + dt * 2.5);
      guard.investigatePos = { x: player.x, y: player.y };
      if (guard.suspicion >= 1.0) {
        guard.state = 'ALERT';
      } else {
        guard.state = 'SUSPICIOUS';
      }
    } else {
      // Check noise events
      var heardNoise = false;
      if (noiseEvents && noiseEvents.length > 0) {
        for (var n = 0; n < noiseEvents.length; n++) {
          var ne = noiseEvents[n];
          var ndx = ne.x - guard.x;
          var ndy = ne.y - guard.y;
          var nDist = Math.sqrt(ndx * ndx + ndy * ndy);
          if (nDist <= ne.radius) {
            guard.investigatePos = { x: ne.x, y: ne.y };
            guard.state = 'SUSPICIOUS';
            guard.suspicion = Math.max(guard.suspicion || 0, 0.6);
            heardNoise = true;
            break;
          }
        }
      }

      if (!heardNoise) {
        guard.suspicion = Math.max(0, (guard.suspicion || 0) - dt * 0.4);
        if (guard.suspicion === 0) {
          guard.state = 'PATROL';
        }
      }
    }

    // Guard movement / patrol logic
    if (guard.state === 'PATROL' && guard.patrolPath && guard.patrolPath.length > 0) {
      var target = guard.patrolPath[guard.patrolIndex || 0];
      var tdx = target.x - guard.x;
      var tdy = target.y - guard.y;
      var tDist = Math.sqrt(tdx * tdx + tdy * tdy);

      if (tDist < 4) {
        guard.patrolIndex = ((guard.patrolIndex || 0) + 1) % guard.patrolPath.length;
      } else {
        guard.angle = Math.atan2(tdy, tdx);
        guard.x += (tdx / tDist) * (guard.speed || 40) * dt;
        guard.y += (tdy / tDist) * (guard.speed || 40) * dt;
      }
    } else if (guard.investigatePos) {
      var idx = guard.investigatePos.x - guard.x;
      var idy = guard.investigatePos.y - guard.y;
      var iDist = Math.sqrt(idx * idx + idy * idy);
      if (iDist > 4) {
        guard.angle = Math.atan2(idy, idx);
        guard.x += (idx / iDist) * (guard.speed || 50) * dt;
        guard.y += (idy / iDist) * (guard.speed || 50) * dt;
      }
    }

    return guard.state;
  }

  // 8 Curated Tactical Levels
  var LEVEL_STAGES = [
    {
      id: 1,
      name: 'Training Cell',
      player: { x: 100, y: 300 },
      ammo: 5,
      walls: [
        { p1: { x: 30, y: 30 }, p2: { x: 930, y: 30 } },
        { p1: { x: 930, y: 30 }, p2: { x: 930, y: 570 } },
        { p1: { x: 930, y: 570 }, p2: { x: 30, y: 570 } },
        { p1: { x: 30, y: 570 }, p2: { x: 30, y: 30 } },
        { p1: { x: 480, y: 150 }, p2: { x: 480, y: 450 } } // Center wall
      ],
      guards: [
        { x: 750, y: 300, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 240, hasShield: false, patrolPath: [{ x: 750, y: 200 }, { x: 750, y: 400 }] }
      ]
    },
    {
      id: 2,
      name: 'Corridor Bank',
      player: { x: 100, y: 150 },
      ammo: 4,
      walls: [
        { p1: { x: 30, y: 30 }, p2: { x: 930, y: 30 } },
        { p1: { x: 930, y: 30 }, p2: { x: 930, y: 570 } },
        { p1: { x: 930, y: 570 }, p2: { x: 30, y: 570 } },
        { p1: { x: 30, y: 570 }, p2: { x: 30, y: 30 } },
        { p1: { x: 300, y: 30 }, p2: { x: 300, y: 400 } },
        { p1: { x: 600, y: 200 }, p2: { x: 600, y: 570 } }
      ],
      guards: [
        { x: 450, y: 450, angle: 0, fovAngle: Math.PI / 4, visionRange: 220, hasShield: true, patrolPath: [{ x: 450, y: 450 }, { x: 450, y: 250 }] },
        { x: 780, y: 150, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 250, hasShield: false }
      ]
    },
    {
      id: 3,
      name: 'Shield Vault',
      player: { x: 120, y: 500 },
      ammo: 5,
      walls: [
        { p1: { x: 30, y: 30 }, p2: { x: 930, y: 30 } },
        { p1: { x: 930, y: 30 }, p2: { x: 930, y: 570 } },
        { p1: { x: 930, y: 570 }, p2: { x: 30, y: 570 } },
        { p1: { x: 30, y: 570 }, p2: { x: 30, y: 30 } },
        { p1: { x: 400, y: 300 }, p2: { x: 700, y: 300 } },
        { p1: { x: 550, y: 100 }, p2: { x: 550, y: 300 } }
      ],
      guards: [
        { x: 550, y: 450, angle: -Math.PI / 2, fovAngle: Math.PI / 3, visionRange: 260, hasShield: true },
        { x: 800, y: 200, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 240, hasShield: false }
      ]
    },
    {
      id: 4,
      name: 'Angled Hallways',
      player: { x: 100, y: 100 },
      ammo: 6,
      walls: [
        { p1: { x: 30, y: 30 }, p2: { x: 930, y: 30 } },
        { p1: { x: 930, y: 30 }, p2: { x: 930, y: 570 } },
        { p1: { x: 930, y: 570 }, p2: { x: 30, y: 570 } },
        { p1: { x: 30, y: 570 }, p2: { x: 30, y: 30 } },
        { p1: { x: 300, y: 100 }, p2: { x: 500, y: 300 } },
        { p1: { x: 650, y: 300 }, p2: { x: 450, y: 500 } }
      ],
      guards: [
        { x: 750, y: 450, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 260, hasShield: true },
        { x: 350, y: 450, angle: 0, fovAngle: Math.PI / 4, visionRange: 220, hasShield: false }
      ]
    },
    {
      id: 5,
      name: 'Bunker Grid',
      player: { x: 80, y: 300 },
      ammo: 6,
      walls: [
        { p1: { x: 30, y: 30 }, p2: { x: 930, y: 30 } },
        { p1: { x: 930, y: 30 }, p2: { x: 930, y: 570 } },
        { p1: { x: 930, y: 570 }, p2: { x: 30, y: 570 } },
        { p1: { x: 30, y: 570 }, p2: { x: 30, y: 30 } },
        { p1: { x: 300, y: 100 }, p2: { x: 300, y: 500 } },
        { p1: { x: 600, y: 100 }, p2: { x: 600, y: 500 } }
      ],
      guards: [
        { x: 450, y: 200, angle: Math.PI / 2, fovAngle: Math.PI / 4, visionRange: 220, hasShield: true },
        { x: 450, y: 400, angle: -Math.PI / 2, fovAngle: Math.PI / 4, visionRange: 220, hasShield: false },
        { x: 780, y: 300, angle: Math.PI, fovAngle: Math.PI / 3, visionRange: 240, hasShield: true }
      ]
    },
    {
      id: 6,
      name: 'Diamond Bastion',
      player: { x: 100, y: 300 },
      ammo: 5,
      walls: [
        { p1: { x: 30, y: 30 }, p2: { x: 930, y: 30 } },
        { p1: { x: 930, y: 30 }, p2: { x: 930, y: 570 } },
        { p1: { x: 930, y: 570 }, p2: { x: 30, y: 570 } },
        { p1: { x: 30, y: 570 }, p2: { x: 30, y: 30 } },
        { p1: { x: 500, y: 150 }, p2: { x: 700, y: 300 } },
        { p1: { x: 700, y: 300 }, p2: { x: 500, y: 450 } },
        { p1: { x: 500, y: 450 }, p2: { x: 300, y: 300 } },
        { p1: { x: 300, y: 300 }, p2: { x: 500, y: 150 } }
      ],
      guards: [
        { x: 500, y: 300, angle: 0, fovAngle: Math.PI / 3, visionRange: 200, hasShield: true },
        { x: 800, y: 150, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 240, hasShield: false },
        { x: 800, y: 450, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 240, hasShield: false }
      ]
    },
    {
      id: 7,
      name: 'Double Security Cross',
      player: { x: 80, y: 100 },
      ammo: 7,
      walls: [
        { p1: { x: 30, y: 30 }, p2: { x: 930, y: 30 } },
        { p1: { x: 930, y: 30 }, p2: { x: 930, y: 570 } },
        { p1: { x: 930, y: 570 }, p2: { x: 30, y: 570 } },
        { p1: { x: 30, y: 570 }, p2: { x: 30, y: 30 } },
        { p1: { x: 250, y: 200 }, p2: { x: 750, y: 200 } },
        { p1: { x: 250, y: 400 }, p2: { x: 750, y: 400 } },
        { p1: { x: 500, y: 200 }, p2: { x: 500, y: 400 } }
      ],
      guards: [
        { x: 350, y: 300, angle: 0, fovAngle: Math.PI / 4, visionRange: 200, hasShield: true },
        { x: 650, y: 300, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 200, hasShield: true },
        { x: 820, y: 100, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 250, hasShield: false }
      ]
    },
    {
      id: 8,
      name: 'Citadel Core',
      player: { x: 100, y: 500 },
      ammo: 8,
      walls: [
        { p1: { x: 30, y: 30 }, p2: { x: 930, y: 30 } },
        { p1: { x: 930, y: 30 }, p2: { x: 930, y: 570 } },
        { p1: { x: 930, y: 570 }, p2: { x: 30, y: 570 } },
        { p1: { x: 30, y: 570 }, p2: { x: 30, y: 30 } },
        { p1: { x: 300, y: 150 }, p2: { x: 700, y: 150 } },
        { p1: { x: 300, y: 450 }, p2: { x: 700, y: 450 } },
        { p1: { x: 500, y: 250 }, p2: { x: 500, y: 350 } }
      ],
      guards: [
        { x: 400, y: 300, angle: 0, fovAngle: Math.PI / 4, visionRange: 220, hasShield: true },
        { x: 600, y: 300, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 220, hasShield: true },
        { x: 800, y: 500, angle: Math.PI, fovAngle: Math.PI / 4, visionRange: 250, hasShield: false },
        { x: 500, y: 80, angle: Math.PI / 2, fovAngle: Math.PI / 3, visionRange: 240, hasShield: false }
      ]
    }
  ];

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};
    this.currentLevelIndex = 0;

    this.player = { x: 100, y: 300, radius: 10, speed: 120 };
    this.keys = {};
    this.mouse = { x: 400, y: 300 };
    this.walls = [];
    this.guards = [];
    this.bullets = [];
    this.noiseEvents = [];
    this.particles = [];
    this.ammo = 5;
    this.shotsFired = 0;
    this.alertsTriggered = 0;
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
      gain.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch (e) {}
  };

  Game.prototype.loadLevel = function (idx) {
    this.currentLevelIndex = idx;
    var lvl = LEVEL_STAGES[idx];
    this.player.x = lvl.player.x;
    this.player.y = lvl.player.y;
    this.ammo = lvl.ammo;
    this.shotsFired = 0;
    this.alertsTriggered = 0;

    this.walls = JSON.parse(JSON.stringify(lvl.walls));
    this.guards = JSON.parse(JSON.stringify(lvl.guards)).map(function (g, id) {
      g.id = id;
      g.alive = true;
      g.state = 'PATROL';
      g.suspicion = 0;
      g.speed = 40;
      g.radius = 12;
      return g;
    });

    this.bullets = [];
    this.noiseEvents = [];
    this.particles = [];
    this.updateHud();

    if (this.hud.modal) {
      this.hud.modal.classList.add('hidden');
    }
  };

  Game.prototype.updateHud = function () {
    if (this.hud.level) this.hud.level.textContent = (this.currentLevelIndex + 1) + '/' + LEVEL_STAGES.length;
    if (this.hud.ammo) this.hud.ammo.textContent = this.ammo;

    var aliveCount = this.guards.filter(function (g) { return g.alive; }).length;
    var totalCount = this.guards.length;
    if (this.hud.targets) this.hud.targets.textContent = (totalCount - aliveCount) + '/' + totalCount;

    var hasAlert = this.guards.some(function (g) { return g.alive && g.state === 'ALERT'; });
    var hasSuspicious = this.guards.some(function (g) { return g.alive && g.state === 'SUSPICIOUS'; });

    if (this.hud.alert) {
      if (hasAlert) {
        this.hud.alert.textContent = 'ALARM';
        this.hud.alert.className = 'value alarm';
      } else if (hasSuspicious) {
        this.hud.alert.textContent = 'SUSPICIOUS';
        this.hud.alert.className = 'value suspicious';
      } else {
        this.hud.alert.textContent = 'CLEAR';
        this.hud.alert.className = 'value';
      }
    }
  };

  Game.prototype.fireShot = function () {
    if (this.ammo <= 0) return;
    this.ammo--;
    this.shotsFired++;

    var aimDir = normalize({
      x: this.mouse.x - this.player.x,
      y: this.mouse.y - this.player.y
    });

    var bounces = castRicochetPath(this.player, aimDir, this.walls, 4, 1200);

    // Flatten bounces into bullet travel path
    this.bullets.push({
      path: bounces,
      currentSegment: 0,
      x: this.player.x,
      y: this.player.y,
      speed: 1200,
      active: true
    });

    // Sound and footstep/shot noise ring
    this.playTone(600, 'square', 0.15);
    this.noiseEvents.push({
      x: this.player.x,
      y: this.player.y,
      radius: 200,
      timer: 0.3
    });

    this.updateHud();
  };

  Game.prototype.update = function (dt) {
    dt = dt || 0.016;

    // Player Movement
    var mx = 0, my = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) my -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) my += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) mx -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) mx += 1;

    if (mx !== 0 || my !== 0) {
      var moveDir = normalize({ x: mx, y: my });
      var newX = this.player.x + moveDir.x * this.player.speed * dt;
      var newY = this.player.y + moveDir.y * this.player.speed * dt;

      // Soft clamp / bounds
      this.player.x = Math.max(45, Math.min(915, newX));
      this.player.y = Math.max(45, Math.min(555, newY));
    }

    // Decay noise events
    for (var n = this.noiseEvents.length - 1; n >= 0; n--) {
      this.noiseEvents[n].timer -= dt;
      if (this.noiseEvents[n].timer <= 0) {
        this.noiseEvents.splice(n, 1);
      }
    }

    // Update Guards
    for (var g = 0; g < this.guards.length; g++) {
      var guard = this.guards[g];
      if (!guard.alive) continue;

      var prevState = guard.state;
      updateGuardState(guard, this.player, this.walls, this.noiseEvents, dt);
      if (prevState !== 'ALERT' && guard.state === 'ALERT') {
        this.alertsTriggered++;
        this.playTone(300, 'sawtooth', 0.25);
      }
    }

    // Update Bullets
    for (var b = this.bullets.length - 1; b >= 0; b--) {
      var bullet = this.bullets[b];
      if (!bullet.active) continue;

      var seg = bullet.path[bullet.currentSegment];
      if (!seg) {
        bullet.active = false;
        continue;
      }

      var bdx = seg.end.x - bullet.x;
      var bdy = seg.end.y - bullet.y;
      var bDist = Math.sqrt(bdx * bdy + bdy * bdy);
      var step = bullet.speed * dt;

      if (step >= bDist) {
        bullet.x = seg.end.x;
        bullet.y = seg.end.y;
        bullet.currentSegment++;

        // Noise at impact point
        this.noiseEvents.push({
          x: bullet.x,
          y: bullet.y,
          radius: 160,
          timer: 0.25
        });

        this.playTone(850, 'sine', 0.08);

        if (bullet.currentSegment >= bullet.path.length) {
          bullet.active = false;
        }
      } else {
        bullet.x += (bdx / bDist) * step;
        bullet.y += (bdy / bDist) * step;
      }

      // Check hit guards
      for (var gi = 0; gi < this.guards.length; gi++) {
        var tgt = this.guards[gi];
        if (!tgt.alive) continue;

        var gdx = bullet.x - tgt.x;
        var gdy = bullet.y - tgt.y;
        if (Math.sqrt(gdx * gdx + gdy * gdy) < tgt.radius + 6) {
          // If armored shield, can only hit from behind
          if (tgt.hasShield) {
            var guardFacing = { x: Math.cos(tgt.angle), y: Math.sin(tgt.angle) };
            var shotDir = normalize({ x: bdx, y: bdy });
            // If shot is hitting front face (dot < 0), deflect!
            if (dot(shotDir, guardFacing) < 0.2) {
              this.playTone(200, 'sawtooth', 0.15); // Shield clang
              bullet.active = false;
              continue;
            }
          }

          // Kill guard
          tgt.alive = false;
          bullet.active = false;
          this.playTone(950, 'triangle', 0.2);
          break;
        }
      }
    }

    this.updateHud();
    this.checkWinLoss();
  };

  Game.prototype.checkWinLoss = function () {
    var allEliminated = this.guards.every(function (g) { return !g.alive; });

    if (allEliminated && this.hud.modal && this.hud.modal.classList.contains('hidden')) {
      var rating = 'GHOST';
      if (this.alertsTriggered > 0) rating = 'TACTICAL';
      if (this.shotsFired > 4) rating = 'BRAWLER';

      try {
        localStorage.setItem('phantom-stage-' + (this.currentLevelIndex + 1), rating);
      } catch (e) {}

      if (this.hud.modalTitle) this.hud.modalTitle.textContent = 'MISSION ACCOMPLISHED';
      if (this.hud.modalDesc) this.hud.modalDesc.textContent = 'Stage ' + (this.currentLevelIndex + 1) + ' secured with zero casualties taken.';
      if (this.hud.modalRating) this.hud.modalRating.textContent = rating;
      this.hud.modal.classList.remove('hidden');
    }
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    // Tactical blueprint background
    ctx.fillStyle = '#030508';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = '#090d16';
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

    // Draw Walls
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (var wi = 0; wi < this.walls.length; wi++) {
      var wall = this.walls[wi];
      ctx.beginPath();
      ctx.moveTo(wall.p1.x, wall.p1.y);
      ctx.lineTo(wall.p2.x, wall.p2.y);
      ctx.stroke();
    }

    // Draw Guard Vision Cones
    for (var gi = 0; gi < this.guards.length; gi++) {
      var g = this.guards[gi];
      if (!g.alive) continue;

      var fov = g.fovAngle || Math.PI / 4;
      var range = g.visionRange || 240;
      var coneColor = 'rgba(16, 185, 129, 0.12)';
      if (g.state === 'SUSPICIOUS') coneColor = 'rgba(245, 158, 11, 0.2)';
      if (g.state === 'ALERT') coneColor = 'rgba(239, 68, 68, 0.3)';

      ctx.fillStyle = coneColor;
      ctx.beginPath();
      ctx.moveTo(g.x, g.y);

      // Raycast cone steps for wall occlusion
      var coneSteps = 30;
      for (var step = 0; step <= coneSteps; step++) {
        var rayAngle = g.angle - fov + (step / coneSteps) * (2 * fov);
        var rDir = { x: Math.cos(rayAngle), y: Math.sin(rayAngle) };

        var hitDist = range;
        for (var wIdx = 0; wIdx < this.walls.length; wIdx++) {
          var hit = raySegmentIntersect({ x: g.x, y: g.y }, rDir, range, this.walls[wIdx].p1, this.walls[wIdx].p2);
          if (hit && hit.dist < hitDist) {
            hitDist = hit.dist;
          }
        }

        ctx.lineTo(g.x + rDir.x * hitDist, g.y + rDir.y * hitDist);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Predictive Ricochet Aim Preview
    if (this.ammo > 0) {
      var aimDir = normalize({
        x: this.mouse.x - this.player.x,
        y: this.mouse.y - this.player.y
      });
      var previewBounces = castRicochetPath(this.player, aimDir, this.walls, 2, 800);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);

      for (var bi = 0; bi < previewBounces.length; bi++) {
        var bSeg = previewBounces[bi];
        ctx.beginPath();
        ctx.moveTo(bSeg.start.x, bSeg.start.y);
        ctx.lineTo(bSeg.end.x, bSeg.end.y);
        ctx.stroke();

        // Bounce dot indicator
        if (bSeg.normal) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(bSeg.end.x, bSeg.end.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.setLineDash([]);
    }

    // Active Bullets
    for (var bIdx = 0; bIdx < this.bullets.length; bIdx++) {
      var bul = this.bullets[bIdx];
      if (!bul.active) continue;

      ctx.fillStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(bul.x, bul.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Guards
    for (var gj = 0; gj < this.guards.length; gj++) {
      var gd = this.guards[gj];
      if (!gd.alive) continue;

      ctx.save();
      ctx.translate(gd.x, gd.y);
      ctx.rotate(gd.angle);

      // Body
      ctx.fillStyle = gd.state === 'ALERT' ? '#ef4444' : (gd.state === 'SUSPICIOUS' ? '#f59e0b' : '#10b981');
      ctx.beginPath();
      ctx.arc(0, 0, gd.radius, 0, Math.PI * 2);
      ctx.fill();

      // Shield arc if armored
      if (gd.hasShield) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, gd.radius + 3, -Math.PI / 3, Math.PI / 3);
        ctx.stroke();
      }

      ctx.restore();
    }

    // Player Phantom
    ctx.fillStyle = '#38bdf8';
    ctx.shadowColor = 'rgba(56, 189, 248, 0.5)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(this.player.x, this.player.y, this.player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Crosshair at mouse
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.mouse.x, this.mouse.y, 8, 0, Math.PI * 2);
    ctx.stroke();
  };

  Game.prototype.bindEvents = function () {
    var self = this;

    window.addEventListener('keydown', function (e) {
      self.keys[e.code] = true;
      if (e.code === 'KeyR') {
        self.loadLevel(self.currentLevelIndex);
      }
    });

    window.addEventListener('keyup', function (e) {
      self.keys[e.code] = false;
    });

    this.canvas.addEventListener('mousemove', function (e) {
      var rect = self.canvas.getBoundingClientRect();
      self.mouse.x = (e.clientX - rect.left) * (self.canvas.width / rect.width);
      self.mouse.y = (e.clientY - rect.top) * (self.canvas.height / rect.height);
    });

    this.canvas.addEventListener('mousedown', function (e) {
      if (e.button === 0) {
        self.fireShot();
      }
    });

    if (this.hud.btnRestart) {
      this.hud.btnRestart.addEventListener('click', function () {
        self.loadLevel(self.currentLevelIndex);
      });
    }

    if (this.hud.btnSound) {
      this.hud.btnSound.addEventListener('click', function () {
        self.soundEnabled = !self.soundEnabled;
        self.hud.btnSound.textContent = 'Sound: ' + (self.soundEnabled ? 'ON' : 'OFF');
      });
    }

    if (this.hud.btnNext) {
      this.hud.btnNext.addEventListener('click', function () {
        self.loadLevel((self.currentLevelIndex + 1) % LEVEL_STAGES.length);
      });
    }

    if (this.hud.btnRetry) {
      this.hud.btnRetry.addEventListener('click', function () {
        self.loadLevel(self.currentLevelIndex);
      });
    }

    // Render level selector pills
    if (this.hud.pillsBar) {
      this.hud.pillsBar.innerHTML = '';
      LEVEL_STAGES.forEach(function (lvl, idx) {
        var pill = document.createElement('button');
        pill.className = 'level-pill' + (idx === self.currentLevelIndex ? ' active' : '');
        pill.textContent = 'L' + (idx + 1);
        pill.addEventListener('click', function () {
          self.loadLevel(idx);
          var allPills = self.hud.pillsBar.querySelectorAll('.level-pill');
          allPills.forEach(function (p) { p.classList.remove('active'); });
          pill.classList.add('active');
        });
        self.hud.pillsBar.appendChild(pill);
      });
    }

    function animate() {
      self.update(0.016);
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
          ammo: document.getElementById('hud-ammo'),
          targets: document.getElementById('hud-targets'),
          alert: document.getElementById('hud-alert'),
          btnRestart: document.getElementById('btn-restart'),
          btnSound: document.getElementById('btn-sound'),
          modal: document.getElementById('modal-overlay'),
          modalTitle: document.getElementById('modal-title'),
          modalDesc: document.getElementById('modal-desc'),
          modalRating: document.getElementById('modal-rating'),
          btnNext: document.getElementById('btn-next-stage'),
          btnRetry: document.getElementById('btn-retry-stage'),
          pillsBar: document.getElementById('level-pills-bar')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    dot: dot,
    normalize: normalize,
    reflect: reflect,
    lineIntersection: lineIntersection,
    raySegmentIntersect: raySegmentIntersect,
    castRicochetPath: castRicochetPath,
    hasLineOfSight: hasLineOfSight,
    updateGuardState: updateGuardState,
    LEVEL_STAGES: LEVEL_STAGES,
    Game: Game
  };
});
