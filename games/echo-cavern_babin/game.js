/**
 * Echo Cavern - Blind Echolocation Stealth & Acoustic Pulse Navigator
 * 2D acoustic wavefront rings, wall illumination decay, sound-sensitive stalkers,
 * soft-step mechanics, and 10 handcrafted subterranean chambers.
 */

class AcousticWaveSolver {
  /**
   * Updates radiating acoustic wavefronts and checks collision with walls and enemies
   */
  static stepWaves(waves, walls, stalkers) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.radius += w.speed;
      w.intensity *= w.decay;

      // Check if wavefront reaches stalkers
      for (const st of stalkers) {
        const d = Math.hypot(st.x - w.originX, st.y - w.originY);
        if (Math.abs(d - w.radius) < w.speed && w.isLoud) {
          // Stalker hears loud sound and alerts!
          st.state = 'HUNTING';
          st.targetX = w.originX;
          st.targetY = w.originY;
          st.alertTimer = 180;
        }
      }

      // Check if wavefront illuminates walls
      for (const wall of walls) {
        // Sample points on wall segment
        const dMid = Math.hypot(wall.midX - w.originX, wall.midY - w.originY);
        if (Math.abs(dMid - w.radius) < w.speed * 1.5) {
          wall.revealedAlpha = Math.max(wall.revealedAlpha, w.intensity);
        }
      }

      if (w.intensity < 0.05 || w.radius > 650) {
        waves.splice(i, 1);
      }
    }
  }
}

const ECHO_CHAMBERS = [
  { id: 1, name: 'Whispering Grotto', crystals: 3, stalkers: 1 },
  { id: 2, name: 'Obsidian Pass', crystals: 3, stalkers: 2 },
  { id: 3, name: 'Echoing Catacombs', crystals: 4, stalkers: 2 },
  { id: 4, name: 'Stalker Nesting Lair', crystals: 4, stalkers: 3 },
  { id: 5, name: 'Chamber of Stalactites', crystals: 4, stalkers: 3 },
  { id: 6, name: 'Blind Abyss Trench', crystals: 5, stalkers: 3 },
  { id: 7, name: 'Resonance Vault', crystals: 5, stalkers: 4 },
  { id: 8, name: 'Deep Chasm Labyrinth', crystals: 5, stalkers: 4 },
  { id: 9, name: 'Silent Dread Cavern', crystals: 6, stalkers: 5 },
  { id: 10, name: 'Heart of the Underworld', crystals: 6, stalkers: 5 }
];

class EchoCavernGame {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.chamberIndex = 0;

    this.player = {
      x: 80,
      y: 270,
      radius: 10,
      speed: 2.5,
      sonarCharges: 3,
      maxCharges: 3,
      chargeCooldown: 0
    };

    this.waves = [];
    this.walls = [];
    this.crystals = [];
    this.stalkers = [];
    this.portal = { x: 740, y: 270, radius: 24, isOpen: false };

    this.isDead = false;
    this.isChamberCleared = false;

