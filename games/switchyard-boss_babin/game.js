'use strict';

(() => {
  const canvas = document.getElementById('sb-canvas');
  const ctx = canvas.getContext('2d');

  const hudLevel = document.getElementById('hud-level');
  const hudRouted = document.getElementById('hud-routed');
  const hudScore = document.getElementById('hud-score');
  const hudMult = document.getElementById('hud-mult');
  const banner = document.getElementById('sb-banner');
  const modal = document.getElementById('sb-modal');

  const COLORS = {
    blue: '#38bdf8',
    red: '#f43f5e',
    green: '#22c55e',
    amber: '#f59e0b'
  };

  function makeLevel(idx) {
    // 12 progressive dispatch layouts
    const speedBase = 68 + idx * 5;
    const nodes = [
      { id: 0, x: 70, y: 180, type: 'entry' },
      { id: 1, x: 70, y: 360, type: 'entry' },
      { id: 2, x: 250, y: 180, type: 'switch', state: 0, branches: [3, 4] },
      { id: 3, x: 470, y: 120, type: 'signal', green: true, next: 6 },
      { id: 4, x: 470, y: 270, type: 'switch', state: 0, branches: [6, 7] },
      { id: 5, x: 250, y: 360, type: 'switch', state: 0, branches: [4, 8] },
      { id: 6, x: 700, y: 120, type: 'switch', state: 0, branches: [9, 10] },
      { id: 7, x: 700, y: 270, type: 'signal', green: true, next: 10 },
      { id: 8, x: 470, y: 420, type: 'signal', green: true, next: 11 },
      { id: 9, x: 890, y: 120, type: 'platform', color: 'blue' },
      { id: 10, x: 890, y: 270, type: 'platform', color: 'red' },
      { id: 11, x: 890, y: 420, type: 'platform', color: 'green' }
    ];

    const edges = [
      [0, 2], [1, 5],
      [2, 3], [2, 4],
      [3, 6],
      [4, 6], [4, 7],
      [5, 4], [5, 8],
      [6, 9], [6, 10],
      [7, 10],
      [8, 11]
    ];

    const trainDefs = [
      { entry: 0, color: 'blue', delay: 0.5, speed: speedBase, express: idx >= 2, timer: 18 },
      { entry: 1, color: 'red', delay: 2.2, speed: speedBase * 0.92, express: false, timer: 25 }
    ];
    if (idx >= 3) trainDefs.push({ entry: 0, color: 'green', delay: 5.5, speed: speedBase * 1.05, express: idx >= 6, timer: 20 });
    if (idx >= 7) trainDefs.push({ entry: 1, color: 'blue', delay: 8.5, speed: speedBase * 1.1, express: true, timer: 18 });

    return { nodes, edges, trainDefs };
  }

  let levelIdx = 0;
  let level = null;
  let trains = [];
  let score = 0;
  let mult = 1.0;
  let routedCount = 0;
  let totalTrains = 0;
  let elapsed = 0;
  let paused = false;
  let gameOver = false;

  function loadLevel(idx) {
    levelIdx = (idx + 12) % 12;
    level = makeLevel(levelIdx);
    trains = level.trainDefs.map((d, i) => ({
      id: i,
      color: d.color,
      from: d.entry,
      to: getNextNode(d.entry),
      t: 0,
      speed: d.speed,
      delay: d.delay,
      active: false,
      done: false,
      cars: 3,
      express: d.express,
      timer: d.timer,
      x: level.nodes[d.entry].x,
      y: level.nodes[d.entry].y
    }));
    routedCount = 0;
    totalTrains = trains.length;
    elapsed = 0;
    paused = false;
    gameOver = false;
    banner.classList.add('hidden');
    updateHUD();
  }

  function getNextNode(nodeId) {
    const n = level.nodes[nodeId];
    if (!n) return null;
    if (n.type === 'switch') return n.branches[n.state];
    if (n.type === 'signal') return n.next;
    if (n.type === 'entry') {
      const edge = level.edges.find(e => e[0] === nodeId);
      return edge ? edge[1] : null;
    }
    return null;
  }

  function updateHUD() {
    hudLevel.textContent = `${levelIdx + 1} / 12`;
    hudRouted.textContent = `${routedCount} / ${totalTrains}`;
    hudScore.textContent = String(Math.round(score));
    hudMult.textContent = `${mult.toFixed(1)}x`;
  }

  function update(dt) {
    if (paused || gameOver) return;
    elapsed += dt;

    for (const tr of trains) {
      if (tr.done) continue;
      if (!tr.active) {
        if (elapsed >= tr.delay) tr.active = true;
        continue;
      }

      if (tr.express) tr.timer = Math.max(0, tr.timer - dt);

      const nFrom = level.nodes[tr.from];
      const nTo = level.nodes[tr.to];
      if (!nFrom || !nTo) continue;

      // Hold at red signal
      if (nTo.type === 'signal' && !nTo.green && tr.t > 0.82) {
        continue;
      }

      const segLen = Math.hypot(nTo.x - nFrom.x, nTo.y - nFrom.y) || 1;
      tr.t += (tr.speed * dt) / segLen;
      tr.x = nFrom.x + (nTo.x - nFrom.x) * Math.min(1, tr.t);
      tr.y = nFrom.y + (nTo.y - nFrom.y) * Math.min(1, tr.t);

      if (tr.t >= 1) {
        if (nTo.type === 'platform') {
          tr.done = true;
          routedCount++;
          if (nTo.color === tr.color) {
            const bonus = tr.express && tr.timer > 0 ? 150 : 100;
            score += bonus * mult;
            mult = Math.min(4.0, mult + 0.2);
          } else {
            mult = 1.0;
            score = Math.max(0, score - 50);
          }
          if (routedCount >= totalTrains) {
            gameOver = true;
            banner.innerHTML = `<div>Level ${levelIdx + 1} Complete!</div><div style="font-size:0.95rem;color:#e2e8f0">Score: ${Math.round(score)} — Click Next or Press R</div>`;
            banner.classList.remove('hidden');
          }
        } else {
          tr.from = tr.to;
          tr.to = getNextNode(tr.from);
          tr.t = 0;
        }
      }
    }

    // Block / Head-on Collision Detection
    for (let i = 0; i < trains.length; i++) {
      const a = trains[i];
      if (!a.active || a.done) continue;
      for (let j = i + 1; j < trains.length; j++) {
        const b = trains[j];
        if (!b.active || b.done) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < 22) {
          gameOver = true;
          mult = 1.0;
          banner.innerHTML = `<div style="color:#f43f5e">Collision Derailment!</div><div style="font-size:0.95rem;color:#e2e8f0">Press R or Reset to retry</div>`;
          banner.classList.remove('hidden');
        }
      }
    }

    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Track edges
    for (const [u, v] of level.edges) {
      const a = level.nodes[u];
      const b = level.nodes[v];
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Highlight active switch routes
    level.nodes.forEach((n, idx) => {
      if (n.type === 'switch') {
        const target = level.nodes[n.branches[n.state]];
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(n.x, n.y);
        ctx.lineTo(n.x + (target.x - n.x) * 0.35, n.y + (target.y - n.y) * 0.35);
        ctx.stroke();

        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(n.x, n.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f1115';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx), n.x, n.y);
      } else if (n.type === 'signal') {
        ctx.fillStyle = n.green ? '#22c55e' : '#ef4444';
        ctx.beginPath();
        ctx.arc(n.x, n.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (n.type === 'platform') {
        ctx.fillStyle = COLORS[n.color];
        ctx.fillRect(n.x - 24, n.y - 16, 48, 32);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.strokeRect(n.x - 24, n.y - 16, 48, 32);
      }
    });

    // Trains (locomotive + wagon cars)
    for (const tr of trains) {
      if (!tr.active || tr.done) continue;
      const nFrom = level.nodes[tr.from];
      const nTo = level.nodes[tr.to];
      const ang = nTo ? Math.atan2(nTo.y - nFrom.y, nTo.x - nFrom.x) : 0;

      for (let c = tr.cars - 1; c >= 0; c--) {
        const cx = tr.x - Math.cos(ang) * c * 18;
        const cy = tr.y - Math.sin(ang) * c * 18;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.fillStyle = c === 0 ? COLORS[tr.color] : '#cbd5e1';
        ctx.fillRect(-8, -6, 16, 12);
        ctx.strokeStyle = '#0f1115';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-8, -6, 16, 12);
        ctx.restore();
      }

      if (tr.express) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`EXP ${Math.ceil(tr.timer)}s`, tr.x - 16, tr.y - 14);
      }
    }
  }

  canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    for (const n of level.nodes) {
      if (Math.hypot(mx - n.x, my - n.y) < 20) {
        if (n.type === 'switch') n.state = (n.state + 1) % n.branches.length;
        if (n.type === 'signal') n.green = !n.green;
      }
    }
  });

  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { paused = !paused; e.preventDefault(); }
    if (e.code === 'KeyR') loadLevel(levelIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
    if (e.key >= '1' && e.key <= '9') {
      const idx = parseInt(e.key, 10);
      const n = level.nodes[idx];
      if (n && n.type === 'switch') n.state = (n.state + 1) % n.branches.length;
    }
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(levelIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(levelIdx + 1));
  document.getElementById('btn-pause').addEventListener('click', () => { paused = !paused; });
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(levelIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  loadLevel(0);
  requestAnimationFrame(loop);
})();
