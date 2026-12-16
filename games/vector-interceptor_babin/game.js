/**
 * Vector Interceptor - Ballistic Lead-Prediction & Radar Turret Defense
 * Gravity kinematics, fuse-distance detonation flak shells, predictive lead reticle,
 * CRT phosphor vector rendering and Web Audio acoustic radar blips.
 */

class BallisticKinematics {
  /**
   * Predicts future position of a ballistic target under constant gravity
   */
  static predictPosition(x0, y0, vx, vy, gravity, timeAhead) {
    return {
      x: x0 + vx * timeAhead,
      y: y0 + vy * timeAhead + 0.5 * gravity * timeAhead * timeAhead
    };
  }

  /**
   * Evaluates if flak burst intersects ballistic projectile within blast radius
   */
  static isIntercepted(flakPos, targetPos, blastRadius = 38) {
    const dist = Math.hypot(flakPos.x - targetPos.x, flakPos.y - targetPos.y);
    return dist <= blastRadius;
  }
}

const INTERCEPTOR_WAVES = [
  { wave: 1, missiles: 4, speed: 1.2, mirvSplit: false },
  { wave: 2, missiles: 6, speed: 1.4, mirvSplit: false },
  { wave: 3, missiles: 7, speed: 1.6, mirvSplit: false },
  { wave: 4, missiles: 8, speed: 1.8, mirvSplit: true },
  { wave: 5, missiles: 10, speed: 2.0, mirvSplit: true },
  { wave: 6, missiles: 12, speed: 2.2, mirvSplit: true },
  { wave: 7, missiles: 14, speed: 2.4, mirvSplit: true },
  { wave: 8, missiles: 16, speed: 2.6, mirvSplit: true },
  { wave: 9, missiles: 18, speed: 2.8, mirvSplit: true },
  { wave: 10, missiles: 20, speed: 3.0, mirvSplit: true }
];

class VectorInterceptorGame {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.waveIndex = 0;

    // Turret at bottom center
    this.turret = {
      x: canvasWidth / 2,
      y: canvasHeight - 30,
      angle: -Math.PI / 2, // Aiming up
      fuseDistance: 280,   // Target detonation distance
      minFuse: 60,
      maxFuse: 450
    };

    this.baseHealth = 100;
    this.leadAssistEnabled = true;

    this.missiles = [];
    this.shells = [];
    this.explosions = [];
    this.missilesSpawned = 0;
    this.spawnTimer = 0;

    this.isWaveWon = false;
    this.isGameOver = false;

