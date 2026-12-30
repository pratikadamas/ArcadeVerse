/**
 * ArcadeVerse - Ideal-Gas Pressure-Filled Verlet Soft-Body Balloon & Tire Physics Engine
 * Architectural Implementation for Issue #1810
 *
 * - Closed-ring Verlet mass-node soft bodies with stretch & bending distance constraints.
 * - Instantaneous signed Polygon Area via the Shoelace Formula and Ideal-Gas Law
 *   internal pressure force: F_outward ~ (targetArea * pressureMultiplier) / currentArea.
 * - Multi-body soft-body collisions (AABB broadphase + point-in-polygon / edge pushback),
 *   angled obstacle ramps, Funnel Squeeze arena, and Mouse Grab-and-Throw interaction.
 * - Smooth closed quadratic-spline inflated skin rendering, Wireframe Stress X-Ray overlay,
 *   Pressure Pump (+/-) with optional over-inflation pop bursting, and live Area % / kPa telemetry.
 * - 100% Pure Vanilla JS / 2D Canvas; zero external physics engines, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerletSoftBodyGas = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_STEP_DISPLACEMENT = 28;
  var MAX_PRESSURE_FORCE = 2400;
  var BASE_ATM_KPA = 101.325;

  function clamp(val, min, max) {
    if (!Number.isFinite(val)) return min;
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function hypot2(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
  }

  // =========================================================================
  // Shoelace Polygon Geometry & Outward Normal Helpers
  // =========================================================================

  /**
   * Computes the signed area of a closed polygon using the Shoelace Formula.
   * Positive when vertices are ordered clockwise in screen coordinates (y-down)
   * or counter-clockwise in Cartesian coordinates (y-up).
   */
  function computeSignedPolygonArea(nodes) {
    if (!nodes || nodes.length < 3) return 0;
    var sum = 0;
    var n = nodes.length;
    for (var i = 0; i < n; i++) {
      var a = nodes[i];
      var b = nodes[(i + 1) % n];
      sum += a.x * b.y - b.x * a.y;
    }
    return 0.5 * sum;
  }

  function computePolygonArea(nodes) {
    return Math.abs(computeSignedPolygonArea(nodes));
  }

  function computePolygonCentroid(nodes) {
    if (!nodes || nodes.length === 0) return { x: 0, y: 0 };
    var sx = 0;
    var sy = 0;
    for (var i = 0; i < nodes.length; i++) {
      sx += nodes[i].x;
      sy += nodes[i].y;
    }
    return { x: sx / nodes.length, y: sy / nodes.length };
  }

  /**
   * Computes unit outward normal for edge (a -> b) given polygon signedArea.
   * For signedArea >= 0, (dy, -dx) points outward; for signedArea < 0, (-dy, dx) points outward.
   */
  function computeOutwardEdgeNormal(a, b, signedArea) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-8) return { nx: 0, ny: 0, length: 0 };
    var sign = signedArea >= 0 ? 1 : -1;
    return {
      nx: (sign * dy) / len,
      ny: (-sign * dx) / len,
      length: len
    };
  }

  function pointInPolygon(px, py, nodes) {
    var inside = false;
    var n = nodes.length;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = nodes[i].x;
      var yi = nodes[i].y;
      var xj = nodes[j].x;
      var yj = nodes[j].y;
      var intersect =
        yi > py !== yj > py &&
        px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // =========================================================================
  // Soft-Body Construction & Presets
  // =========================================================================

  var PRESET_CONFIGS = {
    balloon: {
      label: 'Balloon',
      nodeCount: 24,
      radius: 56,
      stiffness: 0.72,
      bendStiffness: 0.32,
      damping: 0.992,
      pressureMultiplier: 1.15,
      color: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.28)',
      stroke: '#bae6fd'
    },
    tire: {
      label: 'Tire',
      nodeCount: 28,
      radius: 62,
      stiffness: 0.94,
      bendStiffness: 0.76,
      damping: 0.99,
      pressureMultiplier: 1.35,
      color: '#f59e0b',
      glow: 'rgba(245, 158, 11, 0.25)',
      stroke: '#fde68a'
    },
    blob: {
      label: 'Jelly Blob',
      nodeCount: 26,
      radius: 58,
      stiffness: 0.45,
      bendStiffness: 0.18,
      damping: 0.985,
      pressureMultiplier: 1.0,
      color: '#a855f7',
      glow: 'rgba(168, 85, 247, 0.28)',
      stroke: '#e9d5ff'
    }
  };

  var nextBodyId = 1;

  function createSoftBody(options) {
    var opts = options || {};
    var presetKey = PRESET_CONFIGS[opts.preset] ? opts.preset : 'balloon';
    var cfg = PRESET_CONFIGS[presetKey];

    var cx = Number.isFinite(opts.x) ? opts.x : 300;
    var cy = Number.isFinite(opts.y) ? opts.y : 180;
    var radius = clamp(Number.isFinite(opts.radius) ? opts.radius : cfg.radius, 18, 160);
    var nodeCount = clamp(Math.round(opts.nodeCount || cfg.nodeCount), 8, 64);
    var stiffness = clamp(
      Number.isFinite(opts.stiffness) ? opts.stiffness : cfg.stiffness,
      0.05,
      1.0
    );
    var bendStiffness = clamp(
      Number.isFinite(opts.bendStiffness) ? opts.bendStiffness : cfg.bendStiffness,
      0.02,
      1.0
    );
    var damping = clamp(Number.isFinite(opts.damping) ? opts.damping : cfg.damping, 0.9, 0.999);
    var pressureMultiplier = clamp(
      Number.isFinite(opts.pressureMultiplier) ? opts.pressureMultiplier : cfg.pressureMultiplier,
      0.1,
      4.0
    );

    var nodes = [];
    for (var i = 0; i < nodeCount; i++) {
      var angle = (i / nodeCount) * Math.PI * 2;
      var nx = cx + Math.cos(angle) * radius;
      var ny = cy + Math.sin(angle) * radius;
      nodes.push({
        x: nx,
        y: ny,
        oldX: nx - (opts.vx || 0),
        oldY: ny - (opts.vy || 0),
        fx: 0,
        fy: 0,
        invMass: 1
      });
    }

    var constraints = [];
    for (var j = 0; j < nodeCount; j++) {
      var next1 = (j + 1) % nodeCount;
      var dx1 = nodes[next1].x - nodes[j].x;
      var dy1 = nodes[next1].y - nodes[j].y;
      constraints.push({
        a: j,
        b: next1,
        restLength: Math.sqrt(dx1 * dx1 + dy1 * dy1),
        stiffness: stiffness,
        kind: 'stretch',
        lastStrain: 0
      });

      var next2 = (j + 2) % nodeCount;
      var dx2 = nodes[next2].x - nodes[j].x;
      var dy2 = nodes[next2].y - nodes[j].y;
      constraints.push({
        a: j,
        b: next2,
        restLength: Math.sqrt(dx2 * dx2 + dy2 * dy2),
        stiffness: bendStiffness,
        kind: 'bend',
        lastStrain: 0
      });
    }

    var targetArea = computePolygonArea(nodes);

    return {
      id: nextBodyId++,
      preset: presetKey,
      nodes: nodes,
      constraints: constraints,
      targetArea: targetArea,
      currentArea: targetArea,
      signedArea: computeSignedPolygonArea(nodes),
      pressureMultiplier: pressureMultiplier,
      pressureKpa: BASE_ATM_KPA * pressureMultiplier,
      stiffness: stiffness,
      bendStiffness: bendStiffness,
      damping: damping,
      radius: radius,
      color: opts.color || cfg.color,
      glow: opts.glow || cfg.glow,
      stroke: opts.stroke || cfg.stroke,
      popped: false,
      popTimer: 0
    };
  }

  // =========================================================================
  // Ideal-Gas Pressure Force & Verlet Solver
  // =========================================================================

  /**
   * Computes and applies Ideal-Gas Law outward normal pressure forces to a soft-body ring.
   * P ~ (targetArea * pressureMultiplier) / max(currentArea, minAreaFloor)
   * Returns telemetry { signedArea, currentArea, pressureKpa, pressureRatio }.
   */
  function applyGasPressureForces(body, forceScale) {
    var nodes = body.nodes;
    var n = nodes.length;
    if (n < 3) {
      return { signedArea: 0, currentArea: 0, pressureKpa: 0, pressureRatio: 0 };
    }

    var signedArea = computeSignedPolygonArea(nodes);
    var currentArea = Math.abs(signedArea);
    body.signedArea = signedArea;
    body.currentArea = currentArea;

    if (body.popped) {
      body.pressureKpa = BASE_ATM_KPA * 0.15;
      return {
        signedArea: signedArea,
        currentArea: currentArea,
        pressureKpa: body.pressureKpa,
        pressureRatio: 0.15
      };
    }

    var minAreaFloor = Math.max(12, body.targetArea * 0.12);
    var effectiveArea = Math.max(currentArea, minAreaFloor);
    var pressureRatio = (body.targetArea * body.pressureMultiplier) / effectiveArea;
    var clampedRatio = clamp(pressureRatio, 0.05, 8.0);
    body.pressureKpa = BASE_ATM_KPA * clampedRatio;

    var scale = Number.isFinite(forceScale) ? forceScale : 140;
    var pressureMag = clamp((clampedRatio - 0.15) * scale, 0, MAX_PRESSURE_FORCE);

    for (var i = 0; i < n; i++) {
      var a = nodes[i];
      var b = nodes[(i + 1) % n];
      var normal = computeOutwardEdgeNormal(a, b, signedArea);
      if (normal.length <= 1e-8) continue;

      // Force on edge = P * L * n_outward; split equally to vertices a and b
      var halfForceX = 0.5 * pressureMag * normal.length * normal.nx * 0.015;
      var halfForceY = 0.5 * pressureMag * normal.length * normal.ny * 0.015;

      if (Number.isFinite(halfForceX) && Number.isFinite(halfForceY)) {
        a.fx += halfForceX;
        a.fy += halfForceY;
        b.fx += halfForceX;
        b.fy += halfForceY;
      }
    }

    return {
      signedArea: signedArea,
      currentArea: currentArea,
      pressureKpa: body.pressureKpa,
      pressureRatio: clampedRatio
    };
  }

  /**
   * Integrates Verlet positions for one step, applying gravity + accumulated forces.
   */
  function integrateVerletBody(body, dt, gravity) {
    var nodes = body.nodes;
    var dtSq = dt * dt;
    var grav = Number.isFinite(gravity) ? gravity : 520;
    var damping = body.damping;

    for (var i = 0; i < nodes.length; i++) {
      var p = nodes[i];
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        p.x = 200;
        p.y = 200;
        p.oldX = 200;
        p.oldY = 200;
      }
      var vx = clamp((p.x - p.oldX) * damping, -MAX_STEP_DISPLACEMENT, MAX_STEP_DISPLACEMENT);
      var vy = clamp((p.y - p.oldY) * damping, -MAX_STEP_DISPLACEMENT, MAX_STEP_DISPLACEMENT);

      p.oldX = p.x;
      p.oldY = p.y;

      var ax = clamp(p.fx * p.invMass, -4000, 4000);
      var ay = clamp(grav + p.fy * p.invMass, -4000, 4000);

      var dx = clamp(vx + ax * dtSq, -MAX_STEP_DISPLACEMENT, MAX_STEP_DISPLACEMENT);
      var dy = clamp(vy + ay * dtSq, -MAX_STEP_DISPLACEMENT, MAX_STEP_DISPLACEMENT);

      p.x += dx;
      p.y += dy;
      p.fx = 0;
      p.fy = 0;
    }
  }

  /**
   * Relaxes stretch and bending distance constraints for `iterations` passes.
   */
  function solveDistanceConstraints(body, iterations) {
    var iters = clamp(Math.round(iterations || 8), 1, 40);
    var nodes = body.nodes;
    var constraints = body.constraints;
    var stiffnessScale = body.stiffness / (PRESET_CONFIGS[body.preset] ? PRESET_CONFIGS[body.preset].stiffness : 0.72);

    for (var iter = 0; iter < iters; iter++) {
      for (var c = 0; c < constraints.length; c++) {
        var con = constraints[c];
        if (con.broken) continue;
        var a = nodes[con.a];
        var b = nodes[con.b];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1e-7) {
          dx = 0.01;
          dy = 0;
          dist = 0.01;
        }
        var diff = (dist - con.restLength) / dist;
        var k = clamp(
          con.kind === 'stretch' ? body.stiffness : body.bendStiffness * clamp(stiffnessScale, 0.5, 1.4),
          0.02,
          1.0
        );
        var invMassSum = a.invMass + b.invMass;
        if (invMassSum <= 0) continue;

        var corrX = dx * diff * k;
        var corrY = dy * diff * k;
        var wA = a.invMass / invMassSum;
        var wB = b.invMass / invMassSum;

        a.x += corrX * wA;
        a.y += corrY * wA;
        b.x -= corrX * wB;
        b.y -= corrY * wB;

        if (iter === iters - 1) {
          con.lastStrain = Math.abs(dist - con.restLength) / Math.max(con.restLength, 1);
        }
      }
    }
  }

  // =========================================================================
  // Collisions: Walls, Angled Ramps/Segments & Multi-Body Soft-Body Pushback
  // =========================================================================

  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    var abx = bx - ax;
    var aby = by - ay;
    var lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-9) return { x: ax, y: ay, t: 0 };
    var t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    return { x: ax + t * abx, y: ay + t * aby, t: t };
  }

  function collideBodyWithBoundsAndObstacles(body, width, height, obstacles) {
    var nodes = body.nodes;
    var margin = 6;
    var bounce = 0.35;
    var friction = 0.92;
    var nodeRadius = 5;

    for (var i = 0; i < nodes.length; i++) {
      var p = nodes[i];

      // Arena walls
      if (p.x < margin) {
        var vx = p.x - p.oldX;
        p.x = margin;
        p.oldX = p.x + vx * bounce;
        p.oldY = p.y - (p.y - p.oldY) * friction;
      } else if (p.x > width - margin) {
        var vx2 = p.x - p.oldX;
        p.x = width - margin;
        p.oldX = p.x + vx2 * bounce;
        p.oldY = p.y - (p.y - p.oldY) * friction;
      }

      if (p.y < margin) {
        var vy = p.y - p.oldY;
        p.y = margin;
        p.oldY = p.y + vy * bounce;
      } else if (p.y > height - margin) {
        var vy2 = p.y - p.oldY;
        p.y = height - margin;
        p.oldY = p.y + vy2 * bounce;
        p.oldX = p.x - (p.x - p.oldX) * friction;
      }

      // Static obstacle segments (ramps, funnels)
      if (obstacles && obstacles.length) {
        for (var o = 0; o < obstacles.length; o++) {
          var seg = obstacles[o];
          var cp = closestPointOnSegment(p.x, p.y, seg.x1, seg.y1, seg.x2, seg.y2);
          var dx = p.x - cp.x;
          var dy = p.y - cp.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          var minDist = nodeRadius + (seg.thickness || 4);
          if (dist < minDist) {
            var nx = dist > 1e-6 ? dx / dist : 0;
            var ny = dist > 1e-6 ? dy / dist : -1;
            var pen = minDist - dist;
            p.x += nx * pen;
            p.y += ny * pen;
            // Dampen tangential sliding slightly
            var vdx = p.x - p.oldX;
            var vdy = p.y - p.oldY;
            p.oldX = p.x - vdx * 0.94;
            p.oldY = p.y - vdy * 0.94;
          }
        }
      }
    }
  }

  function computeAABB(nodes) {
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < nodes.length; i++) {
      var p = nodes[i];
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  function resolveSoftBodyPairCollision(bodyA, bodyB) {
    if (bodyA.popped || bodyB.popped) return;
    var boxA = computeAABB(bodyA.nodes);
    var boxB = computeAABB(bodyB.nodes);
    var pad = 8;
    if (
      boxA.maxX + pad < boxB.minX ||
      boxB.maxX + pad < boxA.minX ||
      boxA.maxY + pad < boxB.minY ||
      boxB.maxY + pad < boxA.minY
    ) {
      return;
    }

    pushNodesOutOfPolygon(bodyA.nodes, bodyB.nodes);
    pushNodesOutOfPolygon(bodyB.nodes, bodyA.nodes);
  }

  function pushNodesOutOfPolygon(nodesA, nodesB) {
    var nB = nodesB.length;
    for (var i = 0; i < nodesA.length; i++) {
      var p = nodesA[i];
      if (!pointInPolygon(p.x, p.y, nodesB)) continue;

      // Find closest perimeter edge on B
      var bestDist = Infinity;
      var bestCp = null;
      var bestIdx = 0;
      for (var j = 0; j < nB; j++) {
        var b1 = nodesB[j];
        var b2 = nodesB[(j + 1) % nB];
        var cp = closestPointOnSegment(p.x, p.y, b1.x, b1.y, b2.x, b2.y);
        var d = hypot2(p.x - cp.x, p.y - cp.y);
        if (d < bestDist) {
          bestDist = d;
          bestCp = cp;
          bestIdx = j;
        }
      }

      if (bestCp) {
        var e1 = nodesB[bestIdx];
        var e2 = nodesB[(bestIdx + 1) % nB];
        var dx = bestCp.x - p.x;
        var dy = bestCp.y - p.y;
        p.x += dx * 0.55;
        p.y += dy * 0.55;
        e1.x -= dx * 0.225;
        e1.y -= dy * 0.225;
        e2.x -= dx * 0.225;
        e2.y -= dy * 0.225;
      }
    }
  }

  // =========================================================================
  // Arena Presets
  // =========================================================================

  function buildArenaObstacles(arenaKey, width, height) {
    if (arenaKey === 'funnel') {
      return [
        { x1: 60, y1: 145, x2: width * 0.43, y2: height * 0.56, thickness: 6 },
        { x1: width - 60, y1: 145, x2: width * 0.57, y2: height * 0.56, thickness: 6 },
        { x1: width * 0.25, y1: height * 0.82, x2: width * 0.75, y2: height * 0.82, thickness: 6 }
      ];
    }
    if (arenaKey === 'ramps') {
      return [
        { x1: 40, y1: 170, x2: width * 0.58, y2: 245, thickness: 6 },
        { x1: width - 40, y1: 295, x2: width * 0.36, y2: 380, thickness: 6 }
      ];
    }
    return [];
  }

  // =========================================================================
  // Interactive Canvas Workbench & Modal UI
  // =========================================================================

  var modalEl = null;
  var animFrameId = null;
  var state = {
    bodies: [],
    particles: [],
    obstacles: [],
    arena: 'funnel',
    gravity: 520,
    pressureMultiplier: 1.15,
    stiffness: 0.72,
    wireframeXRay: false,
    popEnabled: true,
    paused: false,
    dragInfo: null,
    width: 780,
    height: 480
  };

  function triggerPopBurst(body) {
    if (body.popped) return;
    body.popped = true;
    body.popTimer = 60;
    for (var i = 0; i < body.constraints.length; i++) {
      if (i % 5 === 0) body.constraints[i].broken = true;
    }
    var c = computePolygonCentroid(body.nodes);
    for (var k = 0; k < 24; k++) {
      var ang = (k / 24) * Math.PI * 2;
      var spd = 2.5 + (k % 5) * 1.4;
      state.particles.push({
        x: c.x,
        y: c.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.5,
        life: 36,
        color: body.color
      });
    }
  }

  function resetArena(arenaKey) {
    state.arena = arenaKey || state.arena;
    state.obstacles = buildArenaObstacles(state.arena, state.width, state.height);
    state.particles = [];
    state.bodies = [
      createSoftBody({
        preset: 'balloon',
        x: state.width * 0.44,
        y: 95,
        radius: 54,
        pressureMultiplier: state.pressureMultiplier,
        stiffness: state.stiffness
      }),
      createSoftBody({
        preset: 'tire',
        x: state.width * 0.58,
        y: 80,
        radius: 50,
        pressureMultiplier: Math.max(1.2, state.pressureMultiplier)
      })
    ];
  }

  function stepSimulation(dt) {
    var substeps = 2;
    var subDt = dt / substeps;
    for (var s = 0; s < substeps; s++) {
      for (var i = 0; i < state.bodies.length; i++) {
        var body = state.bodies[i];
        var telemetry = applyGasPressureForces(body, 150);
        if (
          state.popEnabled &&
          !body.popped &&
          (body.pressureMultiplier > 2.35 || telemetry.pressureKpa > 275)
        ) {
          triggerPopBurst(body);
        }
        integrateVerletBody(body, subDt, state.gravity);
        solveDistanceConstraints(body, 8);
        collideBodyWithBoundsAndObstacles(body, state.width, state.height, state.obstacles);
      }

      for (var a = 0; a < state.bodies.length; a++) {
        for (var b = a + 1; b < state.bodies.length; b++) {
          resolveSoftBodyPairCollision(state.bodies[a], state.bodies[b]);
        }
      }
    }

    if (state.dragInfo && state.dragInfo.node) {
      var dn = state.dragInfo.node;
      dn.x = state.dragInfo.targetX;
      dn.y = state.dragInfo.targetY;
      dn.oldX = dn.x - (state.dragInfo.targetX - state.dragInfo.prevX) * 0.7;
      dn.oldY = dn.y - (state.dragInfo.targetY - state.dragInfo.prevY) * 0.7;
      state.dragInfo.prevX = state.dragInfo.targetX;
      state.dragInfo.prevY = state.dragInfo.targetY;
    }

    for (var p = state.particles.length - 1; p >= 0; p--) {
      var pt = state.particles[p];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.18;
      pt.life -= 1;
      if (pt.life <= 0) state.particles.splice(p, 1);
    }
  }

  function renderArena(ctx) {
    ctx.clearRect(0, 0, state.width, state.height);

    // Subtle grid backdrop
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx <= state.width; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, state.height);
      ctx.stroke();
    }
    for (var gy = 0; gy <= state.height; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(state.width, gy);
      ctx.stroke();
    }

    // Obstacles
    ctx.lineCap = 'round';
    for (var o = 0; o < state.obstacles.length; o++) {
      var seg = state.obstacles[o];
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = (seg.thickness || 6) * 2;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }

    // Soft bodies
    for (var b = 0; b < state.bodies.length; b++) {
      var body = state.bodies[b];
      var nodes = body.nodes;
      var n = nodes.length;
      if (n < 3) continue;

      if (!body.popped) {
        // Smooth closed quadratic spline skin
        ctx.beginPath();
        var firstMidX = (nodes[n - 1].x + nodes[0].x) * 0.5;
        var firstMidY = (nodes[n - 1].y + nodes[0].y) * 0.5;
        ctx.moveTo(firstMidX, firstMidY);
        for (var i = 0; i < n; i++) {
          var curr = nodes[i];
          var next = nodes[(i + 1) % n];
          var midX = (curr.x + next.x) * 0.5;
          var midY = (curr.y + next.y) * 0.5;
          ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
        }
        ctx.closePath();

        var c = computePolygonCentroid(nodes);
        var grad = ctx.createRadialGradient(
          c.x - body.radius * 0.25,
          c.y - body.radius * 0.25,
          6,
          c.x,
          c.y,
          body.radius * 1.4
        );
        grad.addColorStop(0, body.stroke);
        grad.addColorStop(0.45, body.color);
        grad.addColorStop(1, body.glow);

        ctx.fillStyle = state.wireframeXRay ? 'rgba(15, 23, 42, 0.45)' : grad;
        ctx.fill();
        ctx.lineWidth = body.preset === 'tire' ? 5 : 2.5;
        ctx.strokeStyle = body.stroke;
        ctx.stroke();

        // Tire inner rim hint
        if (body.preset === 'tire' && !state.wireframeXRay) {
          ctx.beginPath();
          ctx.arc(c.x, c.y, body.radius * 0.42, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'rgba(253, 230, 138, 0.5)';
          ctx.stroke();
        }
      } else {
        // Popped deflated ribbon
        ctx.beginPath();
        ctx.moveTo(nodes[0].x, nodes[0].y);
        for (var k = 1; k < n; k++) {
          ctx.lineTo(nodes[k].x, nodes[k].y);
        }
        ctx.strokeStyle = body.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Wireframe Stress X-Ray view
      if (state.wireframeXRay) {
        for (var cIdx = 0; cIdx < body.constraints.length; cIdx++) {
          var con = body.constraints[cIdx];
          if (con.broken) continue;
          var pa = nodes[con.a];
          var pb = nodes[con.b];
          var strain = con.lastStrain || 0;
          ctx.strokeStyle =
            strain > 0.14 ? '#f43f5e' : strain > 0.05 ? '#f59e0b' : '#22d3ee';
          ctx.lineWidth = con.kind === 'stretch' ? 1.6 : 0.8;
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
        }
        for (var ni = 0; ni < n; ni++) {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(nodes[ni].x - 2, nodes[ni].y - 2, 4, 4);
        }
      }
    }

    // Pop burst particles
    for (var ptIdx = 0; ptIdx < state.particles.length; ptIdx++) {
      var pt = state.particles[ptIdx];
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = clamp(pt.life / 36, 0, 1);
      ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
    }
    ctx.globalAlpha = 1;
  }

  function updateTelemetryUI() {
    if (!modalEl) return;
    var active = state.bodies.filter(function (b) { return !b.popped; });
    var totalTarget = 0;
    var totalCurrent = 0;
    var avgKpa = 0;
    for (var i = 0; i < active.length; i++) {
      totalTarget += active[i].targetArea;
      totalCurrent += active[i].currentArea;
      avgKpa += active[i].pressureKpa;
    }
    var areaPct = totalTarget > 0 ? Math.round((totalCurrent / totalTarget) * 100) : 0;
    var kpaVal = active.length > 0 ? (avgKpa / active.length).toFixed(1) : '0.0';

    var elBodies = modalEl.querySelector('#vsg-stat-bodies');
    var elArea = modalEl.querySelector('#vsg-stat-area');
    var elKpa = modalEl.querySelector('#vsg-stat-kpa');
    if (elBodies) elBodies.textContent = String(state.bodies.length);
    if (elArea) elArea.textContent = areaPct + '%';
    if (elKpa) elKpa.textContent = kpaVal + ' kPa';
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'vsg-modal';
    overlay.className = 'vsg-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Ideal-Gas Verlet Soft-Body Physics Engine');

    overlay.innerHTML =
      '<div class="vsg-dialog">' +
        '<header class="vsg-header">' +
          '<div>' +
            '<h2>Verlet Soft-Body Ideal-Gas Arena</h2>' +
            '<p class="vsg-subtitle">Shoelace Polygon Area + P = nRT/V Pressure Solver (Drag bodies to throw)</p>' +
          '</div>' +
          '<button type="button" class="vsg-close-btn" id="vsg-close-btn" aria-label="Close Physics Arena">Close</button>' +
        '</header>' +
        '<div class="vsg-body">' +
          '<aside class="vsg-controls">' +
            '<div class="vsg-group">' +
              '<label class="vsg-label">Spawn Soft Body</label>' +
              '<div class="vsg-btn-row">' +
                '<button type="button" class="vsg-btn" data-spawn="balloon">+ Balloon</button>' +
                '<button type="button" class="vsg-btn" data-spawn="tire">+ Tire</button>' +
                '<button type="button" class="vsg-btn" data-spawn="blob">+ Blob</button>' +
              '</div>' +
            '</div>' +
            '<div class="vsg-group">' +
              '<label class="vsg-label">Arena Layout</label>' +
              '<select id="vsg-arena-select" class="vsg-select">' +
                '<option value="funnel">Funnel Squeeze</option>' +
                '<option value="ramps">Angled Ramps</option>' +
                '<option value="open">Open Sandbox</option>' +
              '</select>' +
            '</div>' +
            '<div class="vsg-group">' +
              '<label class="vsg-label" for="vsg-pressure-slider">Gas Pressure nRT (<span id="vsg-pressure-val">1.15x</span>)</label>' +
              '<div class="vsg-pump-row">' +
                '<button type="button" class="vsg-btn vsg-pump-btn" id="vsg-pump-down">-</button>' +
                '<input id="vsg-pressure-slider" type="range" min="0.3" max="2.6" step="0.05" value="1.15">' +
                '<button type="button" class="vsg-btn vsg-pump-btn" id="vsg-pump-up">+</button>' +
              '</div>' +
            '</div>' +
            '<div class="vsg-group">' +
              '<label class="vsg-label" for="vsg-stiffness-slider">Membrane Stiffness (<span id="vsg-stiffness-val">0.72</span>)</label>' +
              '<input id="vsg-stiffness-slider" type="range" min="0.15" max="1.0" step="0.05" value="0.72">' +
            '</div>' +
            '<div class="vsg-group">' +
              '<label class="vsg-label" for="vsg-gravity-slider">Gravity (<span id="vsg-gravity-val">520</span>)</label>' +
              '<input id="vsg-gravity-slider" type="range" min="0" max="1100" step="20" value="520">' +
            '</div>' +
            '<div class="vsg-group vsg-toggles">' +
              '<label class="vsg-check"><input type="checkbox" id="vsg-xray-toggle"> Wireframe Stress X-Ray</label>' +
              '<label class="vsg-check"><input type="checkbox" id="vsg-pop-toggle" checked> Over-Inflation Pop Burst</label>' +
            '</div>' +
            '<div class="vsg-btn-row">' +
              '<button type="button" class="vsg-btn vsg-btn-accent" id="vsg-reset-btn">Reset Arena</button>' +
            '</div>' +
            '<div class="vsg-telemetry">' +
              '<div class="vsg-stat"><span>Bodies</span><strong id="vsg-stat-bodies">2</strong></div>' +
              '<div class="vsg-stat"><span>Area %</span><strong id="vsg-stat-area">100%</strong></div>' +
              '<div class="vsg-stat"><span>Pressure</span><strong id="vsg-stat-kpa">116.5 kPa</strong></div>' +
            '</div>' +
          '</aside>' +
          '<div class="vsg-stage-wrap">' +
            '<canvas id="vsg-canvas" width="780" height="480"></canvas>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;

    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    var canvas = overlay.querySelector('#vsg-canvas');
    var ctx = canvas.getContext('2d');

    overlay.querySelector('#vsg-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var spawnBtns = overlay.querySelectorAll('[data-spawn]');
    for (var i = 0; i < spawnBtns.length; i++) {
      spawnBtns[i].addEventListener('click', function () {
        if (state.bodies.length >= 10) state.bodies.shift();
        var preset = this.getAttribute('data-spawn');
        state.bodies.push(
          createSoftBody({
            preset: preset,
            x: state.width * (0.32 + Math.random() * 0.36),
            y: 78,
            pressureMultiplier: state.pressureMultiplier,
            stiffness: state.stiffness
          })
        );
      });
    }

    var pressureSlider = overlay.querySelector('#vsg-pressure-slider');
    var pressureVal = overlay.querySelector('#vsg-pressure-val');
    function applyPressure(val) {
      state.pressureMultiplier = clamp(val, 0.3, 2.6);
      pressureSlider.value = String(state.pressureMultiplier);
      pressureVal.textContent = state.pressureMultiplier.toFixed(2) + 'x';
      for (var j = 0; j < state.bodies.length; j++) {
        state.bodies[j].pressureMultiplier = state.pressureMultiplier;
      }
    }
    pressureSlider.addEventListener('input', function () {
      applyPressure(parseFloat(this.value));
    });
    overlay.querySelector('#vsg-pump-up').addEventListener('click', function () {
      applyPressure(state.pressureMultiplier + 0.15);
    });
    overlay.querySelector('#vsg-pump-down').addEventListener('click', function () {
      applyPressure(state.pressureMultiplier - 0.15);
    });

    var stiffnessSlider = overlay.querySelector('#vsg-stiffness-slider');
    var stiffnessVal = overlay.querySelector('#vsg-stiffness-val');
    stiffnessSlider.addEventListener('input', function () {
      state.stiffness = parseFloat(this.value);
      stiffnessVal.textContent = state.stiffness.toFixed(2);
      for (var j = 0; j < state.bodies.length; j++) {
        state.bodies[j].stiffness = state.stiffness;
      }
    });

    var gravitySlider = overlay.querySelector('#vsg-gravity-slider');
    var gravityVal = overlay.querySelector('#vsg-gravity-val');
    gravitySlider.addEventListener('input', function () {
      state.gravity = parseFloat(this.value);
      gravityVal.textContent = String(state.gravity);
    });

    overlay.querySelector('#vsg-arena-select').addEventListener('change', function () {
      resetArena(this.value);
    });
    overlay.querySelector('#vsg-xray-toggle').addEventListener('change', function () {
      state.wireframeXRay = this.checked;
    });
    overlay.querySelector('#vsg-pop-toggle').addEventListener('change', function () {
      state.popEnabled = this.checked;
    });
    overlay.querySelector('#vsg-reset-btn').addEventListener('click', function () {
      resetArena(state.arena);
    });

    // Mouse Grab-and-Throw
    function getCanvasCoords(ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
        y: ((ev.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.addEventListener('pointerdown', function (ev) {
      var pt = getCanvasCoords(ev);
      var bestNode = null;
      var bestDist = 42;
      for (var b = 0; b < state.bodies.length; b++) {
        var nodes = state.bodies[b].nodes;
        for (var n = 0; n < nodes.length; n++) {
          var d = hypot2(nodes[n].x - pt.x, nodes[n].y - pt.y);
          if (d < bestDist) {
            bestDist = d;
            bestNode = nodes[n];
          }
        }
      }
      if (bestNode) {
        state.dragInfo = {
          node: bestNode,
          targetX: pt.x,
          targetY: pt.y,
          prevX: pt.x,
          prevY: pt.y
        };
        canvas.setPointerCapture(ev.pointerId);
      }
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!state.dragInfo) return;
      var pt = getCanvasCoords(ev);
      state.dragInfo.targetX = pt.x;
      state.dragInfo.targetY = pt.y;
    });

    canvas.addEventListener('pointerup', function () {
      state.dragInfo = null;
    });

    function loop() {
      if (!modalEl || !modalEl.classList.contains('is-open')) return;
      if (!state.paused) {
        stepSimulation(1 / 60);
      }
      renderArena(ctx);
      updateTelemetryUI();
      animFrameId = window.requestAnimationFrame(loop);
    }

    overlay._startLoop = function () {
      if (animFrameId) window.cancelAnimationFrame(animFrameId);
      animFrameId = window.requestAnimationFrame(loop);
    };
  }

  function openModal() {
    var overlay = buildModalDOM();
    if (state.bodies.length === 0) resetArena('funnel');
    overlay.classList.add('is-open');
    if (overlay._startLoop) overlay._startLoop();
  }

  function closeModal() {
    if (animFrameId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('vsg-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'vsg-trigger-btn';
    btn.type = 'button';
    btn.className = 'vsg-nav-btn';
    btn.setAttribute('aria-label', 'Open Verlet Soft-Body Gas Physics Arena');
    btn.setAttribute('title', 'Verlet Soft-Body Gas Physics');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="8"></circle><path d="M8 12c1.5-2 6.5-2 8 0"></path>' +
      '</svg>';
    btn.addEventListener('click', openModal);
    navActions.prepend(btn);
  }

  var lifecycleState = 'IDLE';
  var lifecycleController = null;

  function init() {
    if (lifecycleState === 'INITIALIZED') {
      return { state: lifecycleState, alreadyInitialized: true };
    }
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      lifecycleController = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var opts = lifecycleController && lifecycleController.signal
        ? { signal: lifecycleController.signal }
        : false;
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectNavbarTrigger, opts);
      } else {
        injectNavbarTrigger();
      }
    }
    lifecycleState = 'INITIALIZED';
    return { state: lifecycleState, alreadyInitialized: false };
  }

  function destroy() {
    if (lifecycleState !== 'INITIALIZED') {
      return { state: lifecycleState };
    }
    if (lifecycleController) {
      lifecycleController.abort();
      lifecycleController = null;
    } else if (typeof document !== 'undefined') {
      document.removeEventListener('DOMContentLoaded', injectNavbarTrigger);
    }
    try { closeModal(); } catch (_) {}
    lifecycleState = 'DESTROYED';
    return { state: lifecycleState };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    init();
  }

  return {
    computeSignedPolygonArea: computeSignedPolygonArea,
    computePolygonArea: computePolygonArea,
    computePolygonCentroid: computePolygonCentroid,
    computeOutwardEdgeNormal: computeOutwardEdgeNormal,
    pointInPolygon: pointInPolygon,
    createSoftBody: createSoftBody,
    applyGasPressureForces: applyGasPressureForces,
    integrateVerletBody: integrateVerletBody,
    solveDistanceConstraints: solveDistanceConstraints,
    collideBodyWithBoundsAndObstacles: collideBodyWithBoundsAndObstacles,
    resolveSoftBodyPairCollision: resolveSoftBodyPairCollision,
    buildArenaObstacles: buildArenaObstacles,
    openModal: openModal,
    closeModal: closeModal,
    init: init,
    destroy: destroy,
    getLifecycleState: function () { return lifecycleState; }
  };
});
