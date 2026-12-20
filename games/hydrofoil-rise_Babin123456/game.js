(() => {
  'use strict';

  const canvas = document.getElementById('foilCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const gateEl = document.getElementById('gateDisplay');
  const heightEl = document.getElementById('heightDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const aoaSlider = document.getElementById('aoaSlider');
  const aoaVal = document.getElementById('aoaVal');
  const trimUpBtn = document.getElementById('trimUpBtn');
  const trimDownBtn = document.getElementById('trimDownBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const WATER_Y = 300;
  const BOAT_X = 200;

  let stage = 1;
  let gatesCleared = 0;
  let score = 0;
  let boatY = 225;
  let vy = 0;
  let waveTime = 0;
  let gates = [];
  let wake = [];
  let rafId = null;
  let lastTime = performance.now();

  function spawnGate(xOffset) {
    const gapH = Math.max(72, 110 - stage * 3);
    const centerY = 165 + Math.random() * 90;
    gates.push({
      x: xOffset,
      y: centerY,
      h: gapH,
      scored: false
    });
  }

  function setupStage(lvl) {
    stage = lvl;
    gatesCleared = 0;
    boatY = 225;
    vy = 0;
    gates = [];
    wake = [];
    spawnGate(W + 80);
    spawnGate(W + 420);
    statusEl.textContent = `Course ${stage}: Keep foil flying smoothly through 6 altitude gates.`;
    updateHud();
  }

  function updateHud() {
    const rideM = Math.max(0, (WATER_Y - boatY) / 60);
    stageEl.textContent = `${stage} / 10`;
    gateEl.textContent = `${gatesCleared} / 6`;
    heightEl.textContent = `${rideM.toFixed(1)} m`;
    scoreEl.textContent = `${score}`;
  }

  function setAoA(val) {
    const clamped = Math.max(-6, Math.min(14, val));
    aoaSlider.value = String(clamped);
    aoaVal.textContent = String(clamped);
  }

  function step(dt) {
    waveTime += dt * (2.2 + stage * 0.25);
    const aoa = parseInt(aoaSlider.value, 10);
    const lift = aoa * 24;
    const gravity = 85;
    const drag = vy * 2.1;

    vy += (gravity - lift - drag) * dt;
    boatY = Math.max(95, Math.min(WATER_Y + 10, boatY + vy * dt));

    if (boatY >= WATER_Y + 4) {
      statusEl.textContent = 'Hull touchdown! Increase Foil AoA to climb back onto the foil.';
      vy = -25;
    } else if (boatY <= 105) {
      statusEl.textContent = 'Foil ventilation near surface! Reduce AoA to stay hooked up.';
    }

    wake.push({ x: BOAT_X - 24, y: boatY + 26 });
    wake = wake.map((p) => ({ x: p.x - (165 + stage * 14) * dt, y: p.y })).filter((p) => p.x > 0);

    const speed = 165 + stage * 14;
    gates.forEach((g) => {
      g.x -= speed * dt;
      if (!g.scored && g.x < BOAT_X) {
        g.scored = true;
        if (Math.abs(boatY - g.y) <= g.h / 2) {
          gatesCleared += 1;
          score += 100 + stage * 15;
          statusEl.textContent = `Clean gate! ${6 - gatesCleared} remaining on course ${stage}.`;
          if (gatesCleared >= 6) {
            setupStage(stage >= 10 ? 1 : stage + 1);
            return;
          }
        } else {
          score = Math.max(0, score - 20);
          statusEl.textContent = 'Missed altitude gate — anticipate lift lag slightly earlier.';
        }
        updateHud();
      }
    });

    gates = gates.filter((g) => g.x > -40);
    if (gates.length < 2) {
      const lastX = gates.length ? gates[gates.length - 1].x : W;
      spawnGate(Math.max(W + 60, lastX + 340));
    }

    updateHud();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Horizon & water swells
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 20) {
      const y = WATER_Y + Math.sin(x * 0.02 + waveTime) * (5 + stage * 0.8);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Wake line
    if (wake.length > 1) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      wake.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // Slalom altitude gates
    gates.forEach((g) => {
      ctx.fillStyle = g.scored ? 'rgba(148, 163, 184, 0.25)' : 'rgba(74, 222, 128, 0.2)';
      ctx.strokeStyle = g.scored ? '#94a3b8' : '#4ade80';
      ctx.lineWidth = 3;
      ctx.fillRect(g.x - 10, g.y - g.h / 2, 20, g.h);
      ctx.strokeRect(g.x - 10, g.y - g.h / 2, 20, g.h);
    });

    // Hydrofoil strut & wing
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(BOAT_X, boatY + 8);
    ctx.lineTo(BOAT_X, boatY + 52);
    ctx.stroke();
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(BOAT_X - 24, boatY + 48, 48, 6);

    // Hull
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(BOAT_X - 42, boatY);
    ctx.lineTo(BOAT_X + 46, boatY);
    ctx.lineTo(BOAT_X + 26, boatY + 14);
    ctx.lineTo(BOAT_X - 36, boatY + 14);
    ctx.closePath();
    ctx.fill();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  aoaSlider.addEventListener('input', () => { aoaVal.textContent = aoaSlider.value; });
  trimUpBtn.addEventListener('click', () => setAoA(parseInt(aoaSlider.value, 10) + 2));
  trimDownBtn.addEventListener('click', () => setAoA(parseInt(aoaSlider.value, 10) - 2));
  resetBtn.addEventListener('click', () => { score = 0; setAoA(4); setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'w') { e.preventDefault(); setAoA(parseInt(aoaSlider.value, 10) + 1); }
    if (e.key === 'ArrowDown' || e.key === 's') { e.preventDefault(); setAoA(parseInt(aoaSlider.value, 10) - 1); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  setupStage(1);
  rafId = requestAnimationFrame(loop);
})();
