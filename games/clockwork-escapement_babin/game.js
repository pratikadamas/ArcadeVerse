/**
 * Clockwork Escapement - Gear Ratio & Mainspring Pendulum Timing Puzzle
 * Involute gear physics, angular velocity ratio w2 = -w1 * (N1 / N2),
 * mechanical jam detection graph solver, and 12 horology chronometer stages.
 */

class GearTrainSolver {
  /**
   * Evaluates angular velocities and mechanical jam detection across meshed gear network
   */
  static solveGearTrain(gears, inputGearId = 0, inputOmega = 1.0) {
    // Reset velocities and jam flags
    gears.forEach(g => {
      g.omega = null;
      g.isJammed = false;
    });

    const inputGear = gears.find(g => g.id === inputGearId);
    if (!inputGear) return { isJammed: false, solvedGears: gears };

    inputGear.omega = inputOmega;
    const queue = [inputGear];
    let isSystemJammed = false;

    while (queue.length > 0) {
      const cur = queue.shift();

      // Find all gears meshing with cur
      for (const other of gears) {
        if (other.id === cur.id) continue;

        const dist = Math.hypot(other.x - cur.x, other.y - cur.y);
        const pitchDist = cur.radius + other.radius;

        // Meshing tolerance ~ 5px
        if (Math.abs(dist - pitchDist) <= 5.0) {
          // Expected velocity on other: w_other = -w_cur * (cur.teeth / other.teeth)
          const expectedOmega = -cur.omega * (cur.teeth / other.teeth);

          if (other.omega === null) {
            other.omega = expectedOmega;
            queue.push(other);
          } else {
            // Check direction / velocity conflict (Mechanical Jam!)
            if (Math.sign(other.omega) !== Math.sign(expectedOmega) || Math.abs(other.omega - expectedOmega) > 0.05) {
              cur.isJammed = true;
              other.isJammed = true;
              isSystemJammed = true;
            }
          }
        }
      }
    }

    if (isSystemJammed) {
      gears.forEach(g => g.omega = 0);
    }

    return { isJammed: isSystemJammed, solvedGears: gears };
  }
}

const CLOCKWORK_LEVELS = [
  { id: 1, name: 'Single Pair Reducer', inputTeeth: 8, targetRatio: -0.5, targetDir: 'CCW', pegDist: 60 },
  { id: 2, name: 'Speed Multiplier', inputTeeth: 24, targetRatio: -2.0, targetDir: 'CCW', pegDist: 60 },
  { id: 3, name: 'Idle Gear Inverter', inputTeeth: 12, targetRatio: 1.0, targetDir: 'CW', pegDist: 72 },
  { id: 4, name: 'Compound Reduction Train', inputTeeth: 8, targetRatio: 0.25, targetDir: 'CW', pegDist: 84 },
  { id: 5, name: 'Minute Hand 60:1 Train', inputTeeth: 8, targetRatio: -0.333, targetDir: 'CCW', pegDist: 96 },
  { id: 6, name: 'Mechanical Differential', inputTeeth: 16, targetRatio: -1.333, targetDir: 'CCW', pegDist: 100 },
  { id: 7, name: 'Grandfather Escapement', inputTeeth: 24, targetRatio: 0.5, targetDir: 'CW', pegDist: 108 },
  { id: 8, name: 'Astronomical Moonphase', inputTeeth: 12, targetRatio: -0.375, targetDir: 'CCW', pegDist: 110 },
  { id: 9, name: 'Tourbillon Regulator', inputTeeth: 16, targetRatio: 2.667, targetDir: 'CW', pegDist: 115 },
  { id: 10, name: 'Perpetual Calendar Train', inputTeeth: 8, targetRatio: -0.25, targetDir: 'CCW', pegDist: 120 },
  { id: 11, name: 'Dual Barrel Chronograph', inputTeeth: 24, targetRatio: 3.0, targetDir: 'CW', pegDist: 125 },
  { id: 12, name: 'Master Horology Clockwork', inputTeeth: 8, targetRatio: 4.0, targetDir: 'CW', pegDist: 130 }
];

class ClockworkEscapementGame {
  constructor(canvasWidth = 760, canvasHeight = 520) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.levelIndex = 0;

    this.gears = [];
    this.pegs = [];
    this.selectedTeeth = 16;
    this.isSpringReleased = false;
    this.isSolved = false;
    this.isJammed = false;

