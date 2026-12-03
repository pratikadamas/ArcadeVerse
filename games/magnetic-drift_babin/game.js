/**
 * Magnetic Drift - Polarity-Switching Orbital Slingshot Racer
 * Continuous inverse-square magnetic force physics with visual field-line arcs,
 * drift trail particles, 6 multi-lap circuits, checkpoints, and lap timers.
 */

class MagneticForcePhysics {
  /**
   * Computes inverse-square magnetic force vector acting on craft from a charged pylon
   * Opposite polarities attract (force toward pylon), Same polarities repel (force away from pylon)
   */
  static computeForce(craftPos, craftPolarity, pylon) {
    const dx = pylon.x - craftPos.x;
    const dy = pylon.y - craftPos.y;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq);

    // Minimum distance clamp to avoid numerical blow-ups
    const effectiveDist = Math.max(25, dist);
    if (dist > pylon.radiusRange) {
      return { fx: 0, fy: 0, dist };
    }

    // Force magnitude F = (k * q1 * q2) / r^2
    const baseK = 85000;
    const isAttraction = craftPolarity !== pylon.polarity;
    const sign = isAttraction ? 1 : -1;
    const magnitude = (sign * baseK) / (effectiveDist * effectiveDist);

    return {
      fx: (dx / effectiveDist) * magnitude,
      fy: (dy / effectiveDist) * magnitude,
      dist,
      isAttraction
    };
  }
}

const MAGNETIC_CIRCUITS = [
  {
    id: 1,
    name: 'Neon Oval',
    lapsRequired: 3,
    start: { x: 400, y: 460, angle: 0 },
    pylons: [
      { id: 1, x: 200, y: 270, polarity: 'NORTH', radiusRange: 220 },
      { id: 2, x: 600, y: 270, polarity: 'SOUTH', radiusRange: 220 }
    ],
    checkpoints: [
      { x: 400, y: 460, w: 20, h: 80, isFinish: true },
      { x: 700, y: 270, w: 80, h: 20, isFinish: false },
      { x: 400, y: 80, w: 20, h: 80, isFinish: false },
      { x: 100, y: 270, w: 80, h: 20, isFinish: false }
    ]
  },
  {
    id: 2,
    name: 'Twin Helix Chicane',
    lapsRequired: 3,
    start: { x: 400, y: 480, angle: 0 },
    pylons: [
      { id: 1, x: 250, y: 340, polarity: 'SOUTH', radiusRange: 200 },
      { id: 2, x: 550, y: 340, polarity: 'NORTH', radiusRange: 200 },
      { id: 3, x: 400, y: 160, polarity: 'NORTH', radiusRange: 200 }
    ],
    checkpoints: [
      { x: 400, y: 480, w: 20, h: 80, isFinish: true },
      { x: 680, y: 300, w: 80, h: 20, isFinish: false },
      { x: 400, y: 70, w: 20, h: 80, isFinish: false },
      { x: 120, y: 300, w: 80, h: 20, isFinish: false }
    ]
  },
  {
    id: 3,
    name: 'Quantum Quad Core',
    lapsRequired: 3,
    start: { x: 400, y: 490, angle: 0 },
    pylons: [
      { id: 1, x: 220, y: 180, polarity: 'NORTH', radiusRange: 190 },
      { id: 2, x: 580, y: 180, polarity: 'SOUTH', radiusRange: 190 },
      { id: 3, x: 580, y: 360, polarity: 'NORTH', radiusRange: 190 },
      { id: 4, x: 220, y: 360, polarity: 'SOUTH', radiusRange: 190 }
    ],
    checkpoints: [
      { x: 400, y: 490, w: 20, h: 70, isFinish: true },
      { x: 710, y: 270, w: 70, h: 20, isFinish: false },
      { x: 400, y: 50, w: 20, h: 70, isFinish: false },
      { x: 90, y: 270, w: 70, h: 20, isFinish: false }
    ]
  },
  {
    id: 4,
    name: 'Infinity Driftway',
    lapsRequired: 3,
    start: { x: 400, y: 270, angle: -Math.PI / 4 },
    pylons: [
      { id: 1, x: 240, y: 270, polarity: 'NORTH', radiusRange: 210 },
      { id: 2, x: 560, y: 270, polarity: 'SOUTH', radiusRange: 210 }
    ],
    checkpoints: [
      { x: 400, y: 270, w: 60, h: 60, isFinish: true },
      { x: 240, y: 100, w: 60, h: 20, isFinish: false },
      { x: 560, y: 440, w: 60, h: 20, isFinish: false }
    ]
  },
  {
    id: 5,
    name: 'Apex Tri-Pylon Spire',
    lapsRequired: 3,
    start: { x: 400, y: 500, angle: 0 },
    pylons: [
      { id: 1, x: 400, y: 130, polarity: 'NORTH', radiusRange: 220 },
      { id: 2, x: 180, y: 380, polarity: 'SOUTH', radiusRange: 220 },
      { id: 3, x: 620, y: 380, polarity: 'NORTH', radiusRange: 220 }
    ],
    checkpoints: [
      { x: 400, y: 500, w: 20, h: 70, isFinish: true },
      { x: 700, y: 300, w: 70, h: 20, isFinish: false },
      { x: 300, y: 70, w: 20, h: 70, isFinish: false }
    ]
  },
  {
    id: 6,
    name: 'Superconductor Coliseum',
    lapsRequired: 3,
    start: { x: 400, y: 510, angle: 0 },
    pylons: [
      { id: 1, x: 400, y: 270, polarity: 'SOUTH', radiusRange: 260 },
      { id: 2, x: 180, y: 180, polarity: 'NORTH', radiusRange: 180 },
      { id: 3, x: 620, y: 180, polarity: 'NORTH', radiusRange: 180 },
      { id: 4, x: 180, y: 380, polarity: 'NORTH', radiusRange: 180 },
      { id: 5, x: 620, y: 380, polarity: 'NORTH', radiusRange: 180 }
    ],
    checkpoints: [
      { x: 400, y: 510, w: 20, h: 70, isFinish: true },
      { x: 720, y: 270, w: 70, h: 20, isFinish: false },
      { x: 400, y: 40, w: 20, h: 70, isFinish: false },
      { x: 80, y: 270, w: 70, h: 20, isFinish: false }
    ]
  }
];

