'use strict';

(() => {
  const canvas = document.getElementById('wt-canvas');
  const ctx = canvas.getContext('2d');

  const hudCourse = document.getElementById('hud-course');
  const hudGate = document.getElementById('hud-gate');
  const hudSpeed = document.getElementById('hud-speed');
  const hudEff = document.getElementById('hud-eff');
  const hudTime = document.getElementById('hud-time');
  const banner = document.getElementById('wt-banner');
  const modal = document.getElementById('wt-modal');

  const COURSES = [
    {
      name: 'Harbor Beat',
      windAngle: -Math.PI / 2,
      windSpeed: 14,
      start: { x: 480, y: 520, heading: -Math.PI / 3 },
      gates: [
        { x: 340, y: 380, r: 28 },
        { x: 620, y: 260, r: 28 },
        { x: 360, y: 150, r: 28 },
        { x: 520, y: 80, r: 30 }
      ]
    },
    {
      name: 'Crosswind Reach',
      windAngle: 0,
      windSpeed: 16,
      start: { x: 120, y: 480, heading: -Math.PI / 4 },
      gates: [
        { x: 340, y: 340, r: 28 },
        { x: 560, y: 200, r: 28 },
        { x: 780, y: 320, r: 28 },
        { x: 840, y: 120, r: 30 }
      ]
    },
    {
      name: 'Leeward Slalom',
      windAngle: Math.PI / 2,
      windSpeed: 15,
      start: { x: 480, y: 80, heading: Math.PI / 2 },
      gates: [
        { x: 300, y: 200, r: 28 },
        { x: 650, y: 310, r: 28 },
        { x: 340, y: 430, r: 28 },
        { x: 520, y: 530, r: 30 }
      ]
    },
    {
      name: 'Gusty Channel',
      windAngle: -Math.PI * 0.65,
      windSpeed: 18,
      start: { x: 180, y: 520, heading: -Math.PI / 2 },
      gates: [
        { x: 240, y: 320, r: 26 },
        { x: 480, y: 180, r: 26 },
        { x: 720, y: 290, r: 26 },
        { x: 760, y: 100, r: 30 }
      ]
    },
    {
      name: 'Triangle Regatta',
      windAngle: -Math.PI / 2,
      windSpeed: 15,
      start: { x: 480, y: 520, heading: -Math.PI / 4 },
      gates: [
        { x: 220, y: 300, r: 26 },
        { x: 480, y: 100, r: 26 },
        { x: 740, y: 300, r: 26 },
        { x: 480, y: 500, r: 30 }
      ]
    },
    {
      name: 'Tempest Sprint',
      windAngle: -Math.PI * 0.35,
      windSpeed: 20,
      start: { x: 140, y: 520, heading: -Math.PI / 3 },
      gates: [
        { x: 420, y: 420, r: 26 },
        { x: 320, y: 220, r: 26 },
        { x: 640, y: 140, r: 26 },
        { x: 840, y: 260, r: 30 }
      ]
    }
  ];

  const keys = {};
  let courseIdx = 0;
  let elapsed = 0;
  let finished = false;
  let wakeParticles = [];

  const boat = {
    x: 480,
    y: 520,
    vx: 0,
    vy: 0,
    heading: -Math.PI / 2,
    sailAngle: 0.4, // relative to hull
    gateIdx: 0,
    efficiency: 0,
    inIrons: false
  };

  const ghost = {
    x: 480,
    y: 520,
    heading: -Math.PI / 2,
    gateIdx: 0,
    speed: 92
  };

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function loadCourse(idx) {
    courseIdx = (idx + COURSES.length) % COURSES.length;
    const c = COURSES[courseIdx];
    boat.x = c.start.x;
    boat.y = c.start.y;
    boat.vx = 0;
    boat.vy = 0;
    boat.heading = c.start.heading;
    boat.sailAngle = 0.45;
    boat.gateIdx = 0;
    boat.efficiency = 0;
    boat.inIrons = false;

    ghost.x = c.start.x + 18;
    ghost.y = c.start.y;
    ghost.heading = c.start.heading;
    ghost.gateIdx = 0;

    elapsed = 0;
    finished = false;
    wakeParticles = [];
    banner.classList.add('hidden');
  }

  function updatePhysics(dt) {
    if (finished) return;
    elapsed += dt;

    const c = COURSES[courseIdx];
    // Shifting wind gust
    const gust = Math.sin(elapsed * 0.7) * 0.14;
    const trueWindAngle = c.windAngle + gust;
    const trueWindSpeed = c.windSpeed + Math.sin(elapsed * 1.1) * 2.5;

    // Rudder & Sail controls
    const turnRate = 2.1;
    if (keys['KeyA'] || keys['ArrowLeft']) boat.heading -= turnRate * dt;
    if (keys['KeyD'] || keys['ArrowRight']) boat.heading += turnRate * dt;
    boat.heading = normAngle(boat.heading);

    const trimRate = 1.6;
    if (keys['KeyW'] || keys['ArrowUp']) boat.sailAngle = Math.max(0.1, boat.sailAngle - trimRate * dt);
    if (keys['KeyS'] || keys['ArrowDown']) boat.sailAngle = Math.min(1.45, boat.sailAngle + trimRate * dt);

    // Apparent wind vector = TrueWind - BoatVelocity
    const twx = Math.cos(trueWindAngle) * trueWindSpeed * 8;
    const twy = Math.sin(trueWindAngle) * trueWindSpeed * 8;
    const awx = twx - boat.vx;
    const awy = twy - boat.vy;
    const appWindAngle = Math.atan2(awy, awx);
    const appWindSpeed = Math.hypot(awx, awy);

    // Angle between boat heading and where wind is coming FROM
    const windFrom = normAngle(appWindAngle + Math.PI);
    const relWind = Math.abs(normAngle(windFrom - boat.heading));

    // No-go zone (< 35 deg)
    const noGoRad = (35 * Math.PI) / 180;
    boat.inIrons = relWind < noGoRad;

    // Optimal sail angle scales with relative wind
    const idealSail = Math.min(1.4, Math.max(0.15, relWind * 0.55));
    const trimError = Math.abs(boat.sailAngle - idealSail);
    const trimEff = Math.max(0.15, 1 - trimError * 1.1);

    // Polar speed curve: peak at broad reach (~110 deg)
    let polarFactor = 0;
    if (!boat.inIrons) {
      polarFactor = Math.sin(Math.min(Math.PI, relWind * 0.85)) * 1.15;
    }

    boat.efficiency = boat.inIrons ? 0 : Math.round(trimEff * 100);

    const thrust = appWindSpeed * polarFactor * trimEff * 0.95;
    const hx = Math.cos(boat.heading);
    const hy = Math.sin(boat.heading);

    // Keel-leeway decomposition: forward vs lateral drag
    const fwdSpeed = boat.vx * hx + boat.vy * hy;
    const latSpeed = -boat.vx * hy + boat.vy * hx;

    const newFwd = fwdSpeed + (thrust - fwdSpeed * 1.35) * dt;
    const newLat = latSpeed * Math.exp(-4.5 * dt); // high keel lateral resistance

    boat.vx = hx * newFwd - hy * newLat;
    boat.vy = hy * newFwd + hx * newLat;

    boat.x = Math.max(20, Math.min(canvas.width - 20, boat.x + boat.vx * dt));
    boat.y = Math.max(20, Math.min(canvas.height - 20, boat.y + boat.vy * dt));

    // Wake particles
    const speed = Math.hypot(boat.vx, boat.vy);
    if (speed > 18 && Math.random() < 0.65) {
      wakeParticles.push({
        x: boat.x - hx * 16 + (Math.random() - 0.5) * 6,
        y: boat.y - hy * 16 + (Math.random() - 0.5) * 6,
        life: 1.0,
        r: 2 + Math.random() * 2.5
      });
    }
    wakeParticles.forEach(p => { p.life -= dt * 0.9; p.r += dt * 4; });
    wakeParticles = wakeParticles.filter(p => p.life > 0);

    // Gate check
    const targetGate = c.gates[boat.gateIdx];
    if (targetGate && Math.hypot(boat.x - targetGate.x, boat.y - targetGate.y) < targetGate.r + 12) {
      boat.gateIdx++;
      if (boat.gateIdx >= c.gates.length) {
        finished = true;
        const won = ghost.gateIdx < c.gates.length;
        banner.innerHTML = `<div>${won ? 'Regatta Victory!' : 'Finished!'}</div><div style="font-size:0.95rem;color:#e2e8f0">Time: ${elapsed.toFixed(1)}s — Press R or Next</div>`;
        banner.classList.remove('hidden');
      }
    }

    // AI Ghost Rival
    if (ghost.gateIdx < c.gates.length) {
      const gg = c.gates[ghost.gateIdx];
      const dx = gg.x - ghost.x;
      const dy = gg.y - ghost.y;
      const dist = Math.hypot(dx, dy);
      if (dist < gg.r + 10) {
        ghost.gateIdx++;
      } else {
        ghost.heading = Math.atan2(dy, dx);
        ghost.x += (dx / dist) * ghost.speed * dt;
        ghost.y += (dy / dist) * ghost.speed * dt;
      }
    }

    // HUD
    hudCourse.textContent = `${courseIdx + 1} / ${COURSES.length}`;
    hudGate.textContent = `${boat.gateIdx} / ${c.gates.length}`;
    hudSpeed.textContent = `${(speed * 0.12).toFixed(1)} kt`;
    hudEff.textContent = boat.inIrons ? 'IRONS' : `${boat.efficiency}%`;
    hudTime.textContent = `${elapsed.toFixed(1)}s`;
  }

  function draw() {
    const c = COURSES[courseIdx];
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Water grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 48) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    // Wind indicator (top-left)
    const gust = Math.sin(elapsed * 0.7) * 0.14;
    const twAngle = c.windAngle + gust;
    ctx.save();
    ctx.translate(58, 58);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.rotate(twAngle);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(18, 0); ctx.lineTo(10, -6); ctx.moveTo(18, 0); ctx.lineTo(10, 6); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText('TRUE WIND', 26, 102);

    // Wake particles
    wakeParticles.forEach(p => {
      ctx.fillStyle = `rgba(186, 230, 253, ${p.life * 0.35})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Buoy Gates
    c.gates.forEach((g, idx) => {
      const active = idx === boat.gateIdx;
      const passed = idx < boat.gateIdx;
      ctx.save();
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.strokeStyle = passed ? '#22c55e' : active ? '#fbbf24' : '#475569';
      ctx.lineWidth = active ? 3 : 1.5;
      ctx.setLineDash(active ? [] : [5, 5]);
      ctx.stroke();
      ctx.fillStyle = passed ? 'rgba(34,197,94,0.12)' : active ? 'rgba(251,191,36,0.14)' : 'rgba(71,85,105,0.08)';
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), g.x, g.y);
      ctx.restore();
    });

    // AI Ghost Boat
    ctx.save();
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.heading);
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-12, -8);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Player Boat
    ctx.save();
    ctx.translate(boat.x, boat.y);
    ctx.rotate(boat.heading);
    // Hull
    ctx.fillStyle = boat.inIrons ? '#ef4444' : '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.quadraticCurveTo(4, -10, -14, -7);
    ctx.lineTo(-14, 7);
    ctx.quadraticCurveTo(4, 10, 18, 0);
    ctx.fill();
    // Sail
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(4 - Math.cos(boat.sailAngle) * 22, Math.sin(boat.sailAngle) * 22);
    ctx.stroke();
    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    updatePhysics(dt);
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyR') loadCourse(courseIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-prev-course').addEventListener('click', () => loadCourse(courseIdx - 1));
  document.getElementById('btn-next-course').addEventListener('click', () => loadCourse(courseIdx + 1));
  document.getElementById('btn-reset').addEventListener('click', () => loadCourse(courseIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  loadCourse(0);
  requestAnimationFrame(loop);
})();
