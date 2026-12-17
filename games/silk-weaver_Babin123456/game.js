(function () {
  'use strict';

  const canvas = document.getElementById('sw-canvas');
  const ctx = canvas.getContext('2d');
  const courseEl = document.getElementById('sw-course');
  const scoreEl = document.getElementById('sw-score');
  const modal = document.getElementById('sw-modal');

  const N = 40;
  let yPts = new Float64Array(N).fill(240);
  let vPts = new Float64Array(N);
  let course = 1;
  let crests = 0;
  let runner = { x: 60, y: 200, vy: 0 };

  function resetCourse() {
    yPts.fill(240);
    vPts.fill(0);
    runner = { x: 60, y: 200, vy: 0 };
  }

  function tick() {
    for (let i = 1; i < N - 1; i++) {
      const force = (yPts[i - 1] + yPts[i + 1] - 2 * yPts[i]) * 0.25 + (240 - yPts[i]) * 0.04;
      vPts[i] = (vPts[i] + force) * 0.92;
    }
    for (let i = 1; i < N - 1; i++) yPts[i] += vPts[i];

    runner.vy += 0.35;
    runner.y += runner.vy;
    const idx = Math.max(0, Math.min(N - 1, Math.floor((runner.x / canvas.width) * N)));
    if (runner.y >= yPts[idx] - 10) {
      runner.y = yPts[idx] - 10;
      runner.vy = Math.min(0, runner.vy);
      vPts[idx] += 2.2;
    }

    if (runner.x > canvas.width - 36) {
      course = (course % 10) + 1;
      crests++;
      resetCourse();
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Goal spire
    ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
    ctx.fillRect(canvas.width - 36, 0, 36, canvas.height);

    // Silk ribbon
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * canvas.width;
      if (i === 0) ctx.moveTo(x, yPts[i]);
      else ctx.lineTo(x, yPts[i]);
    }
    ctx.stroke();

    // Runner
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(runner.x, runner.y, 10, 0, Math.PI * 2);
    ctx.fill();

    courseEl.textContent = `Spire ${course} / 10`;
    scoreEl.textContent = `Crests: ${crests}`;
    requestAnimationFrame(tick);
  }

  function pulseJump() {
    const idx = Math.max(1, Math.min(N - 2, Math.floor((runner.x / canvas.width) * N)));
    vPts[idx] -= 18;
    runner.vy = -8.5;
  }

  document.getElementById('sw-pulse-btn').addEventListener('click', pulseJump);
  document.getElementById('sw-reset-btn').addEventListener('click', resetCourse);
  document.getElementById('sw-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sw-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') runner.x = Math.max(20, runner.x - 18);
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') runner.x = Math.min(canvas.width - 20, runner.x + 18);
    else if (e.code === 'Space') { e.preventDefault(); pulseJump(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  tick();
})();
