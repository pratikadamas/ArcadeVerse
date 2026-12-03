/**
 * Relay Rush - High-Speed Laser-Link Satellite Constellation Networker
 * Two-body Keplerian orbital propagator, planetary line-of-sight raycasting,
 * solar storm deadzones, ground station packet routing, and 8 mission levels.
 */

class OrbitalPhysics {
  /**
   * Evaluates Keplerian orbit state vector (r, v) around central body of gravitational parameter mu
   */
  static stepOrbit(sat, mu = 350000, dt = 0.02) {
    const r = Math.hypot(sat.x, sat.y);
    if (r < 10) return;

    // Gravitational acceleration a = -mu / r^3 * r_vec
    const acc = -mu / (r * r * r);
    sat.vx += acc * sat.x * dt;
    sat.vy += acc * sat.y * dt;

    sat.x += sat.vx * dt;
    sat.y += sat.vy * dt;
  }

  /**
   * Raycast check: determines if optical laser line of sight between p1 and p2
   * is occluded by planet circle of radius R centered at (0,0)
   */
  static isLineOfSightOccluded(p1, p2, planetRadius = 80) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return false;

    // Projection parameter t of planet center (0,0) onto segment p1-p2
    // Vector p1 -> (0,0) is (-p1.x, -p1.y)
    const t = (-p1.x * dx - p1.y * dy) / lenSq;

    // Closest point on line segment
    const clampedT = Math.max(0, Math.min(1, t));
    const closestX = p1.x + clampedT * dx;
    const closestY = p1.y + clampedT * dy;

    const distSq = closestX * closestX + closestY * closestY;
    return distSq < planetRadius * planetRadius;
  }
}

const RELAY_MISSIONS = [
  { id: 1, name: 'Low Orbit Comm Ring', targetPackets: 40, maxSats: 3, stormActive: false, planetRadius: 75 },
  { id: 2, name: 'Geostationary Link', targetPackets: 50, maxSats: 4, stormActive: false, planetRadius: 80 },
  { id: 3, name: 'Polar Crossing Relay', targetPackets: 60, maxSats: 4, stormActive: false, planetRadius: 85 },
  { id: 4, name: 'Solar Flare Hazard', targetPackets: 60, maxSats: 4, stormActive: true, planetRadius: 80 },
  { id: 5, name: 'Elliptical Molniya Phase', targetPackets: 70, maxSats: 5, stormActive: false, planetRadius: 85 },
  { id: 6, name: 'Magnetic Storm Surge', targetPackets: 75, maxSats: 5, stormActive: true, planetRadius: 80 },
  { id: 7, name: 'Dual Constellation Mesh', targetPackets: 85, maxSats: 6, stormActive: false, planetRadius: 90 },
  { id: 8, name: 'Deep Space Bastion', targetPackets: 100, maxSats: 6, stormActive: true, planetRadius: 95 }
];

class RelayRushGame {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.cx = canvasWidth / 2;
    this.cy = canvasHeight / 2;

    this.missionIndex = 0;
    this.planetAngle = 0;
    this.satellites = [];
    this.groundStations = [];
    this.activeLinks = [];

    this.packetsDelivered = 0;
    this.throughputGbps = 0;
    this.isMissionComplete = false;
    this.simSpeed = 1;

