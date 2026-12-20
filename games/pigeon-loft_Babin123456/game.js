(() => {
  'use strict';

  const canvas = document.getElementById('loftCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const homedEl = document.getElementById('homedDisplay');
  const windEl = document.getElementById('windDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const headingSlider = document.getElementById('headingSlider');
  const speedSlider = document.getElementById('speedSlider');
  const headingVal = document.getElementById('headingVal');
  const speedVal = document.getElementById('speedVal');
  const releaseBtn = document.getElementById('releaseBtn');
  const audioBtn = document.getElementById('audioBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const LOFT_X = 72;
  const COOP_X = W - 78;
  const TARGET_Y = H / 2;

  let stage = 1;
  let score = 0;
  let homed = 0;
  let goal = 6;
  let wind = 6;
  let birds = [];
  let thermals = [];
  let particles = [];
  let soundEnabled = true;
  let audioCtx = null;
  let rafId = null;
  let lastTime = performance.now();
  let cooldown = 0;
  let phase = 0;

  function playTone(freq, dur, type) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (_) {}
  }

  function setupStage(lvl) {
    stage = lvl;
    homed = 0;
    goal = 5 + Math.min(5, Math.floor((lvl + 1) / 2));
    wind = (lvl % 2 === 0 ? -1 : 1) * (5 + (lvl % 5) * 3.5);
    birds = [];
    particles = [];
    thermals = [];

    const count = 2 + Math.min(4, Math.floor(lvl / 2));
    for (let i = 0; i < count; i++) {
      thermals.push({
        x: 240 + (i / Math.max(1, count - 1)) * 410,
        baseY: 110 + (i % 2) * 240,
        amp: 65 + (i % 3) * 25,
        speed: 1.0 + lvl * 0.14 + (i % 2) * 0.3,
        phase: i * 1.4,
        r: 36 + (i % 2) * 10
      });
    }
    updateHud();
    statusEl.textContent = `Stage ${stage}: Counter ${wind >= 0 ? '+' : ''}${wind.toFixed(1)} kt crosswind and dodge ${count} predator thermals.`;
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    homedEl.textContent = `${homed} / ${goal}`;
    windEl.textContent = `${wind >= 0 ? '+' : ''}${wind.toFixed(1)} kt`;
    scoreEl.textContent = `${score}`;
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      particles.push({
        x, y,
        vx: Math.cos(a) * (40 + Math.random() * 50),
        vy: Math.sin(a) * (40 + Math.random() * 50),
        life: 0.45,
        color
      });
    }
  }

  function releasePigeon() {
    if (cooldown > 0) return;
    cooldown = 0.35;
    const hdgDeg = parseFloat(headingSlider.value);
    const pace = parseFloat(speedSlider.value);
    const rad = (hdgDeg * Math.PI) / 180;
    const baseSpeed = 165 * pace;
    birds.push({
      x: LOFT_X + 24,
      y: TARGET_Y,
      vx: Math.cos(rad) * baseSpeed,
      vy: Math.sin(rad) * baseSpeed + wind * 5.2,
      trail: []
    });
    playTone(520, 0.08, 'triangle');
  }

  function step(dt) {
    phase += dt;
    if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);

    thermals.forEach((th) => {
      th.y = th.baseY + Math.sin(phase * th.speed + th.phase) * th.amp;
    });

    const nextBirds = [];
    for (const b of birds) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 18) b.trail.shift();

      let hitHazard = false;
      for (const th of thermals) {
        if (Math.hypot(b.x - th.x, b.y - th.y) < th.r + 6) {
          hitHazard = true;
          break;
        }
      }

      if (hitHazard) {
        score = Math.max(0, score - 25);
        spawnBurst(b.x, b.y, '#f87171');
        statusEl.textContent = 'Hawk thermal intercepted a pigeon! Adjust release timing.';
        playTone(180, 0.22, 'sawtooth');
        updateHud();
        continue;
      }

      if (b.x >= COOP_X - 16) {
        if (Math.abs(b.y - TARGET_Y) <= 54) {
          homed += 1;
          score += 100 + stage * 15;
          spawnBurst(COOP_X, b.y, '#4ade80');
          playTone(740, 0.14, 'sine');
          if (homed >= goal) {
            const nextStage = stage >= 10 ? 1 : stage + 1;
            setupStage(nextStage);
            return;
          }
          statusEl.textContent = `Clean arrival! ${goal - homed} more pigeons needed.`;
        } else {
          score = Math.max(0, score - 15);
          spawnBurst(COOP_X, b.y, '#f59e0b');
          statusEl.textContent = 'Missed the hilltop coop — trim your heading to offset wind.';
          playTone(260, 0.14, 'square');
        }
        updateHud();
        continue;
      }

      if (b.y > 16 && b.y < H - 16) {
        nextBirds.push(b);
      } else {
        score = Math.max(0, score - 10);
        updateHud();
      }
    }
    birds = nextBirds;

    particles = particles.filter((p) => p.life > 0);
    particles.forEach((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    });
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Subtle ridge contour lines
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 60; y < H; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Wind-corrected preview arc
    const hdgDeg = parseFloat(headingSlider.value);
    const pace = parseFloat(speedSlider.value);
    const rad = (hdgDeg * Math.PI) / 180;
    const vx = Math.cos(rad) * 165 * pace;
    const vy = Math.sin(rad) * 165 * pace + wind * 5.2;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.setLineDash([7, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(LOFT_X + 24, TARGET_Y);
    const tEnd = (COOP_X - (LOFT_X + 24)) / Math.max(10, vx);
    ctx.lineTo(COOP_X, TARGET_Y + vy * tEnd);
    ctx.stroke();
    ctx.setLineDash([]);

    // Valley loft & hilltop coop
    ctx.fillStyle = '#334155';
    ctx.fillRect(24, TARGET_Y - 46, 54, 92);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(COOP_X - 8, TARGET_Y - 54, 34, 108);

    // Predator thermal rings
    thermals.forEach((th) => {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(th.x, th.y, th.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Flying pigeons
    birds.forEach((b) => {
      if (b.trail.length > 1) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        b.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
      ctx.fill();
    });

    // Particles
    particles.forEach((p) => {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    });
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  headingSlider.addEventListener('input', () => { headingVal.textContent = headingSlider.value; });
  speedSlider.addEventListener('input', () => { speedVal.textContent = parseFloat(speedSlider.value).toFixed(1); });
  releaseBtn.addEventListener('click', releasePigeon);
  audioBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    audioBtn.textContent = `Sound: ${soundEnabled ? 'On' : 'Off'}`;
  });
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); releasePigeon(); }
    if (e.key === 'ArrowRight' || e.key === 'd') {
      headingSlider.value = String(Math.min(35, parseInt(headingSlider.value, 10) + 2));
      headingVal.textContent = headingSlider.value;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a') {
      headingSlider.value = String(Math.max(-35, parseInt(headingSlider.value, 10) - 2));
      headingVal.textContent = headingSlider.value;
    }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
    }
  });

  setupStage(1);
  rafId = requestAnimationFrame(loop);
})();
