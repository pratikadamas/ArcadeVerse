/**
 * Thermal Updraft - Glider Soaring & Ridge-Lift Endurance Simulator
 * Real aerodynamic lift/drag/stall physics, thermal updraft columns,
 * variometer climb/sink tone synthesis via Web Audio API, and procedural mountain ridges.
 */

class GliderAeroPhysics {
  /**
   * Computes glider acceleration given pitch angle, airspeed, and ambient vertical wind (thermals)
   */
  static evaluateFlightState(glider, ambientLiftMps = 0, dt = 0.016) {
    // Airspeed v in m/s
    const speed = glider.airspeed;
    const pitch = glider.pitch; // Radians: positive = nose down, negative = nose up

    // Stall occurs when airspeed drops below critical threshold (12 m/s ~ 43 km/h)
    const isStalled = speed < 12.0;

    // Angle of Attack alpha ~ -pitch
    const alpha = -pitch;

    // Lift and Drag coefficients
    let cl = 0.3 + alpha * 3.5;
    if (isStalled) {
      cl = 0.15; // Massive lift loss in stall
    }

    const cd = 0.02 + 0.04 * cl * cl + (isStalled ? 0.35 : 0);

    // Dynamic pressure q = 0.5 * rho * v^2
    const rho = 1.225;
    const q = 0.5 * rho * speed * speed;
    const wingArea = 10.5; // m^2 for standard class 15m sailplane
    const mass = 320;      // kg (glider + pilot)

    const liftForce = cl * q * wingArea;
    const dragForce = cd * q * wingArea;
    const gravity = mass * 9.81;

    // Longitudinal forces: gravity component + drag
    const forwardAcc = (gravity * Math.sin(pitch) - dragForce) / mass;

    // Vertical climb/sink rate
    // Normal glide sink: vsink ~ speed / glideRatio
    const verticalRate = ambientLiftMps - (dragForce / mass) * 2.0 + (liftForce - gravity) / mass * 0.15;

    return {
      forwardAcc,
      verticalRate,
      isStalled,
      liftForce,
      dragForce
    };
  }
}

class ThermalUpdraftGame {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;

    // Glider state
    this.glider = {
      x: 100,
      y: 200, // screen y
      altitude: 1200, // meters
      airspeed: 24,   // m/s (~86 km/h)
      pitch: 0.04,    // radians nose down slightly for steady glide
      varioRate: 0,   // m/s vertical speed
      isStalled: false
    };

    this.distance = 0; // meters traveled
    this.isLanded = false;
    this.isCrash = false;