    this.initWave(0);
  }

  initWave(idx) {
    this.waveIndex = idx;
    const wave = INTERCEPTOR_WAVES[idx];
    this.missiles = [];
    this.shells = [];
    this.explosions = [];
    this.missilesSpawned = 0;
    this.spawnTimer = 0;
    this.isWaveWon = false;
    this.isGameOver = false;
  }

  spawnMissile() {
    const wave = INTERCEPTOR_WAVES[this.waveIndex];
    if (this.missilesSpawned >= wave.missiles) return;

    this.missilesSpawned++;
    const startX = 60 + Math.random() * (this.width - 120);
    const targetX = this.turret.x + (Math.random() * 200 - 100);
    const flightTime = 250 / wave.speed;

    this.missiles.push({
      id: this.missilesSpawned,
      x: startX,
      y: 20,
      vx: (targetX - startX) / flightTime,
      vy: wave.speed * 0.8,
      gravity: 0.015,
      canSplit: wave.mirvSplit,
      hasSplit: false
    });
  }

  fireFlak() {
    if (this.isGameOver || this.isWaveWon) return;

    const targetX = this.turret.x + Math.cos(this.turret.angle) * this.turret.fuseDistance;
    const targetY = this.turret.y + Math.sin(this.turret.angle) * this.turret.fuseDistance;
    const shellSpeed = 7.5;
    const dist = this.turret.fuseDistance;
    const flightTime = dist / shellSpeed;

    this.shells.push({
      x: this.turret.x,
      y: this.turret.y,
      vx: Math.cos(this.turret.angle) * shellSpeed,
      vy: Math.sin(this.turret.angle) * shellSpeed,
      targetX,
      targetY,
      timeRemaining: flightTime
    });
  }

  update() {
    if (this.isGameOver || this.isWaveWon) return;

    const wave = INTERCEPTOR_WAVES[this.waveIndex];

    // Spawn missiles periodically
    this.spawnTimer++;
    if (this.spawnTimer > 75 && this.missilesSpawned < wave.missiles) {
      this.spawnTimer = 0;
      this.spawnMissile();
    }

    // Update Missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.vy += m.gravity;
      m.x += m.vx;
      m.y += m.vy;

      // MIRV Split mid-flight
      if (m.canSplit && !m.hasSplit && m.y > 180) {
        m.hasSplit = true;
        this.missiles.push({
          id: m.id + 100,
          x: m.x,
          y: m.y,
          vx: m.vx - 0.4,
          vy: m.vy,
          gravity: m.gravity,
          canSplit: false
        });
        m.vx += 0.4;
      }

      // Check ground/base impact
      if (m.y >= this.turret.y) {
        this.baseHealth = Math.max(0, this.baseHealth - 25);
        this.explosions.push({ x: m.x, y: m.y, radius: 10, maxRadius: 40, alpha: 1.0 });
        this.missiles.splice(i, 1);
        if (this.baseHealth <= 0) {
          this.isGameOver = true;
        }
      }
    }

    // Update Shells
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.x += s.vx;
      s.y += s.vy;
      s.timeRemaining--;

      if (s.timeRemaining <= 0) {
        // Flak fuse detonates!
        this.explosions.push({
          x: s.x,
          y: s.y,
          radius: 4,
          maxRadius: 42,
          alpha: 1.0
        });
        this.shells.splice(i, 1);
      }
    }

    // Update Explosions & Check Interceptions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const exp = this.explosions[i];
      exp.radius += 2.0;
      exp.alpha -= 0.035;

      // Check interception against missiles
      for (let mIdx = this.missiles.length - 1; mIdx >= 0; mIdx--) {
        const m = this.missiles[mIdx];
        if (BallisticKinematics.isIntercepted(exp, m, exp.radius)) {
          // Missile intercepted!
          this.explosions.push({ x: m.x, y: m.y, radius: 4, maxRadius: 30, alpha: 1.0 });
          this.missiles.splice(mIdx, 1);
        }
      }

      if (exp.alpha <= 0) {
        this.explosions.splice(i, 1);
      }
    }

    // Check wave cleared
    if (this.missilesSpawned >= wave.missiles && this.missiles.length === 0 && !this.isGameOver) {
      this.isWaveWon = true;
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('radar-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new VectorInterceptorGame(canvas.width, canvas.height);

    const waveBadge = document.getElementById('wave-badge');
    const azimuthVal = document.getElementById('azimuth-val');
    const fuseVal = document.getElementById('fuse-val');
    const contactsVal = document.getElementById('contacts-val');
    const baseVal = document.getElementById('base-val');

    const btnFire = document.getElementById('btn-fire');
    const btnLead = document.getElementById('btn-lead');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const btnNextWave = document.getElementById('btn-next-wave');
    const btnRetry = document.getElementById('btn-retry');

    // Radar ping audio
    let audioCtx = null;
    function playPing() {
      if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.09);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
          if (audioCtx && audioCtx.state !== 'closed') {
            try { audioCtx.close(); } catch (_) {}
          }
          audioCtx = null;
        }
      });
    }

    function updateHud() {
      const wave = INTERCEPTOR_WAVES[game.waveIndex];
      if (waveBadge) waveBadge.textContent = `WAVE ${wave.wave} / ${INTERCEPTOR_WAVES.length}`;

      const deg = Math.round(((-game.turret.angle * 180) / Math.PI));
      if (azimuthVal) azimuthVal.textContent = `${deg} DEG`;
      if (fuseVal) fuseVal.textContent = `${Math.round(game.turret.fuseDistance)} m`;
      if (contactsVal) contactsVal.textContent = `${game.missiles.length} HOSTILE`;
      if (baseVal) baseVal.textContent = `${game.baseHealth}%`;

      if (game.isGameOver) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'DEFENSE BASE DESTROYED';
        overlayMsg.textContent = 'Ballistic barrage overwhelmed local interceptors.';
        btnNextWave.style.display = 'none';
      } else if (game.isWaveWon) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'AIRSPACE SECURED';
        overlayMsg.textContent = `All Wave ${wave.wave} warheads intercepted. Base Integrity: ${game.baseHealth}%`;
        btnNextWave.style.display = 'block';
      }
    }

    const keys = {};
    window.addEventListener('keydown', (e) => {
      keys[e.key.toLowerCase()] = true;
      if (e.code === 'Space') {
        game.fireFlak();
        playPing();
        updateHud();
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.key.toLowerCase()] = false;
    });

    btnFire?.addEventListener('click', () => {
      game.fireFlak();
      playPing();
      updateHud();
    });

    btnLead?.addEventListener('click', () => {
      game.leadAssistEnabled = !game.leadAssistEnabled;
      btnLead.classList.toggle('active', game.leadAssistEnabled);
    });

    btnNextWave?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      if (game.waveIndex < INTERCEPTOR_WAVES.length - 1) {
        game.initWave(game.waveIndex + 1);
      } else {
        game.initWave(0);
      }
      updateHud();
    });

    btnRetry?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      game.baseHealth = 100;
      game.initWave(game.waveIndex);
      updateHud();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // CRT Phosphor Radar Circles & Azimuth Rays
      ctx.strokeStyle = '#143519';
      ctx.lineWidth = 1;
      const rings = [100, 200, 300, 400];
      for (const r of rings) {
        ctx.beginPath();
        ctx.arc(game.turret.x, game.turret.y, r, Math.PI, 0);
        ctx.stroke();
      }

      // Draw Turret Barrel
      const bx = game.turret.x + Math.cos(game.turret.angle) * 35;
      const by = game.turret.y + Math.sin(game.turret.angle) * 35;

      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(game.turret.x, game.turret.y);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Draw Fuse Detonation Crosshair
      const fx = game.turret.x + Math.cos(game.turret.angle) * game.turret.fuseDistance;
      const fy = game.turret.y + Math.sin(game.turret.angle) * game.turret.fuseDistance;

      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fx, fy, 12, 0, Math.PI * 2);
      ctx.moveTo(fx - 18, fy);
      ctx.lineTo(fx + 18, fy);
      ctx.moveTo(fx, fy - 18);
      ctx.lineTo(fx, fy + 18);
      ctx.stroke();

      // Draw In-Flight Flak Shells
      ctx.fillStyle = '#4ade80';
      for (const s of game.shells) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Flak Shrapnel Explosions
      for (const exp of game.explosions) {
        ctx.strokeStyle = `rgba(74, 222, 128, ${exp.alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(exp.x, exp.y, exp.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw Incoming Ballistic Missiles with Lead Reticle
      for (const m of game.missiles) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 4, 0, Math.PI * 2);
        ctx.stroke();

        // Vapor trail
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 8, m.y - m.vy * 8);
        ctx.stroke();

        // Lead prediction circle
        if (game.leadAssistEnabled) {
          const lead = BallisticKinematics.predictPosition(m.x, m.y, m.vx, m.vy, m.gravity, 30);
          ctx.strokeStyle = '#eab308';
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          ctx.arc(lead.x, lead.y, 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    function loop() {
      // Turret steering inputs
      if (keys['a'] || keys['arrowleft']) game.turret.angle -= 0.035;
      if (keys['d'] || keys['arrowright']) game.turret.angle += 0.035;
      game.turret.angle = Math.max(-Math.PI + 0.1, Math.min(-0.1, game.turret.angle));

      // Fuse distance inputs
      if (keys['w'] || keys['arrowup']) game.turret.fuseDistance = Math.min(game.turret.maxFuse, game.turret.fuseDistance + 3);
      if (keys['s'] || keys['arrowdown']) game.turret.fuseDistance = Math.max(game.turret.minFuse, game.turret.fuseDistance - 3);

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
  module.exports = { BallisticKinematics, VectorInterceptorGame, INTERCEPTOR_WAVES };
}
