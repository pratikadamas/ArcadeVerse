(() => {
  'use strict';

  const canvas = document.getElementById('flumeCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const logsEl = document.getElementById('logsDisplay');
  const headEl = document.getElementById('headDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const hintBtn = document.getElementById('hintBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let head = 30;
  let logs = [];
  let nextOrder = 1;
  let showHint = false;
  let rafId = null;
  let lastTime = performance.now();

  function setupStage(lvl) {
    stage = lvl;
    head = 25;
    nextOrder = 1;
    showHint = false;
    logs = [];

    const count = 4 + Math.min(5, Math.floor((lvl + 1) / 2));
    for (let i = 0; i < count; i++) {
      logs.push({
        order: i + 1,
        x: 220 + ((i * 137 + lvl * 53) % 460),
        y: 120 + ((i * 79 + lvl * 31) % 210),
        angle: ((i * 41 + lvl * 17) % 100 - 50) * 0.015,
        len: 130 + (i % 3) * 20,
        thick: 24,
        cleared: false
      });
    }
    statusEl.textContent = `Jam ${stage}: Pull key log #1 first to open the V-trough sluice.`;
    updateHud();
  }

  function updateHud() {
    const remaining = logs.filter((l) => !l.cleared).length;
    stageEl.textContent = `${stage} / 10`;
    logsEl.textContent = String(remaining);
    headEl.textContent = `${Math.round(head)}%`;
    headEl.style.color = head < 75 ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function step(dt) {
    head = Math.min(100, head + (1.6 + stage * 0.35) * dt);
    if (head >= 100) {
      score = Math.max(0, score - 40);
      statusEl.textContent = 'Flume overtopped! Resetting current jam stage.';
      setupStage(stage);
    }
    updateHud();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Flume water trough
    ctx.fillStyle = '#075985';
    ctx.fillRect(0, 70, W, H - 140);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, W, 70);
    ctx.fillRect(0, H - 70, W, 70);

    // Water head bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(20, 22, W - 40, 20);
    ctx.fillStyle = head < 75 ? '#38bdf8' : '#ef4444';
    ctx.fillRect(20, 22, (W - 40) * (head / 100), 20);

    // Timber logs
    logs.forEach((l) => {
      if (l.cleared) return;
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.angle);
      const isKey = showHint && l.order === nextOrder;
      ctx.fillStyle = isKey ? '#f59e0b' : '#92400e';
      ctx.fillRect(-l.len / 2, -l.thick / 2, l.len, l.thick);
      ctx.strokeStyle = isKey ? '#fef08a' : '#451a03';
      ctx.lineWidth = isKey ? 3 : 2;
      ctx.strokeRect(-l.len / 2, -l.thick / 2, l.len, l.thick);

      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(l.order), 0, 0);
      ctx.restore();
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;

    let hit = null;
    for (let i = logs.length - 1; i >= 0; i--) {
      const l = logs[i];
      if (l.cleared) continue;
      if (Math.hypot(mx - l.x, my - l.y) < l.len * 0.45) {
        hit = l;
        break;
      }
    }
    if (!hit) return;

    if (hit.order === nextOrder) {
      hit.cleared = true;
      nextOrder += 1;
      head = Math.max(10, head - 14);
      score += 75 + stage * 10;
      showHint = false;
      if (logs.every((l) => l.cleared)) {
        score += 120;
        setupStage(stage >= 10 ? 1 : stage + 1);
      } else {
        statusEl.textContent = `Key log pulled! Next pull log #${nextOrder}.`;
        updateHud();
      }
    } else {
      head = Math.min(99, head + 10);
      score = Math.max(0, score - 15);
      statusEl.textContent = `Wrong log! That's #${hit.order} — look for key log #${nextOrder}.`;
      updateHud();
    }
  });

  hintBtn.addEventListener('click', () => { showHint = true; });
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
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
