(() => {
  const canvas = document.getElementById('tb-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('tb-level');
  const distEl = document.getElementById('tb-dist');
  const speedEl = document.getElementById('tb-speed');
  const scoreEl = document.getElementById('tb-score');
  const modal = document.getElementById('tb-modal');

  const keys = { left: false, right: false, pump: false };
  let level = 1;
  let distance = 0;
  let score = 0;
  let speed = 14;
  let playerX = 450;
  let playerY = 300;
  let vx = 0;
  let obstacles = [];
  let spawnTimer = 0;
  let lastTime = performance.now();

  function resetGame() {
    level = 1;
    distance = 0;
    score = 0;
    speed = 14;
    playerX = canvas.width / 2;
    playerY = 300;
    vx = 0;
    obstacles = [];
    spawnTimer = 0;
  }

  function spawnObstacle() {
    const types = ['sandbar', 'piling', 'log'];
    const type = types[Math.floor(Math.random() * types.length)];
    const w = type === 'sandbar' ? 110 : type === 'piling' ? 28 : 74;
    const h = type === 'sandbar' ? 32 : type === 'piling' ? 28 : 18;
    obstacles.push({
      x: 110 + Math.random() * (canvas.width - 220 - w),
      y: -40,
      w,
      h,
      type
    });
  }

  function update(dt) {
    const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    vx += steer * 920 * dt;
    vx *= Math.pow(0.08, dt);
    playerX = Math.max(95, Math.min(canvas.width - 95, playerX + vx * dt));

    const targetSpeed = keys.pump ? 22 + level * 0.9 : 14 + level * 0.7;
    speed += (targetSpeed - speed) * Math.min(1, dt * 3.5);
    playerY = 310 - (speed - 14) * 5;

    distance += speed * dt * 1.4;
    score += Math.round(speed * dt * 2.5);
    level = Math.min(10, 1 + Math.floor(distance / 280));

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
      spawnTimer = Math.max(0.45, 1.3 - level * 0.08);
    }

    for (let i = obstacles.length - 1; i >= 0; i -= 1) {
      const o = obstacles[i];
      o.y += speed * 14 * dt;
      const hit = Math.abs(playerX - (o.x + o.w / 2)) < o.w / 2 + 12 &&
                  Math.abs(playerY - (o.y + o.h / 2)) < o.h / 2 + 14;
      if (hit) {
        speed = Math.max(8, speed - 5);
        score = Math.max(0, score - 25);
        obstacles.splice(i, 1);
        continue;
      }
      if (o.y > canvas.height + 50) obstacles.splice(i, 1);
    }

    levelEl.textContent = `${level} / 10`;
    distEl.textContent = `${Math.floor(distance)} m`;
    speedEl.textContent = `${speed.toFixed(1)} kt`;
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Riverbanks
    ctx.fillStyle = '#1b3628';
    ctx.fillRect(0, 0, 75, canvas.height);
    ctx.fillRect(canvas.width - 75, 0, 75, canvas.height);

    // Bore crest foam band
    const grad = ctx.createLinearGradient(0, 220, 0, 390);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
    grad.addColorStop(0.5, 'rgba(186, 230, 253, 0.35)');
    grad.addColorStop(1, 'rgba(14, 165, 233, 0.1)');
    ctx.fillStyle = grad;
    ctx.fillRect(75, 230, canvas.width - 150, 150);

    // Obstacles
    obstacles.forEach((o) => {
      ctx.fillStyle = o.type === 'sandbar' ? '#b49464' : o.type === 'piling' ? '#94a3b8' : '#7c4a2d';
      ctx.fillRect(o.x, o.y, o.w, o.h);
    });

    // Surfer + wake
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(playerX - 18, playerY + 26);
    ctx.lineTo(playerX, playerY + 6);
    ctx.lineTo(playerX + 18, playerY + 26);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(playerX, playerY, 9, 20, vx * 0.0012, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') keys.pump = true;
    if (e.key === 'Escape') modal.hidden = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') keys.pump = false;
  });

  const bindHold = (id, prop) => {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', () => { keys[prop] = true; });
    el.addEventListener('pointerup', () => { keys[prop] = false; });
    el.addEventListener('pointerleave', () => { keys[prop] = false; });
  };
  bindHold('tb-left', 'left');
  bindHold('tb-right', 'right');
  bindHold('tb-pump', 'pump');

  document.getElementById('tb-restart-btn').addEventListener('click', resetGame);
  document.getElementById('tb-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('tb-close-modal').addEventListener('click', () => { modal.hidden = true; });

  resetGame();
  requestAnimationFrame(loop);
})();