    // Atmospheric elements
    this.thermals = [];
    this.particles = [];
    this.terrain = [];
    this.initTerrainAndThermals();
  }

  initTerrainAndThermals() {
    this.thermals = [];
    this.terrain = [];
    this.distance = 0;

    // Generate procedural ridge terrain profile
    for (let i = 0; i < 200; i++) {
      const x = i * 60;
      const h = 180 + Math.sin(i * 0.25) * 80 + Math.cos(i * 0.1) * 50;
      this.terrain.push({ x, h });
    }

    // Place thermal columns
    for (let i = 0; i < 15; i++) {
      this.thermals.push({
        x: 600 + i * 850,
        width: 140,
        strength: 3.5 + Math.random() * 2.5 // +m/s vertical lift
      });
    }

    // Thermal dust particles
    for (let i = 0; i < 60; i++) {
      this.particles.push({
        x: Math.random() * 800,
        y: Math.random() * 540,
        vy: -1.5 - Math.random() * 2.0
      });
    }
  }

  getThermalLiftAt(worldX) {
    let totalLift = 0;
    for (const th of this.thermals) {
      const dist = Math.abs(worldX - th.x);
      if (dist < th.width / 2) {
        // Bell-shaped lift profile
        const factor = 1 - Math.pow(dist / (th.width / 2), 2);
        totalLift += th.strength * factor;
      }
    }
    return totalLift;
  }

  getTerrainAltitudeAt(worldX) {
    const idx = Math.floor(worldX / 60);
    if (idx >= 0 && idx < this.terrain.length) {
      return this.terrain[idx].h;
    }
    return 150;
  }

  update(inputs = { pitchUp: false, pitchDown: false }, dt = 0.016) {
    if (this.isLanded || this.isCrash) return;

    // Pitch elevator adjustments
    if (inputs.pitchDown) this.glider.pitch += 0.02; // Dive
    if (inputs.pitchUp) this.glider.pitch -= 0.02;   // Climb
    this.glider.pitch = Math.max(-0.35, Math.min(0.45, this.glider.pitch));

    // Sample ambient thermal updraft
    const worldX = this.distance + this.glider.x;
    const thermalLift = this.getThermalLiftAt(worldX);

    // Aerodynamics evaluation
    const aero = GliderAeroPhysics.evaluateFlightState(this.glider, thermalLift, dt);
    this.glider.isStalled = aero.isStalled;
    this.glider.airspeed = Math.max(5, this.glider.airspeed + aero.forwardAcc * dt);
    this.glider.varioRate = aero.verticalRate;
    this.glider.altitude += this.glider.varioRate * dt * 10;

    // Forward progression
    const forwardSpeedMps = this.glider.airspeed * Math.cos(this.glider.pitch);
    this.distance += forwardSpeedMps * dt * 8;

    // Check terrain collision
    const groundAlt = this.getTerrainAltitudeAt(worldX);
    if (this.glider.altitude <= groundAlt) {
      this.glider.altitude = groundAlt;
      if (this.glider.airspeed < 16 && Math.abs(this.glider.varioRate) < 2.5) {
        this.isLanded = true;
      } else {
        this.isCrash = true;
      }
    }
  }
}