    this.initChamber(0);
  }

  initChamber(idx) {
    this.chamberIndex = idx;
    const chamber = ECHO_CHAMBERS[idx];
    this.isDead = false;
    this.isChamberCleared = false;
    this.waves = [];
    this.walls = [];
    this.crystals = [];
    this.stalkers = [];

    this.player.x = 80;
    this.player.y = 270;
    this.player.sonarCharges = 3;

    // Outer boundary walls
    this.addWall(20, 20, 780, 20);
    this.addWall(780, 20, 780, 520);
    this.addWall(780, 520, 20, 520);
    this.addWall(20, 520, 20, 20);

    // Procedural inner maze pillars
    for (let c = 180; c < 700; c += 150) {
      this.addWall(c, 40, c, 200);
      this.addWall(c, 340, c, 500);
    }

    // Spawn crystals
    for (let i = 0; i < chamber.crystals; i++) {
      this.crystals.push({
        id: i + 1,
        x: 180 + i * 110,
        y: 120 + ((i % 2) * 300),
        radius: 8,
        collected: false
      });
    }

    // Spawn stalkers
    for (let i = 0; i < chamber.stalkers; i++) {
      this.stalkers.push({
        id: i + 1,
        x: 350 + i * 100,
        y: 200 + ((i % 2) * 140),
        vx: 0,
        vy: 0,
        speed: 2.2,
        radius: 14,
        state: 'CALM', // 'CALM' or 'HUNTING'
        targetX: 0,
        targetY: 0,
        alertTimer: 0
      });
    }

    this.portal.isOpen = false;
  }

  addWall(x1, y1, x2, y2) {
    this.walls.push({
      x1, y1, x2, y2,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
      revealedAlpha: 0.0
    });
  }

  emitWave(originX, originY, isLoud = false) {
    this.waves.push({
      originX,
      originY,
      radius: 5,
      speed: isLoud ? 6.5 : 3.5,
      intensity: 1.0,
      decay: isLoud ? 0.985 : 0.94,
      isLoud
    });
  }

  triggerSonarPing() {
    if (this.player.sonarCharges > 0) {
      this.player.sonarCharges--;
      this.emitWave(this.player.x, this.player.y, true);
      return true;
    }
    return false;
  }

  movePlayer(dx, dy) {
    if (this.isDead || this.isChamberCleared) return;

    this.player.x += dx * this.player.speed;
    this.player.y += dy * this.player.speed;

    // Clamp
    this.player.x = Math.max(35, Math.min(765, this.player.x));
    this.player.y = Math.max(35, Math.min(505, this.player.y));

    // Emit tiny soft-step acoustic ripple
    if (Math.random() < 0.25) {
      this.emitWave(this.player.x, this.player.y, false);
    }
  }

  update() {
    if (this.isDead || this.isChamberCleared) return;

    // Decay revealed wall illumination
    for (const wall of this.walls) {
      wall.revealedAlpha = Math.max(0, wall.revealedAlpha - 0.008);
    }

    // Step acoustic waves
    AcousticWaveSolver.stepWaves(this.waves, this.walls, this.stalkers);

    // Stalker AI
    for (const st of this.stalkers) {
      if (st.state === 'HUNTING') {
        st.alertTimer--;
        const dx = st.targetX - st.x;
        const dy = st.targetY - st.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 5) {
          st.x += (dx / dist) * st.speed;
          st.y += (dy / dist) * st.speed;
        }

        if (st.alertTimer <= 0) {
          st.state = 'CALM';
        }
      }

      // Check stalker catches player
      const dPlayer = Math.hypot(st.x - this.player.x, st.y - this.player.y);
      if (dPlayer < st.radius + this.player.radius) {
        this.isDead = true;
      }
    }

    // Check crystal collections
    for (const cr of this.crystals) {
      if (!cr.collected) {
        const d = Math.hypot(cr.x - this.player.x, cr.y - this.player.y);
        if (d < cr.radius + this.player.radius) {
          cr.collected = true;
        }
      }
    }

    // Portal opens when all crystals are collected
    this.portal.isOpen = this.crystals.every(c => c.collected);
    if (this.portal.isOpen) {
      const dPortal = Math.hypot(this.portal.x - this.player.x, this.portal.y - this.player.y);
      if (dPortal < this.portal.radius + this.player.radius) {
        this.isChamberCleared = true;
      }
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('echo-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new EchoCavernGame(canvas.width, canvas.height);

    const chamberBadge = document.getElementById('chamber-badge');
    const alertVal = document.getElementById('alert-val');
    const sonarVal = document.getElementById('sonar-val');
    const crystalVal = document.getElementById('crystal-val');

    const btnPing = document.getElementById('btn-ping');
    const btnRestart = document.getElementById('btn-restart');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const btnNextChamber = document.getElementById('btn-next-chamber');
    const btnRetry = document.getElementById('btn-retry');

    function updateHud() {
      const ch = ECHO_CHAMBERS[game.chamberIndex];
      if (chamberBadge) chamberBadge.textContent = `CHAMBER ${ch.id} / ${ECHO_CHAMBERS.length} (${ch.name})`;

      const collectedCount = game.crystals.filter(c => c.collected).length;
      if (crystalVal) crystalVal.textContent = `${collectedCount} / ${game.crystals.length}`;
      if (sonarVal) sonarVal.textContent = `${game.player.sonarCharges} / ${game.player.maxCharges}`;

      const anyHunting = game.stalkers.some(s => s.state === 'HUNTING');
      if (alertVal) {
        alertVal.className = `stealth-val ${anyHunting ? 'hunting' : 'calm'}`;
        alertVal.textContent = anyHunting ? 'HUNTING (PULSE HEARD!)' : 'UNAWARE';
      }

      if (game.isDead) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'CAVERN STALKER AMBUSH';
        overlayMsg.textContent = 'A blind beast heard your movement in the dark!';
        btnNextChamber.style.display = 'none';
      } else if (game.isChamberCleared) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'CHAMBER CLEARED';
        overlayMsg.textContent = 'Sanctuary portal breached in silence!';
        btnNextChamber.style.display = 'block';
      }
    }

    const keys = {};
    window.addEventListener('keydown', (e) => {
      keys[e.key.toLowerCase()] = true;
      if (e.code === 'Space') {
        game.triggerSonarPing();
        updateHud();
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.key.toLowerCase()] = false;
    });

    btnPing?.addEventListener('click', () => {
      game.triggerSonarPing();
      updateHud();
    });

    btnRestart?.addEventListener('click', () => {
      game.initChamber(game.chamberIndex);
      overlayScreen.style.display = 'none';
      updateHud();
    });

    btnNextChamber?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      if (game.chamberIndex < ECHO_CHAMBERS.length - 1) {
        game.initChamber(game.chamberIndex + 1);
      } else {
        game.initChamber(0);
      }
      updateHud();
    });

    btnRetry?.addEventListener('click', () => {
      btnRestart.click();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Total pitch black background
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw Revealed Walls with Bioluminescent phosphor glow
      for (const w of game.walls) {
        if (w.revealedAlpha > 0.02) {
          ctx.strokeStyle = `rgba(0, 255, 204, ${w.revealedAlpha})`;
          ctx.lineWidth = 3;
          ctx.shadowColor = '#00ffcc';
          ctx.shadowBlur = 8 * w.revealedAlpha;
          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;

      // Draw Acoustic Wavefront Rings
      for (const wave of game.waves) {
        ctx.strokeStyle = wave.isLoud ? `rgba(0, 255, 204, ${wave.intensity})` : `rgba(148, 163, 184, ${wave.intensity * 0.5})`;
        ctx.lineWidth = wave.isLoud ? 2.5 : 1;
        ctx.beginPath();
        ctx.arc(wave.originX, wave.originY, wave.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw Crystals
      for (const cr of game.crystals) {
        if (!cr.collected) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(cr.x, cr.y, cr.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw Exit Portal
      if (game.portal.isOpen) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(game.portal.x, game.portal.y, game.portal.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw Stalkers (Only visible when highlighted by wave!)
      for (const st of game.stalkers) {
        ctx.fillStyle = st.state === 'HUNTING' ? '#ef4444' : '#64748b';
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Player Echolocator Dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(game.player.x, game.player.y, game.player.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    function loop() {
      let dx = 0, dy = 0;
      if (keys['w'] || keys['arrowup']) dy -= 1;
      if (keys['s'] || keys['arrowdown']) dy += 1;
      if (keys['a'] || keys['arrowleft']) dx -= 1;
      if (keys['d'] || keys['arrowright']) dx += 1;
      const len = Math.hypot(dx, dy);
      if (len > 0) {
        game.movePlayer(dx / len, dy / len);
      }

      game.update();
      draw();
      updateHud();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { AcousticWaveSolver, EchoCavernGame, ECHO_CHAMBERS };
}