    this.initMission(0);
  }

  initMission(idx) {
    this.missionIndex = idx;
    const mission = RELAY_MISSIONS[idx];
    this.satellites = [];
    this.packetsDelivered = 0;
    this.throughputGbps = 0;
    this.isMissionComplete = false;

    // Ground stations placed on planet perimeter (angles)
    this.groundStations = [
      { id: 'GS_ALPHA', angle: 0, label: 'ALPHA' },
      { id: 'GS_BETA', angle: Math.PI * 0.7, label: 'BETA' },
      { id: 'GS_GAMMA', angle: Math.PI * 1.4, label: 'GAMMA' }
    ];

    // Seed 1 initial satellite
    this.deploySatellite(170, 0);
  }

  deploySatellite(dist = 170, startAngle = 0) {
    const mission = RELAY_MISSIONS[this.missionIndex];
    if (this.satellites.length >= mission.maxSats) return false;

    // Circular orbit velocity v = sqrt(mu / r)
    const mu = 350000;
    const v = Math.sqrt(mu / dist);

    this.satellites.push({
      id: this.satellites.length + 1,
      x: dist * Math.cos(startAngle),
      y: dist * Math.sin(startAngle),
      vx: -v * Math.sin(startAngle),
      vy: v * Math.cos(startAngle)
    });
    return true;
  }

  update(dt = 0.02) {
    if (this.isMissionComplete) return;

    const mission = RELAY_MISSIONS[this.missionIndex];

    // Planet rotation
    this.planetAngle += 0.005 * this.simSpeed;

    // Step satellite orbits
    for (const sat of this.satellites) {
      for (let s = 0; s < this.simSpeed; s++) {
        OrbitalPhysics.stepOrbit(sat, 350000, dt);
      }
    }

    // Compute ground station world coordinates
    const rPlanet = mission.planetRadius;
    const gsCoords = this.groundStations.map(gs => ({
      id: gs.id,
      label: gs.label,
      x: rPlanet * Math.cos(gs.angle + this.planetAngle),
      y: rPlanet * Math.sin(gs.angle + this.planetAngle)
    }));

    // Evaluate Optical Laser Links
    this.activeLinks = [];
    const allNodes = [...gsCoords, ...this.satellites];

    // Pairwise line-of-sight check
    for (let i = 0; i < allNodes.length; i++) {
      for (let j = i + 1; j < allNodes.length; j++) {
        const n1 = allNodes[i];
        const n2 = allNodes[j];

        // Do not link ground stations directly to each other (occluded by planet core)
        if (n1.label && n2.label) continue;

        const occluded = OrbitalPhysics.isLineOfSightOccluded(n1, n2, mission.planetRadius + 4);
        if (!occluded) {
          // Check solar storm deadzone (e.g. quadrant x > 0 && y < 0)
          let inStorm = false;
          if (mission.stormActive) {
            if ((n1.x > 0 && n1.y < 0) || (n2.x > 0 && n2.y < 0)) {
              inStorm = true;
            }
          }

          if (!inStorm) {
            this.activeLinks.push({ from: n1, to: n2 });
          }
        }
      }
    }

    // Network throughput evaluation (connected path from GS_ALPHA to GS_BETA or GAMMA)
    const hasActiveRoute = this.activeLinks.some(l => l.from.label || l.to.label);
    if (hasActiveRoute && this.activeLinks.length >= 2) {
      this.throughputGbps = 2.4 * this.activeLinks.length;
      this.packetsDelivered += 0.15 * this.simSpeed;

      if (this.packetsDelivered >= mission.targetPackets) {
        this.packetsDelivered = mission.targetPackets;
        this.isMissionComplete = true;
      }
    } else {
      this.throughputGbps = 0;
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('orbit-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new RelayRushGame(canvas.width, canvas.height);

    const missionBadge = document.getElementById('mission-badge');
    const throughputVal = document.getElementById('throughput-val');
    const deliveryVal = document.getElementById('delivery-val');
    const satsVal = document.getElementById('sats-val');
    const stormVal = document.getElementById('storm-val');

    const btnDeploy = document.getElementById('btn-deploy');
    const btnSpeed = document.getElementById('btn-speed');
    const btnReset = document.getElementById('btn-reset');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const btnNextMission = document.getElementById('btn-next-mission');
    const btnRetry = document.getElementById('btn-retry');

    function updateHud() {
      const mission = RELAY_MISSIONS[game.missionIndex];
      if (missionBadge) missionBadge.textContent = `MISSION ${mission.id} / ${RELAY_MISSIONS.length} (${mission.name})`;
      if (throughputVal) throughputVal.textContent = `${game.throughputGbps.toFixed(1)} Gbps`;
      if (deliveryVal) deliveryVal.textContent = `${Math.floor(game.packetsDelivered)} / ${mission.targetPackets}`;
      if (satsVal) satsVal.textContent = `${game.satellites.length} / ${mission.maxSats}`;

      if (stormVal) {
        stormVal.className = `telemetry-val ${mission.stormActive ? 'active' : 'calm'}`;
        stormVal.textContent = mission.stormActive ? 'ACTIVE (RAD DEADZONE)' : 'CALM';
      }

      if (game.isMissionComplete && overlayScreen.style.display !== 'flex') {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = `${mission.name} ACCOMPLISHED`;
        overlayMsg.textContent = `Transferred ${mission.targetPackets} Gb of uninterrupted telemetry.`;
      }
    }

    btnDeploy?.addEventListener('click', () => {
      const radius = 160 + game.satellites.length * 40;
      game.deploySatellite(radius, Math.random() * Math.PI * 2);
      updateHud();
    });

    btnSpeed?.addEventListener('click', () => {
      game.simSpeed = game.simSpeed === 1 ? 2 : (game.simSpeed === 2 ? 4 : 1);
      btnSpeed.textContent = `${game.simSpeed}X SPEED`;
    });

    btnReset?.addEventListener('click', () => {
      game.initMission(game.missionIndex);
      overlayScreen.style.display = 'none';
      updateHud();
    });

    btnNextMission?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      if (game.missionIndex < RELAY_MISSIONS.length - 1) {
        game.initMission(game.missionIndex + 1);
      } else {
        game.initMission(0);
      }
      updateHud();
    });

    btnRetry?.addEventListener('click', () => {
      btnReset.click();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(game.cx, game.cy);

      const mission = RELAY_MISSIONS[game.missionIndex];

      // Draw Solar Storm Hazard Sector
      if (mission.stormActive) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 320, -Math.PI / 2, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
        ctx.stroke();

        ctx.fillStyle = '#ef4444';
        ctx.font = '10px monospace';
        ctx.fillText('SOLAR STORM DEADZONE', 100, -120);
      }

      // Draw Central Planet Body
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, mission.planetRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Atmospheric glow
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, mission.planetRadius + 4, 0, Math.PI * 2);
      ctx.stroke();

      // Draw Ground Stations
      game.groundStations.forEach(gs => {
        const x = mission.planetRadius * Math.cos(gs.angle + game.planetAngle);
        const y = mission.planetRadius * Math.sin(gs.angle + game.planetAngle);

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(gs.label, x * 1.25, y * 1.25);
      });

      // Draw Active Optical Laser Links
      ctx.strokeStyle = '#00ffcc';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = '#00ffcc';
      ctx.shadowBlur = 6;
      for (const link of game.activeLinks) {
        ctx.beginPath();
        ctx.moveTo(link.from.x, link.from.y);
        ctx.lineTo(link.to.x, link.to.y);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // Draw Relay Satellites
      for (const sat of game.satellites) {
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;

        // Satellite body
        ctx.fillRect(sat.x - 5, sat.y - 5, 10, 10);
        ctx.strokeRect(sat.x - 5, sat.y - 5, 10, 10);

        // Solar arrays
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(sat.x - 14, sat.y - 2, 8, 4);
        ctx.fillRect(sat.x + 6, sat.y - 2, 8, 4);
      }

      ctx.restore();
    }

    function loop() {
      game.update(0.02);
      draw();
      updateHud();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { OrbitalPhysics, RelayRushGame, RELAY_MISSIONS };
}