class MagneticDriftGame {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.circuitIndex = 0;

    // Ship state
    this.ship = {
      x: 400,
      y: 460,
      vx: 0,
      vy: 0,
      angle: 0,
      polarity: 'NORTH', // 'NORTH' (+) or 'SOUTH' (-)
      thrustPower: 0.28,
      turnSpeed: 0.055,
      friction: 0.985,
      radius: 12
    };

    this.lap = 1;
    this.totalLaps = 3;
    this.nextCheckpointIndex = 1;
    this.lapStartTime = 0;
    this.currentLapTime = 0;
    this.bestLapTime = Infinity;
    this.isRaceOver = false;

    // Visual trails & field arcs
    this.trail = [];
    this.activeFieldArcs = [];

    this.initCircuit(0);
  }

  initCircuit(idx) {
    this.circuitIndex = idx;
    const circuit = MAGNETIC_CIRCUITS[idx];
    this.totalLaps = circuit.lapsRequired;
    this.lap = 1;
    this.nextCheckpointIndex = 1;
    this.isRaceOver = false;

    this.ship.x = circuit.start.x;
    this.ship.y = circuit.start.y;
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.ship.angle = circuit.start.angle;
    this.ship.polarity = 'NORTH';

    this.lapStartTime = Date.now();
    this.currentLapTime = 0;
    this.trail = [];
    this.activeFieldArcs = [];
  }

  togglePolarity() {
    this.ship.polarity = this.ship.polarity === 'NORTH' ? 'SOUTH' : 'NORTH';
  }

  update(inputs = { thrust: false, left: false, right: false }) {
    if (this.isRaceOver) return;

    this.currentLapTime = (Date.now() - this.lapStartTime) / 1000;

    // Steering
    if (inputs.left) this.ship.angle -= this.ship.turnSpeed;
    if (inputs.right) this.ship.angle += this.ship.turnSpeed;

    // Thrust
    if (inputs.thrust) {
      this.ship.vx += Math.cos(this.ship.angle) * this.ship.thrustPower;
      this.ship.vy += Math.sin(this.ship.angle) * this.ship.thrustPower;
    }

    // Apply Magnetic Forces from all pylons in circuit
    const circuit = MAGNETIC_CIRCUITS[this.circuitIndex];
    this.activeFieldArcs = [];

    for (const pylon of circuit.pylons) {
      const force = MagneticForcePhysics.computeForce(this.ship, this.ship.polarity, pylon);
      this.ship.vx += force.fx;
      this.ship.vy += force.fy;

      if (force.dist < pylon.radiusRange) {
        this.activeFieldArcs.push({
          pylon,
          isAttraction: force.isAttraction,
          dist: force.dist
        });
      }
    }

    // Atmospheric friction & integration
    this.ship.vx *= this.ship.friction;
    this.ship.vy *= this.ship.friction;
    this.ship.x += this.ship.vx;
    this.ship.y += this.ship.vy;

    // Boundary bounces
    if (this.ship.x < this.ship.radius) {
      this.ship.x = this.ship.radius;
      this.ship.vx *= -0.6;
    } else if (this.ship.x > this.width - this.ship.radius) {
      this.ship.x = this.width - this.ship.radius;
      this.ship.vx *= -0.6;
    }
    if (this.ship.y < this.ship.radius) {
      this.ship.y = this.ship.radius;
      this.ship.vy *= -0.6;
    } else if (this.ship.y > this.height - this.ship.radius) {
      this.ship.y = this.height - this.ship.radius;
      this.ship.vy *= -0.6;
    }

    // Record trail
    this.trail.push({ x: this.ship.x, y: this.ship.y, polarity: this.ship.polarity });
    if (this.trail.length > 35) this.trail.shift();

    // Checkpoint detection
    const targetCp = circuit.checkpoints[this.nextCheckpointIndex];
    if (this.isShipInsideCheckpoint(targetCp)) {
      if (targetCp.isFinish) {
        // Lap completed!
        if (this.currentLapTime < this.bestLapTime) {
          this.bestLapTime = this.currentLapTime;
        }
        if (this.lap >= this.totalLaps) {
          this.isRaceOver = true;
        } else {
          this.lap++;
          this.lapStartTime = Date.now();
          this.nextCheckpointIndex = 1;
        }
      } else {
        this.nextCheckpointIndex = (this.nextCheckpointIndex + 1) % circuit.checkpoints.length;
      }
    }
  }

  isShipInsideCheckpoint(cp) {
    return Math.abs(this.ship.x - cp.x) < cp.w && Math.abs(this.ship.y - cp.y) < cp.h;
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('race-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new MagneticDriftGame(canvas.width, canvas.height);

    const circuitBadge = document.getElementById('circuit-badge');
    const polarityIndicator = document.getElementById('polarity-indicator');
    const lapVal = document.getElementById('lap-val');
    const lapTimeVal = document.getElementById('lap-time-val');
    const bestLapVal = document.getElementById('best-lap-val');
    const btnToggle = document.getElementById('btn-toggle-polarity');
    const btnReset = document.getElementById('btn-reset');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const btnNextCircuit = document.getElementById('btn-next-circuit');
    const btnRetryCircuit = document.getElementById('btn-retry-circuit');

    const keys = {};
    window.addEventListener('keydown', (e) => {
      keys[e.key.toLowerCase()] = true;
      if (e.code === 'Space') {
        game.togglePolarity();
        updateHud();
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.key.toLowerCase()] = false;
    });

    btnToggle?.addEventListener('click', () => {
      game.togglePolarity();
      updateHud();
    });

    btnReset?.addEventListener('click', () => {
      game.initCircuit(game.circuitIndex);
      updateHud();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    btnRetryCircuit?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      game.initCircuit(game.circuitIndex);
      updateHud();
    });

    btnNextCircuit?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      if (game.circuitIndex < MAGNETIC_CIRCUITS.length - 1) {
        game.initCircuit(game.circuitIndex + 1);
      } else {
        game.initCircuit(0);
      }
      updateHud();
    });

    function formatTime(s) {
      if (!isFinite(s)) return '--:--.--';
      const mins = Math.floor(s / 60);
      const secs = (s % 60).toFixed(2);
      return `${mins.toString().padStart(2, '0')}:${secs.padStart(5, '0')}`;
    }

    function updateHud() {
      const circ = MAGNETIC_CIRCUITS[game.circuitIndex];
      if (circuitBadge) circuitBadge.textContent = `CIRCUIT ${circ.id} / ${MAGNETIC_CIRCUITS.length} (${circ.name})`;
      if (polarityIndicator) {
        const isNorth = game.ship.polarity === 'NORTH';
        polarityIndicator.className = `telemetry-val ${isNorth ? 'north' : 'south'}`;
        polarityIndicator.textContent = isNorth ? 'NORTH (+)' : 'SOUTH (-)';
      }
      if (lapVal) lapVal.textContent = `${game.lap} / ${game.totalLaps}`;
      if (lapTimeVal) lapTimeVal.textContent = formatTime(game.currentLapTime);
      if (bestLapVal) bestLapVal.textContent = formatTime(game.bestLapTime);

      if (game.isRaceOver && overlayScreen.style.display !== 'flex') {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = `${circ.name} COMPLETE`;
        overlayMsg.textContent = `Fastest Lap: ${formatTime(game.bestLapTime)}`;
      }
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Race track background grid
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      const circuit = MAGNETIC_CIRCUITS[game.circuitIndex];

      // Draw Checkpoints
      circuit.checkpoints.forEach((cp, idx) => {
        const isNext = idx === game.nextCheckpointIndex;
        ctx.strokeStyle = cp.isFinish ? '#fbbf24' : (isNext ? '#38bdf8' : '#1e293b');
        ctx.lineWidth = isNext ? 2.5 : 1;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(cp.x - cp.w, cp.y - cp.h, cp.w * 2, cp.h * 2);
        ctx.setLineDash([]);
      });

      // Draw Magnetic Pylons & Field-line Radii
      circuit.pylons.forEach(p => {
        const isNorth = p.polarity === 'NORTH';
        const color = isNorth ? '#ff3366' : '#00ccff';

        // Outer magnetic field horizon
        ctx.strokeStyle = `${color}22`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radiusRange, 0, Math.PI * 2);
        ctx.stroke();

        // Pylon Core
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(isNorth ? '+' : '-', p.x, p.y + 4);
      });

      // Draw Active Magnetic Flux Arcs between Ship and Pylons
      game.activeFieldArcs.forEach(arc => {
        const p = arc.pylon;
        ctx.strokeStyle = arc.isAttraction ? '#00e676' : '#ff3d00';
        ctx.lineWidth = Math.max(1, 4 * (1 - arc.dist / p.radiusRange));
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(game.ship.x, game.ship.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.setLineDash([]);
      });

      // Draw Ship Trail Particles
      game.trail.forEach((pt, i) => {
        const alpha = i / game.trail.length;
        ctx.fillStyle = pt.polarity === 'NORTH' ? `rgba(255, 51, 102, ${alpha * 0.4})` : `rgba(0, 204, 255, ${alpha * 0.4})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4 * alpha, 0, Math.PI * 2);
        ctx.fill();
      });

      // Draw Repulsor Ship
      ctx.save();
      ctx.translate(game.ship.x, game.ship.y);
      ctx.rotate(game.ship.angle);

      const shipColor = game.ship.polarity === 'NORTH' ? '#ff3366' : '#00ccff';
      ctx.fillStyle = shipColor;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -9);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-10, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    function loop() {
      const inputs = {
        thrust: keys['w'] || keys['arrowup'],
        left: keys['a'] || keys['arrowleft'],
        right: keys['d'] || keys['arrowright']
      };

      game.update(inputs);
      draw();
      updateHud();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MagneticForcePhysics, MagneticDriftGame, MAGNETIC_CIRCUITS };
}
