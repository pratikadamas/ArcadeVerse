(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_wool-ball-friction-labyrinth_best_v1';
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var levelEl = document.getElementById('level');
  var livesEl = document.getElementById('lives');
  var overlayEl = document.getElementById('overlay');
  var overlayTitle = document.getElementById('overlay-title');
  var overlayMsg = document.getElementById('overlay-msg');
  var btnStart = document.getElementById('btn-start');
  var btnPause = document.getElementById('btn-pause');
  var btnReset = document.getElementById('btn-reset');

  var state = 'idle';
  var score = 0;
  var best = 0;
  var level = 1;
  var lives = 3;
  var rafId = 0;
  var lastTs = 0;
  var spawnTimer = 0;
  var pulseTimer = 0;
  var dpr = 1;
  var viewW = 960;
  var viewH = 540;

  var keys = { left: false, right: false, up: false, down: false, action: false };
  var player = { x: 480, y: 450, vx: 0, vy: 0, r: 18, speed: 320 };
  var targets = [];
  var hazards = [];
  var particles = [];

  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved) best = Math.max(0, parseInt(saved, 10) || 0);
  } catch (_err) {}

  function saveBest() {
    if (score > best) {
      best = score;
      try { localStorage.setItem(STORAGE_KEY, String(best)); } catch (_err) {}
    }
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    viewW = Math.max(320, Math.round(rect.width || 960));
    viewH = Math.max(180, Math.round(viewW * 9 / 16));
    dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    levelEl.textContent = String(level);
    livesEl.textContent = String(lives);
  }

  function setOverlay(show, title, msg) {
    overlayEl.hidden = !show;
    if (show) {
      overlayTitle.textContent = title;
      overlayMsg.textContent = msg;
    }
  }

  function emitParticles(x, y, color, count) {
    for (var i = 0; i < count; i += 1) {
      var a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      var sp = 60 + Math.random() * 140;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, maxLife: 0.45, color: color });
    }
  }

  function resetWorld() {
    score = 0; level = 1; lives = 3; spawnTimer = 0; pulseTimer = 0;
    targets = []; hazards = []; particles = [];
    player.x = viewW / 2; player.y = viewH * 0.8;
    updateHud();
  }

  function spawnEntity() {
    var isTarget = Math.random() < 0.62;
    var x = 28 + Math.random() * Math.max(40, viewW - 56);
    var speed = 90 + level * 22 + Math.random() * 70;
    if (isTarget) targets.push({ x: x, y: -20, vy: speed, r: 12 });
    else hazards.push({ x: x, y: -24, vy: speed * 1.1, r: 14 });
  }

  function step(dt) {
    var ax = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    var ay = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    player.x = Math.max(player.r, Math.min(viewW - player.r, player.x + ax * player.speed * dt));
    player.y = Math.max(player.r, Math.min(viewH - player.r, player.y + ay * player.speed * dt));
    if (keys.action && pulseTimer <= 0) { pulseTimer = 0.55; emitParticles(player.x, player.y, '#38bdf8', 10); }
    if (pulseTimer > 0) pulseTimer = Math.max(0, pulseTimer - dt);
    spawnTimer -= dt;
    if (spawnTimer <= 0) { spawnEntity(); spawnTimer = Math.max(0.28, 1.0 - level * 0.06); }
    for (var i = targets.length - 1; i >= 0; i -= 1) {
      var t = targets[i]; t.y += t.vy * dt;
      var dx = t.x - player.x, dy = t.y - player.y;
      var hitR = pulseTimer > 0.35 ? player.r + t.r + 36 : player.r + t.r;
      if (dx * dx + dy * dy <= hitR * hitR) {
        score += 10 * level; level = 1 + Math.floor(score / 120); saveBest();
        emitParticles(t.x, t.y, '#34d399', 8); targets.splice(i, 1); updateHud();
      } else if (t.y > viewH + 30) targets.splice(i, 1);
    }
    for (var j = hazards.length - 1; j >= 0; j -= 1) {
      var h = hazards[j]; h.y += h.vy * dt;
      var hx = h.x - player.x, hy = h.y - player.y;
      if (hx * hx + hy * hy <= (player.r + h.r) * (player.r + h.r)) {
        lives -= 1; emitParticles(h.x, h.y, '#f87171', 12); hazards.splice(j, 1); updateHud();
        if (lives <= 0) {
          state = 'gameover'; saveBest();
          setOverlay(true, 'Game Over', 'Final score: ' + score + '. Press Reset or Start to play again.');
        }
      } else if (h.y > viewH + 30) hazards.splice(j, 1);
    }
    for (var k = particles.length - 1; k >= 0; k -= 1) {
      var p = particles[k]; p.x += p.vx * dt; p.y += p.vy * dt; p.life += dt;
      if (p.life >= p.maxLife) particles.splice(k, 1);
    }
  }

  function render() {
    ctx.fillStyle = '#060b14'; ctx.fillRect(0, 0, viewW, viewH);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)'; ctx.lineWidth = 1;
    for (var gx = 0; gx < viewW; gx += 48) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, viewH); ctx.stroke(); }
    for (var gy = 0; gy < viewH; gy += 48) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(viewW, gy); ctx.stroke(); }
    if (pulseTimer > 0.3) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r + 36, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#34d399'; targets.forEach(function (t) { ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#f87171'; hazards.forEach(function (h) { ctx.fillRect(h.x - h.r, h.y - h.r, h.r * 2, h.r * 2); });
    particles.forEach(function (p) { ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife); ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); });
    ctx.globalAlpha = 1;
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)); lastTs = ts;
    if (state === 'playing') step(dt);
    render();
    rafId = window.requestAnimationFrame(loop);
  }

  function startGame() { if (state === 'gameover' || state === 'idle') resetWorld(); state = 'playing'; setOverlay(false); canvas.focus(); }
  function togglePause() {
    if (state === 'playing') { state = 'paused'; setOverlay(true, 'Paused', 'Press Pause or P to resume.'); }
    else if (state === 'paused') { state = 'playing'; setOverlay(false); }
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = true;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
    if (e.key === ' ') { e.preventDefault(); keys.action = true; if (state !== 'playing') startGame(); }
    if (e.key === 'p' || e.key === 'P') togglePause();
    if (e.key === 'r' || e.key === 'R') { resetWorld(); startGame(); }
  }

  function onKeyUp(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
    if (e.key === ' ') keys.action = false;
  }

  function destroy() {
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', resize);
    window.removeEventListener('ARCADEVERSE_TEARDOWN', destroy);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', resize);
  window.addEventListener('ARCADEVERSE_TEARDOWN', destroy);
  btnStart.addEventListener('click', startGame);
  btnPause.addEventListener('click', togglePause);
  btnReset.addEventListener('click', function () { resetWorld(); startGame(); });
  document.querySelectorAll('[data-dir]').forEach(function (btn) {
    var d = btn.getAttribute('data-dir');
    btn.addEventListener('pointerdown', function () { keys[d] = true; });
    btn.addEventListener('pointerup', function () { keys[d] = false; });
    btn.addEventListener('pointercancel', function () { keys[d] = false; });
  });

  resize(); updateHud();
  setOverlay(true, 'Wool Ball Friction Labyrinth', 'Press Start or Space to play.');
  rafId = window.requestAnimationFrame(loop);
})();