// Browser GUI, Web Audio Variometer & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('flight-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new ThermalUpdraftGame(canvas.width, canvas.height);

    const flightStatus = document.getElementById('flight-status');
    const altVal = document.getElementById('alt-val');
    const speedVal = document.getElementById('speed-val');
    const varioVal = document.getElementById('vario-val');
    const distVal = document.getElementById('dist-val');
    const btnAudio = document.getElementById('btn-audio');
    const btnRestart = document.getElementById('btn-restart');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const btnRetry = document.getElementById('btn-retry');

    // Variometer Audio Synthesis
    let audioCtx = null;
    let varioOsc = null;
    let varioGain = null;
    let isAudioEnabled = true;

    function initVarioAudio() {
      if (audioCtx) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContext();

      varioOsc = audioCtx.createOscillator();
      varioOsc.type = 'sine';
      varioGain = audioCtx.createGain();
      varioGain.gain.value = 0.0;

      varioOsc.connect(varioGain);
      varioGain.connect(audioCtx.destination);
      varioOsc.start();
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
          if (audioCtx && audioCtx.state !== 'closed') {
            try { audioCtx.close(); } catch (_) {}
          }
          audioCtx = null;
          varioOsc = null;
          varioGain = null;
        }
      });
    }

    function updateVarioAudio() {
      if (!audioCtx || !isAudioEnabled || game.isLanded || game.isCrash) {
        if (varioGain) varioGain.gain.setTargetAtTime(0, audioCtx?.currentTime || 0, 0.05);
        return;
      }

      const rate = game.glider.varioRate;
      if (rate > 0.2) {
        // High pitch climb tone
        const freq = 440 + Math.min(600, rate * 120);
        varioOsc.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.04);
        varioGain.gain.setTargetAtTime(0.08, audioCtx.currentTime, 0.04);
      } else if (rate < -1.5) {
        // Low sink drone
        varioOsc.frequency.setTargetAtTime(220, audioCtx.currentTime, 0.05);
        varioGain.gain.setTargetAtTime(0.06, audioCtx.currentTime, 0.05);
      } else {
        varioGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.05);
      }
    }

    btnAudio?.addEventListener('click', () => {
      initVarioAudio();
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
      isAudioEnabled = !isAudioEnabled;
      btnAudio.classList.toggle('active', isAudioEnabled);
    });

    const keys = {};
    window.addEventListener('keydown', (e) => {
      initVarioAudio();
      keys[e.key.toLowerCase()] = true;
      if (e.key.toLowerCase() === 'm') {
        isAudioEnabled = !isAudioEnabled;
        btnAudio?.classList.toggle('active', isAudioEnabled);
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.key.toLowerCase()] = false;
    });

    btnRestart?.addEventListener('click', () => {
      game.initTerrainAndThermals();
      game.isLanded = false;
      game.isCrash = false;
      game.glider.altitude = 1200;
      game.glider.airspeed = 24;
      game.glider.pitch = 0.04;
      overlayScreen.style.display = 'none';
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

    function updateHud() {
      if (altVal) altVal.textContent = `${Math.round(game.glider.altitude)} m`;
      if (speedVal) speedVal.textContent = `${Math.round(game.glider.airspeed * 3.6)} km/h`;
      if (distVal) distVal.textContent = `${(game.distance / 1000).toFixed(2)} km`;

      if (varioVal) {
        const rate = game.glider.varioRate;
        varioVal.className = `avionics-val ${rate >= 0 ? 'climb' : 'sink'}`;
        varioVal.textContent = `${rate >= 0 ? '+' : ''}${rate.toFixed(1)} m/s`;
      }

      if (flightStatus) {
        if (game.glider.isStalled) {
          flightStatus.className = 'badge stall';
          flightStatus.textContent = 'STALL WARNING';
        } else if (game.isLanded) {
          flightStatus.className = 'badge';
          flightStatus.textContent = 'LANDED SAFELY';
        } else if (game.isCrash) {
          flightStatus.className = 'badge stall';
          flightStatus.textContent = 'TERRAIN IMPACT';
        } else {
          flightStatus.className = 'badge';
          flightStatus.textContent = 'AIRBORNE';
        }
      }

      if ((game.isLanded || game.isCrash) && overlayScreen.style.display !== 'flex') {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = game.isLanded ? 'OUTLANDING COMPLETED' : 'GLIDER CRASH';
        overlayMsg.textContent = `Total Distance Soared: ${(game.distance / 1000).toFixed(2)} km.`;
      }

      updateVarioAudio();
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Atmospheric Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      skyGrad.addColorStop(0, '#0c1b33');
      skyGrad.addColorStop(1, '#1e3a5f');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw Thermal Updraft Columns
      for (const th of game.thermals) {
        const screenX = th.x - game.distance;
        if (screenX > -200 && screenX < canvas.width + 200) {
          const colGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
          colGrad.addColorStop(0, 'rgba(245, 158, 11, 0.05)');
          colGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.18)');
          colGrad.addColorStop(1, 'rgba(245, 158, 11, 0.02)');

          ctx.fillStyle = colGrad;
          ctx.fillRect(screenX - th.width / 2, 0, th.width, canvas.height);

          // Indicator label
          ctx.fillStyle = 'rgba(245, 158, 11, 0.5)';
          ctx.font = '10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`+${th.strength.toFixed(1)} m/s THERMAL`, screenX, 30);
        }
      }

      // Draw Mountain Ridge Terrain
      ctx.fillStyle = '#0a101d';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, canvas.height);

      for (let x = 0; x <= canvas.width; x += 30) {
        const worldX = game.distance + x;
        const groundH = game.getTerrainAltitudeAt(worldX);
        const screenY = canvas.height - groundH;
        ctx.lineTo(x, screenY);
      }
      ctx.lineTo(canvas.width, canvas.height);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Draw Sailplane Glider
      const screenY = canvas.height - (game.glider.altitude * 0.45);
      ctx.save();
      ctx.translate(game.glider.x, screenY);
      ctx.rotate(game.glider.pitch);

      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;

      // Long high-aspect ratio wing
      ctx.beginPath();
      ctx.moveTo(-22, -3);
      ctx.lineTo(18, 0);
      ctx.lineTo(-22, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cross wing
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-6, -26, 6, 52);

      ctx.restore();
    }

    function loop() {
      const inputs = {
        pitchUp: keys['s'] || keys['arrowdown'],
        pitchDown: keys['w'] || keys['arrowup']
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
  module.exports = { GliderAeroPhysics, ThermalUpdraftGame };
}