    this.initLevel(0);
  }

  initLevel(idx) {
    this.levelIndex = idx;
    const lvl = CLOCKWORK_LEVELS[idx];
    this.gears = [];
    this.pegs = [];
    this.isSpringReleased = false;
    this.isSolved = false;
    this.isJammed = false;

    // Mounting Peg layout (Input peg on left, Output dial peg on right)
    const inX = 140;
    const inY = 260;
    const outX = inX + lvl.pegDist * 3.5;
    const outY = 260;

    // Fixed input gear (id 0)
    const inRadius = lvl.inputTeeth * 3;
    this.gears.push({
      id: 0,
      x: inX,
      y: inY,
      teeth: lvl.inputTeeth,
      radius: inRadius,
      angle: 0,
      omega: 1.0,
      isInput: true,
      isOutput: false,
      isJammed: false
    });

    // Output dial gear
    const outRadius = 48; // 16 teeth base
    this.gears.push({
      id: 99,
      x: outX,
      y: outY,
      teeth: 16,
      radius: outRadius,
      angle: 0,
      omega: null,
      isInput: false,
      isOutput: true,
      isJammed: false
    });

    // Intermediate mounting plate pegs
    const midX = (inX + outX) / 2;
    this.pegs.push({ id: 1, x: inX + lvl.pegDist * 1.1, y: 190, occupied: false });
    this.pegs.push({ id: 2, x: inX + lvl.pegDist * 1.1, y: 330, occupied: false });
    this.pegs.push({ id: 3, x: inX + lvl.pegDist * 2.3, y: 190, occupied: false });
    this.pegs.push({ id: 4, x: inX + lvl.pegDist * 2.3, y: 330, occupied: false });
  }

  placeGearOnPeg(pegId, teeth) {
    const peg = this.pegs.find(p => p.id === pegId);
    if (!peg) return false;

    // Remove existing gear on peg if any
    this.gears = this.gears.filter(g => !(g.pegId === pegId));

    const radius = teeth * 3;
    const newGear = {
      id: 10 + pegId,
      pegId,
      x: peg.x,
      y: peg.y,
      teeth,
      radius,
      angle: 0,
      omega: null,
      isInput: false,
      isOutput: false,
      isJammed: false
    };

    this.gears.push(newGear);
    peg.occupied = true;
    this.evaluateTrain();
    return true;
  }

  evaluateTrain() {
    const res = GearTrainSolver.solveGearTrain(this.gears, 0, 1.0);
    this.isJammed = res.isJammed;

    const outGear = this.gears.find(g => g.isOutput);
    const lvl = CLOCKWORK_LEVELS[this.levelIndex];

    if (outGear && outGear.omega !== null && !this.isJammed) {
      const actualRatio = outGear.omega;
      const diff = Math.abs(actualRatio - lvl.targetRatio);
      this.isSolved = diff < 0.05;
    } else {
      this.isSolved = false;
    }
  }

  step(dt = 0.02) {
    if (this.isSpringReleased && !this.isJammed) {
      for (const g of this.gears) {
        if (g.omega !== null) {
          g.angle += g.omega * dt * 2.5;
        }
      }
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('clock-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new ClockworkEscapementGame(canvas.width, canvas.height);

    const levelBadge = document.getElementById('level-badge');
    const targetRatioVal = document.getElementById('target-ratio-val');
    const actualRatioVal = document.getElementById('actual-ratio-val');
    const statusVal = document.getElementById('status-val');

    const btnRelease = document.getElementById('btn-release');
    const btnReset = document.getElementById('btn-reset');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const btnPrev = document.getElementById('btn-prev-lvl');
    const btnNext = document.getElementById('btn-next-lvl');
    const gearCards = document.querySelectorAll('.gear-card');

    function updateHud() {
      const lvl = CLOCKWORK_LEVELS[game.levelIndex];
      if (levelBadge) levelBadge.textContent = `CHRONOMETER ${lvl.id} / ${CLOCKWORK_LEVELS.length} (${lvl.name})`;
      if (targetRatioVal) targetRatioVal.textContent = `${lvl.targetRatio.toFixed(3)} (${lvl.targetDir})`;

      const outGear = game.gears.find(g => g.isOutput);
      if (actualRatioVal) {
        if (outGear && outGear.omega !== null) {
          actualRatioVal.textContent = `${outGear.omega.toFixed(3)}`;
        } else {
          actualRatioVal.textContent = 'DISCONNECTED';
        }
      }

      if (statusVal) {
        if (game.isJammed) {
          statusVal.className = 'horology-val jammed';
          statusVal.textContent = 'GEAR TRAIN JAMMED';
        } else if (game.isSolved) {
          statusVal.className = 'horology-val matched';
          statusVal.textContent = 'ESCAPEMENT SYNCHRONIZED';
        } else if (game.isSpringReleased) {
          statusVal.className = 'horology-val pending';
          statusVal.textContent = 'RUNNING (RATIO MISMATCH)';
        } else {
          statusVal.className = 'horology-val pending';
          statusVal.textContent = 'STOPPED';
        }
      }
    }

    gearCards.forEach(card => {
      card.addEventListener('click', () => {
        gearCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        game.selectedTeeth = parseInt(card.dataset.teeth, 10);
      });
    });

    btnRelease?.addEventListener('click', () => {
      game.isSpringReleased = !game.isSpringReleased;
      btnRelease.textContent = game.isSpringReleased ? 'HALT ESCAPEMENT' : 'RELEASE SPRING (SPACE)';
      game.evaluateTrain();
      updateHud();
    });

    btnReset?.addEventListener('click', () => {
      game.initLevel(game.levelIndex);
      updateHud();
    });

    btnPrev?.addEventListener('click', () => {
      if (game.levelIndex > 0) {
        game.initLevel(game.levelIndex - 1);
        updateHud();
      }
    });

    btnNext?.addEventListener('click', () => {
      if (game.levelIndex < CLOCKWORK_LEVELS.length - 1) {
        game.initLevel(game.levelIndex + 1);
        updateHud();
      }
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    // Mount gear on peg click
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);

      for (const peg of game.pegs) {
        const d = Math.hypot(peg.x - x, peg.y - y);
        if (d < 30) {
          game.placeGearOnPeg(peg.id, game.selectedTeeth);
          updateHud();
          break;
        }
      }
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Brass mounting plate grid
      ctx.fillStyle = '#1c140a';
      ctx.fillRect(40, 40, canvas.width - 80, canvas.height - 80);
      ctx.strokeStyle = '#2e2113';
      ctx.lineWidth = 4;
      ctx.strokeRect(40, 40, canvas.width - 80, canvas.height - 80);

      // Draw Mounting Pegs
      for (const peg of game.pegs) {
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Draw Gears
      for (const g of game.gears) {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.angle);

        // Gear body
        let gearColor = '#d97706'; // Brass
        if (g.isInput) gearColor = '#ea580c'; // Copper input
        if (g.isOutput) gearColor = '#fbbf24'; // Gold dial
        if (g.isJammed) gearColor = '#ef4444'; // Red Jam

        ctx.fillStyle = gearColor;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;

        // Draw Involute Teeth
        const teeth = g.teeth;
        ctx.beginPath();
        for (let i = 0; i < teeth; i++) {
          const a1 = (i / teeth) * Math.PI * 2;
          const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
          const r1 = g.radius + 6;
          const r2 = g.radius - 4;

          ctx.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
          ctx.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Center hub & spokes
        ctx.fillStyle = '#0f0b07';
        ctx.beginPath();
        ctx.arc(0, 0, g.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    function loop() {
      game.step(0.02);
      draw();
      updateHud();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GearTrainSolver, ClockworkEscapementGame, CLOCKWORK_LEVELS };
}


/* Dynamic prefers-reduced-motion Observer & Shake/Flash Governor (#4670: Clockwork Escapement) */
(function initMotionSafety_4670() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_reduced_motion_4670";
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  let override = null;
  let lastFlashAt = 0;
  let btn = null;
  let destroyed = false;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "true") override = true;
    else if (saved === "false") override = false;
  } catch (_) {}

  function isReduced() { return override !== null ? override : Boolean(mq && mq.matches); }
  function apply() {
    const r = isReduced();
    document.documentElement.classList.toggle("av-reduced-motion", r);
    if (btn) {
      btn.setAttribute("aria-pressed", r ? "true" : "false");
      btn.textContent = r ? "Motion: Reduced" : "Motion: Full";
    }
  }
  function capShake(amp, dur) {
    if (isReduced()) return { amplitude: 0, durationMs: 0 };
    return { amplitude: Math.min(Math.max(0, Number(amp || 0)), 12), durationMs: Math.min(Math.max(0, Number(dur || 0)), 450) };
  }
  function allowFlash() {
    if (isReduced()) return false;
    const now = Date.now();
    if (now - lastFlashAt < 334) return false;
    lastFlashAt = now;
    return true;
  }
  function toggle() {
    override = !isReduced();
    try { window.localStorage.setItem(STORAGE_KEY, override ? "true" : "false"); } catch (_) {}
    apply();
  }
  function onMessage(e) { if (e && e.data && e.data.type === "ARCADEVERSE_TEARDOWN") teardown(); }
  function teardown() {
    destroyed = true;
    if (mq && typeof mq.removeEventListener === "function") mq.removeEventListener("change", apply);
    window.removeEventListener("message", onMessage);
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
  }
  function init() {
    if (destroyed) return;
    if (!document.getElementById("av-motion-btn-4670")) {
      btn = document.createElement("button");
      btn.id = "av-motion-btn-4670";
      btn.type = "button";
      btn.className = "av-motion-toggle-btn";
      btn.setAttribute("aria-label", "Toggle reduced motion for Clockwork Escapement");
      btn.addEventListener("click", toggle);
      document.body.appendChild(btn);
      apply();
    }
    if (mq && typeof mq.addEventListener === "function") mq.addEventListener("change", apply);
    window.addEventListener("message", onMessage);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  window.__avMotionGovernor_4670 = { isReduced, capShake, allowFlash, toggle, teardown };
})();
