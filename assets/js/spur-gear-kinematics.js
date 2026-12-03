/**
 * ArcadeVerse - Meshing Spur Gear-Train Angular Velocity and Jam-Lock Kinematics Sandbox
 * Architectural Implementation for Issue #1813
 *
 * - Procedural involute/trapezoidal-profile Spur Gear generator parameterized by
 *   Tooth Count (Z = 8..48) and fixed Module Pitch (m = 4.5): R_pitch = m * Z / 2.
 * - Phase-offset angular alignment ensuring zero tooth overlap or slippage.
 * - Graph-based Kinematic Propagation & Jam-Lock Solver supporting external meshing
 *   and coaxial compound shaft stacking:
 *   omega_B = -omega_A * (Z_A / Z_B), torque_B = -torque_A * (Z_B / Z_A).
 * - Detects odd-loop mechanical jam locks and incompatible ratio conflicts, halting
 *   jammed loops with visual red flash warnings.
 * - 4 built-in Mechanical Ratio Challenges.
 * - 100% Pure Vanilla JS/2D Canvas; zero external packages, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSpurGearKinematics = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_MODULE_PITCH = 4.5;
  var MIN_TEETH = 8;
  var MAX_TEETH = 48;

  function computePitchRadius(teeth, modulePitch) {
    var m = Number(modulePitch) || DEFAULT_MODULE_PITCH;
    var z = Math.max(MIN_TEETH, Math.min(MAX_TEETH, Math.round(Number(teeth) || 12)));
    return (m * z) / 2;
  }

  function computeMeshDistance(teethA, teethB, modulePitch) {
    return computePitchRadius(teethA, modulePitch) + computePitchRadius(teethB, modulePitch);
  }

  /**
   * Computes exact phase offset for gear B meshing with gear A at contact angle alpha.
   */
  function computeMeshPhaseOffset(gearA, gearB) {
    var alpha = Math.atan2(gearB.y - gearA.y, gearB.x - gearA.x);
    return alpha + Math.PI + (Math.PI / gearB.teeth) - (gearA.teeth / gearB.teeth) * (gearA.angle - alpha);
  }

  /**
   * Builds implicit mesh edges between gears whose center-to-center distance
   * matches R_pitch_A + R_pitch_B within tolerance, plus explicit coaxial edges.
   */
  function detectMeshEdges(gears, coaxialPairs, modulePitch, tol) {
    var m = Number(modulePitch) || DEFAULT_MODULE_PITCH;
    var eps = tol || 3.5;
    var edges = [];

    for (var i = 0; i < gears.length; i++) {
      for (var j = i + 1; j < gears.length; j++) {
        var a = gears[i];
        var b = gears[j];
        var dist = Math.hypot(b.x - a.x, b.y - a.y);
        var expected = computeMeshDistance(a.teeth, b.teeth, m);
        if (Math.abs(dist - expected) <= eps) {
          edges.push({ type: 'mesh', a: a.id, b: b.id });
        }
      }
    }

    if (Array.isArray(coaxialPairs)) {
      for (var c = 0; c < coaxialPairs.length; c++) {
        edges.push({ type: 'coaxial', a: coaxialPairs[c][0], b: coaxialPairs[c][1] });
      }
    }

    return edges;
  }

  /**
   * Graph-based BFS Kinematic Propagation & Jam-Lock Solver.
   * Propagates angular velocity (RPM/rad) and torque across meshing & coaxial edges.
   * Detects odd-cycle mechanical jam locks or incompatible ratio conflicts.
   *
   * @param {Array<Object>} gears - [{ id, teeth, isMotor, motorRpm, motorTorque }]
   * @param {Array<Object>} edges - [{ type: 'mesh'|'coaxial', a, b }]
   * @returns {Object} { omegaById, torqueById, jammed, jammedGearIds, reason }
   */
  function solveGearTrain(gears, edges) {
    var gearMap = new Map();
    var adj = new Map();
    var omegaById = {};
    var torqueById = {};

    for (var i = 0; i < gears.length; i++) {
      var g = gears[i];
      gearMap.set(g.id, g);
      adj.set(g.id, []);
      omegaById[g.id] = 0;
      torqueById[g.id] = 0;
    }

    for (var e = 0; e < edges.length; e++) {
      var edge = edges[e];
      if (adj.has(edge.a) && adj.has(edge.b)) {
        adj.get(edge.a).push({ to: edge.b, type: edge.type });
        adj.get(edge.b).push({ to: edge.a, type: edge.type });
      }
    }

    var visited = new Set();
    var queue = [];

    for (var m = 0; m < gears.length; m++) {
      if (gears[m].isMotor) {
        var mg = gears[m];
        omegaById[mg.id] = Number(mg.motorRpm) || 0;
        torqueById[mg.id] = Number(mg.motorTorque) || 10;
        visited.add(mg.id);
        queue.push(mg.id);
      }
    }

    var jammed = false;
    var jammedGearIds = new Set();
    var reason = '';
    var head = 0;

    while (head < queue.length) {
      var curId = queue[head++];
      var curGear = gearMap.get(curId);
      var neighbors = adj.get(curId) || [];

      for (var n = 0; n < neighbors.length; n++) {
        var nb = neighbors[n];
        var nextGear = gearMap.get(nb.to);
        if (!curGear || !nextGear) continue;

        var expectedOmega;
        var expectedTorque;
        if (nb.type === 'coaxial') {
          expectedOmega = omegaById[curId];
          expectedTorque = torqueById[curId];
        } else {
          // External spur gear mesh reverses rotation and scales by tooth ratio
          expectedOmega = -omegaById[curId] * (curGear.teeth / nextGear.teeth);
          expectedTorque = -torqueById[curId] * (nextGear.teeth / curGear.teeth);
        }

        if (!visited.has(nb.to)) {
          visited.add(nb.to);
          omegaById[nb.to] = expectedOmega;
          torqueById[nb.to] = expectedTorque;
          queue.push(nb.to);
        } else {
          // Conflict check (Odd-cycle jam lock or incompatible ratio loop)
          if (Math.abs(omegaById[nb.to] - expectedOmega) > 1e-3) {
            jammed = true;
            jammedGearIds.add(curId);
            jammedGearIds.add(nb.to);
            reason = nb.type === 'coaxial'
              ? 'Incompatible coaxial shaft ratio conflict!'
              : 'Odd-cycle mechanical jam lock detected!';
          }
        }
      }
    }

    if (jammed) {
      // Halt jammed train rotation cleanly
      for (var k = 0; k < gears.length; k++) {
        omegaById[gears[k].id] = 0;
      }
    }

    return {
      omegaById: omegaById,
      torqueById: torqueById,
      jammed: jammed,
      jammedGearIds: Array.from(jammedGearIds),
      reason: reason
    };
  }

  // =========================================================================
  // Built-in Mechanical Ratio Challenges
  // =========================================================================

  var CHALLENGES = {
    'reduction-3-1': {
      title: 'Challenge 1: 3:1 Speed Reduction',
      description: 'Build a gear train where the output gear spins at 1/3 the motor RPM (e.g. 20 RPM from a 60 RPM driver).',
      targetRatio: 3,
      setup: function () {
        var g1 = { id: 'G1', x: 220, y: 240, teeth: 12, angle: 0, isMotor: true, motorRpm: 60, motorTorque: 10 };
        var d12 = computeMeshDistance(12, 36, DEFAULT_MODULE_PITCH);
        var g2 = { id: 'G2', x: 220 + d12, y: 240, teeth: 36, angle: 0, isMotor: false };
        g2.angle = computeMeshPhaseOffset(g1, g2);
        return { gears: [g1, g2], coaxialPairs: [] };
      }
    },
    'compound-12-1': {
      title: 'Challenge 2: 12:1 Compound Reduction',
      description: 'Combine two stages via a coaxial compound shaft (12->36 coaxial with 10->40) for an exact 12:1 reduction.',
      targetRatio: 12,
      setup: function () {
        var g1 = { id: 'G1', x: 160, y: 240, teeth: 12, angle: 0, isMotor: true, motorRpm: 120, motorTorque: 10 };
        var d12 = computeMeshDistance(12, 36, DEFAULT_MODULE_PITCH);
        var g2 = { id: 'G2', x: 160 + d12, y: 240, teeth: 36, angle: 0, isMotor: false };
        g2.angle = computeMeshPhaseOffset(g1, g2);
        var g3 = { id: 'G3', x: g2.x, y: 240, teeth: 10, angle: 0, isMotor: false };
        var d34 = computeMeshDistance(10, 40, DEFAULT_MODULE_PITCH);
        var g4 = { id: 'G4', x: g3.x + d34, y: 240, teeth: 40, angle: 0, isMotor: false };
        g4.angle = computeMeshPhaseOffset(g3, g4);
        return { gears: [g1, g2, g3, g4], coaxialPairs: [['G2', 'G3']] };
      }
    },
    'odd-cycle-jam': {
      title: 'Challenge 3: Odd-Cycle Jam-Lock Demo',
      description: 'Three mutually meshing gears form an odd cycle that locks kinematically. Remove or adjust a gear to free the train.',
      targetRatio: 1,
      setup: function () {
        var z = 16;
        var d = computeMeshDistance(z, z, DEFAULT_MODULE_PITCH);
        var g1 = { id: 'G1', x: 280, y: 200, teeth: z, angle: 0, isMotor: true, motorRpm: 60, motorTorque: 10 };
        var g2 = { id: 'G2', x: 280 + d, y: 200, teeth: z, angle: 0, isMotor: false };
        var g3 = { id: 'G3', x: 280 + d / 2, y: 200 + d * Math.sin(Math.PI / 3), teeth: z, angle: 0, isMotor: false };
        return { gears: [g1, g2, g3], coaxialPairs: [] };
      }
    },
    'overdrive-1-4': {
      title: 'Challenge 4: 1:4 High-Speed Overdrive',
      description: 'Drive a small 10-tooth pinion from a 40-tooth bull gear to achieve 4x output speed.',
      targetRatio: 0.25,
      setup: function () {
        var g1 = { id: 'G1', x: 230, y: 240, teeth: 40, angle: 0, isMotor: true, motorRpm: 30, motorTorque: 20 };
        var d12 = computeMeshDistance(40, 10, DEFAULT_MODULE_PITCH);
        var g2 = { id: 'G2', x: 230 + d12, y: 240, teeth: 10, angle: 0, isMotor: false };
        g2.angle = computeMeshPhaseOffset(g1, g2);
        return { gears: [g1, g2], coaxialPairs: [] };
      }
    }
  };

  // =========================================================================
  // 2D Canvas Spur Gear Renderer & Interactive Workshop Modal
  // =========================================================================

  var sandboxState = {
    gears: [],
    coaxialPairs: [],
    selectedTeeth: 16,
    motorRpm: 60,
    coaxialMode: false,
    coaxialFirstId: null,
    challengeId: 'compound-12-1',
    solution: null,
    animFrameId: null,
    lastFrameTime: 0
  };

  function drawSpurGear(ctx, gear, isJammed, isCoaxialPending) {
    var rPitch = computePitchRadius(gear.teeth, DEFAULT_MODULE_PITCH);
    var addendum = DEFAULT_MODULE_PITCH * 0.85;
    var dedendum = DEFAULT_MODULE_PITCH * 1.05;
    var rOuter = rPitch + addendum;
    var rRoot = Math.max(8, rPitch - dedendum);
    var teeth = gear.teeth;
    var step = (Math.PI * 2) / teeth;

    ctx.save();
    ctx.translate(gear.x, gear.y);
    ctx.rotate(gear.angle);

    ctx.beginPath();
    for (var i = 0; i < teeth; i++) {
      var a0 = i * step;
      var a1 = a0 + step * 0.18;
      var a2 = a0 + step * 0.32;
      var a3 = a0 + step * 0.56;
      var a4 = a0 + step * 0.70;

      if (i === 0) ctx.moveTo(Math.cos(a0) * rRoot, Math.sin(a0) * rRoot);
      else ctx.lineTo(Math.cos(a0) * rRoot, Math.sin(a0) * rRoot);

      ctx.lineTo(Math.cos(a1) * rRoot, Math.sin(a1) * rRoot);
      ctx.lineTo(Math.cos(a2) * rOuter, Math.sin(a2) * rOuter);
      ctx.lineTo(Math.cos(a3) * rOuter, Math.sin(a3) * rOuter);
      ctx.lineTo(Math.cos(a4) * rRoot, Math.sin(a4) * rRoot);
    }
    ctx.closePath();

    if (isJammed) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.strokeStyle = '#f43f5e';
    } else if (gear.isMotor) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.strokeStyle = '#fbbf24';
    } else if (isCoaxialPending) {
      ctx.fillStyle = 'rgba(168, 85, 247, 0.25)';
      ctx.strokeStyle = '#c084fc';
    } else {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = '#38bdf8';
    }

    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();

    // Pitch circle dashed guide
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.arc(0, 0, rPitch, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Hub bore + rotation marker spoke
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(rRoot * 0.72, 0);
    ctx.stroke();

    ctx.restore();

    // Static label
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(gear.id + ' (Z=' + gear.teeth + ')', gear.x, gear.y - rOuter - 8);
  }

  function recomputeKinematics() {
    var edges = detectMeshEdges(sandboxState.gears, sandboxState.coaxialPairs, DEFAULT_MODULE_PITCH);
    sandboxState.solution = solveGearTrain(sandboxState.gears, edges);
    updateTelemetryUI();
  }

  function updateTelemetryUI() {
    if (typeof document === 'undefined' || !sandboxState.solution) return;
    var sol = sandboxState.solution;

    var jamEl = document.getElementById('sgk-jam-banner');
    if (jamEl) {
      jamEl.classList.toggle('is-visible', sol.jammed);
      jamEl.textContent = sol.jammed ? sol.reason : '';
    }

    var tbody = document.getElementById('sgk-readout-tbody');
    if (tbody) {
      tbody.innerHTML = sandboxState.gears.map(function (g) {
        var rpm = sol.omegaById[g.id] || 0;
        var tq = sol.torqueById[g.id] || 0;
        return '<tr><td>' + g.id + '</td><td>' + g.teeth + '</td><td>' + rpm.toFixed(1) + '</td><td>' + tq.toFixed(1) + '</td></tr>';
      }).join('');
    }
  }

  function loadChallenge(id) {
    var ch = CHALLENGES[id] || CHALLENGES['compound-12-1'];
    sandboxState.challengeId = id;
    var data = ch.setup();
    sandboxState.gears = data.gears;
    sandboxState.coaxialPairs = data.coaxialPairs;
    sandboxState.coaxialFirstId = null;

    var descEl = document.getElementById('sgk-challenge-banner');
    if (descEl) {
      descEl.textContent = ch.description;
    }
    recomputeKinematics();
  }

  function animationLoop(now) {
    if (!sandboxState.lastFrameTime) sandboxState.lastFrameTime = now;
    var dt = Math.min(0.05, (now - sandboxState.lastFrameTime) / 1000);
    sandboxState.lastFrameTime = now;

    var canvas = document.getElementById('sgk-canvas');
    if (canvas && sandboxState.solution) {
      var sol = sandboxState.solution;
      for (var i = 0; i < sandboxState.gears.length; i++) {
        var g = sandboxState.gears[i];
        var rpm = sol.omegaById[g.id] || 0;
        var radPerSec = (rpm * Math.PI * 2) / 60;
        g.angle += radPerSec * dt;
      }

      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw coaxial shaft links
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 3;
      sandboxState.coaxialPairs.forEach(function (pair) {
        var ga = sandboxState.gears.find(function (x) { return x.id === pair[0]; });
        var gb = sandboxState.gears.find(function (x) { return x.id === pair[1]; });
        if (ga && gb) {
          ctx.beginPath();
          ctx.moveTo(ga.x, ga.y);
          ctx.lineTo(gb.x, gb.y);
          ctx.stroke();
        }
      });

      var jammedSet = new Set(sol.jammedGearIds || []);
      for (var k = 0; k < sandboxState.gears.length; k++) {
        var gear = sandboxState.gears[k];
        drawSpurGear(ctx, gear, jammedSet.has(gear.id), sandboxState.coaxialFirstId === gear.id);
      }
    }

    sandboxState.animFrameId = requestAnimationFrame(animationLoop);
  }

  function ensureModal() {
    if (typeof document === 'undefined') return null;
    var existing = document.getElementById('sgk-sandbox-modal');
    if (existing) return existing;

    var html = '' +
      '<div class="sgk-modal-overlay" id="sgk-sandbox-modal" role="dialog" aria-modal="true" aria-labelledby="sgk-modal-title" aria-hidden="true">' +
      '  <div class="sgk-modal-card">' +
      '    <div class="sgk-header">' +
      '      <div class="sgk-title-wrap">' +
      '        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>' +
      '        <h3 class="sgk-title" id="sgk-modal-title">Spur Gear-Train Kinematics &amp; Jam-Lock Sandbox</h3>' +
      '      </div>' +
      '      <button type="button" class="sgk-close-btn" id="sgk-close-btn" aria-label="Close Gear Sandbox">' +
      '        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
      '      </button>' +
      '    </div>' +
      '    <div class="sgk-workspace">' +
      '      <div class="sgk-sidebar">' +
      '        <div class="sgk-field">' +
      '          <label class="sgk-label" for="sgk-challenge-select">Mechanical Challenge</label>' +
      '          <select class="sgk-select" id="sgk-challenge-select">' +
      '            <option value="reduction-3-1">1. 3:1 Speed Reduction</option>' +
      '            <option value="compound-12-1" selected>2. 12:1 Compound Reduction</option>' +
      '            <option value="odd-cycle-jam">3. Odd-Cycle Jam-Lock Demo</option>' +
      '            <option value="overdrive-1-4">4. 1:4 High-Speed Overdrive</option>' +
      '          </select>' +
      '        </div>' +
      '        <div class="sgk-challenge-banner" id="sgk-challenge-banner"></div>' +
      '        <div class="sgk-jam-banner" id="sgk-jam-banner" role="alert"></div>' +
      '        <div class="sgk-field">' +
      '          <label class="sgk-label" for="sgk-teeth-range"><span>New Gear Teeth (Z)</span><span id="sgk-teeth-val">16</span></label>' +
      '          <input type="range" class="sgk-range" id="sgk-teeth-range" min="8" max="48" value="16">' +
      '        </div>' +
      '        <div class="sgk-btn-row">' +
      '          <button type="button" class="sgk-btn" id="sgk-reverse-btn">Reverse Motor</button>' +
      '          <button type="button" class="sgk-btn" id="sgk-coaxial-btn">Coaxial Weld</button>' +
      '          <button type="button" class="sgk-btn" id="sgk-pop-btn">Remove Last</button>' +
      '          <button type="button" class="sgk-btn" id="sgk-reset-btn">Reset Train</button>' +
      '        </div>' +
      '        <table class="sgk-readout-table" aria-label="Gear Velocity and Torque Readout">' +
      '          <thead><tr><th>ID</th><th>Z</th><th>RPM</th><th>Torque</th></tr></thead>' +
      '          <tbody id="sgk-readout-tbody"></tbody>' +
      '        </table>' +
      '      </div>' +
      '      <div class="sgk-canvas-stage">' +
      '        <canvas class="sgk-canvas" id="sgk-canvas" width="680" height="480"></canvas>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    document.body.appendChild(wrap.firstElementChild);

    var modal = document.getElementById('sgk-sandbox-modal');
    document.getElementById('sgk-close-btn').addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });

    document.getElementById('sgk-challenge-select').addEventListener('change', function (e) {
      loadChallenge(e.target.value);
    });
    document.getElementById('sgk-teeth-range').addEventListener('input', function (e) {
      sandboxState.selectedTeeth = parseInt(e.target.value, 10) || 16;
      document.getElementById('sgk-teeth-val').textContent = String(sandboxState.selectedTeeth);
    });
    document.getElementById('sgk-reverse-btn').addEventListener('click', function () {
      sandboxState.gears.forEach(function (g) {
        if (g.isMotor) g.motorRpm = -g.motorRpm;
      });
      recomputeKinematics();
    });
    var coaxBtn = document.getElementById('sgk-coaxial-btn');
    coaxBtn.addEventListener('click', function () {
      sandboxState.coaxialMode = !sandboxState.coaxialMode;
      sandboxState.coaxialFirstId = null;
      coaxBtn.classList.toggle('is-active', sandboxState.coaxialMode);
    });
    document.getElementById('sgk-pop-btn').addEventListener('click', function () {
      if (sandboxState.gears.length > 1) {
        var popped = sandboxState.gears.pop();
        sandboxState.coaxialPairs = sandboxState.coaxialPairs.filter(function (p) {
          return p[0] !== popped.id && p[1] !== popped.id;
        });
        recomputeKinematics();
      }
    });
    document.getElementById('sgk-reset-btn').addEventListener('click', function () {
      loadChallenge(sandboxState.challengeId);
    });

    // Click canvas to snap new meshing gear or weld coaxial shaft
    var canvas = document.getElementById('sgk-canvas');
    canvas.addEventListener('click', function (e) {
      var rect = canvas.getBoundingClientRect();
      var x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      var y = ((e.clientY - rect.top) / rect.height) * canvas.height;

      if (sandboxState.coaxialMode) {
        var hit = sandboxState.gears.find(function (g) {
          return Math.hypot(g.x - x, g.y - y) <= computePitchRadius(g.teeth, DEFAULT_MODULE_PITCH) + 6;
        });
        if (hit) {
          if (!sandboxState.coaxialFirstId) {
            sandboxState.coaxialFirstId = hit.id;
          } else if (sandboxState.coaxialFirstId !== hit.id) {
            sandboxState.coaxialPairs.push([sandboxState.coaxialFirstId, hit.id]);
            sandboxState.coaxialFirstId = null;
            sandboxState.coaxialMode = false;
            coaxBtn.classList.remove('is-active');
            recomputeKinematics();
          }
        }
        return;
      }

      // Snap new gear to nearest existing gear at exact pitch distance
      var nearest = null;
      var bestDist = Infinity;
      for (var i = 0; i < sandboxState.gears.length; i++) {
        var d = Math.hypot(sandboxState.gears[i].x - x, sandboxState.gears[i].y - y);
        if (d < bestDist) {
          bestDist = d;
          nearest = sandboxState.gears[i];
        }
      }

      var newId = 'G' + (sandboxState.gears.length + 1);
      var newGear = { id: newId, x: x, y: y, teeth: sandboxState.selectedTeeth, angle: 0, isMotor: false };
      if (nearest) {
        var angleToClick = Math.atan2(y - nearest.y, x - nearest.x);
        var meshDist = computeMeshDistance(nearest.teeth, newGear.teeth, DEFAULT_MODULE_PITCH);
        newGear.x = nearest.x + Math.cos(angleToClick) * meshDist;
        newGear.y = nearest.y + Math.sin(angleToClick) * meshDist;
        newGear.angle = computeMeshPhaseOffset(nearest, newGear);
      }
      sandboxState.gears.push(newGear);
      recomputeKinematics();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        closeModal();
      }
    });

    return modal;
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    var modal = ensureModal();
    if (!modal) return;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    loadChallenge(sandboxState.challengeId);
    if (!sandboxState.animFrameId && typeof requestAnimationFrame === 'function') {
      sandboxState.lastFrameTime = 0;
      sandboxState.animFrameId = requestAnimationFrame(animationLoop);
    }
  }

  function closeModal() {
    if (typeof document === 'undefined') return;
    var modal = document.getElementById('sgk-sandbox-modal');
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
    if (sandboxState.animFrameId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(sandboxState.animFrameId);
      sandboxState.animFrameId = null;
    }
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('spur-gear-trigger-btn')) return;

    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'spur-gear-trigger-btn';
    btn.type = 'button';
    btn.className = 'sgk-nav-btn';
    btn.setAttribute('aria-label', 'Open Spur Gear Kinematics Sandbox');
    btn.setAttribute('title', 'Spur Gear Kinematics Sandbox');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' +
      '</svg>';

    btn.addEventListener('click', openModal);
    navActions.prepend(btn);
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectNavbarTrigger);
    } else {
      injectNavbarTrigger();
    }
  }

  return {
    DEFAULT_MODULE_PITCH: DEFAULT_MODULE_PITCH,
    CHALLENGES: CHALLENGES,
    computePitchRadius: computePitchRadius,
    computeMeshDistance: computeMeshDistance,
    computeMeshPhaseOffset: computeMeshPhaseOffset,
    detectMeshEdges: detectMeshEdges,
    solveGearTrain: solveGearTrain,
    openModal: openModal,
    closeModal: closeModal
  };
});
