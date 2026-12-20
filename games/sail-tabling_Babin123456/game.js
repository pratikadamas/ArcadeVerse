(() => {
  'use strict';

  const canvas = document.getElementById('sailCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const seamEl = document.getElementById('seamDisplay');
  const tensionEl = document.getElementById('tensionDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const tensionSlider = document.getElementById('tensionSlider');
  const tensionVal = document.getElementById('tensionVal');
  const stitchBtn = document.getElementById('stitchBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const HOLES = 8;

  let stage = 1;
  let stitched = 0;
  let score = 0;
  let needleX = 140;
  let needleDir = 1;
  let holes = [];
  let minTen = 40;
  let maxTen = 65;
  let rafId = null;
  let lastTime = performance.now();

  function setupStage(lvl) {
    stage = lvl;
    stitched = 0;
    minTen = 35 + (lvl >= 6 ? 15 : 0);
    maxTen = minTen + 25;
    holes = [];
    for (let i = 0; i < HOLES; i++) {
      holes.push({
        x: 150 + (i / (HOLES - 1)) * (W - 300),
        y: H / 2,
        done: false
      });
    }
    statusEl.textContent = `Sail ${stage}: Keep tension ${minTen}-${maxTen} N and stitch all 8 awl holes.`;
    updateHud();
  }

  function updateHud() {
    const t = parseInt(tensionSlider.value, 10);
    stageEl.textContent = `${stage} / 10`;
    seamEl.textContent = `${stitched} / ${HOLES}`;
    tensionEl.textContent = `${t} N`;
    tensionEl.style.color = t >= minTen && t <= maxTen ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function driveStitch() {
    const t = parseInt(tensionSlider.value, 10);
    if (t < minTen || t > maxTen) {
      score = Math.max(0, score - 15);
      statusEl.textContent = `Tension out of range (${minTen}-${maxTen} N) — adjust before stitching.`;
      updateHud();
      return;
    }

    const next = holes.find((h) => !h.done);
    if (!next) return;
    const dist = Math.abs(needleX - next.x);
    if (dist <= 44) {
      next.done = true;
      stitched += 1;
      score += 90 + Math.round((44 - dist) * 2);
      if (stitched >= HOLES) {
        score += 120;
        setupStage(stage >= 10 ? 1 : stage + 1);
      } else {
        statusEl.textContent = `Tight waxed-twine stitch! ${HOLES - stitched} left.`;
        updateHud();
      }
    } else {
      score = Math.max(0, score - 15);
      statusEl.textContent = 'Missed awl hole — watch the moving needle.';
      updateHud();
    }
  }

  function step(dt) {
    const speed = 155 + stage * 18;
    needleX += needleDir * speed * dt;
    if (needleX > W - 110 || needleX < 110) needleDir *= -1;
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Canvas sailcloth panel
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(80, 125, W - 160, 210);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(80, 200, W - 160, 60);

    // Awl seam line
    ctx.strokeStyle = '#64748b';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(110, H / 2);
    ctx.lineTo(W - 110, H / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Holes & stitched twine
    const nextHole = holes.find((h) => !h.done);
    holes.forEach((h, i) => {
      if (h.done && i > 0) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(holes[i - 1].x, holes[i - 1].y);
        ctx.lineTo(h.x, h.y);
        ctx.stroke();
      }
      ctx.fillStyle = h.done ? '#4ade80' : (h === nextHole ? '#f59e0b' : '#475569');
      ctx.beginPath();
      ctx.arc(h.x, h.y, h === nextHole ? 11 : 7, 0, Math.PI * 2);
      ctx.fill();
    });

    // Moving palm-thimble needle
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(needleX - 4, 155, 8, 150);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(needleX, H / 2, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  tensionSlider.addEventListener('input', () => { tensionVal.textContent = tensionSlider.value; updateHud(); });
  stitchBtn.addEventListener('click', driveStitch);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); driveStitch(); }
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
