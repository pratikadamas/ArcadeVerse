'use strict';

(() => {
  const canvas = document.getElementById('ae-canvas');
  const ctx = canvas.getContext('2d');

  const hudChamber = document.getElementById('hud-chamber');
  const hudBpm = document.getElementById('hud-bpm');
  const hudRefs = document.getElementById('hud-refs');
  const hudChimes = document.getElementById('hud-chimes');
  const banner = document.getElementById('ae-banner');
  const modal = document.getElementById('ae-modal');

  const COLS = 14;
  const ROWS = 9;
  const CELL = 60;

  const SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];

  let audioCtx = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (audioCtx && audioCtx.state !== 'closed') {
          try { audioCtx.close(); } catch (_) {}
        }
        audioCtx = null;
      }
    });
  }
  function playTone(freq, dur = 0.25, type = 'sine') {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (_) {}
  }

  function makeChamber(idx) {
    const bpm = 110 + (idx % 4) * 10;
    const maxRefs = 4 + Math.floor(idx / 3);
    const emitters = [{ gx: 1, gy: 4, dx: 1, dy: 0 }];
    const chimes = [
      { gx: 11, gy: 2 + (idx % 3), freq: SCALE[idx % SCALE.length], hit: false },
      { gx: 8 + (idx % 4), gy: 7 - (idx % 2), freq: SCALE[(idx + 2) % SCALE.length], hit: false }
    ];
    if (idx >= 5) {
      chimes.push({ gx: 5, gy: 1, freq: SCALE[(idx + 4) % SCALE.length], hit: false });
    }
    const blocks = [];
    if (idx >= 2) blocks.push({ gx: 6, gy: 4 });
    if (idx >= 4) blocks.push({ gx: 9, gy: 4 });
    return { bpm, maxRefs, emitters, chimes, blocks };
  }

  let chamberIdx = 0;
  let chamber = null;
  let reflectors = new Map(); // "gx,gy" -> '/' | '\\'
  let pulses = [];
  let playing = false;
  let beatTimer = 0;
  let solved = false;

  function loadChamber(idx) {
    chamberIdx = (idx + 12) % 12;
    chamber = makeChamber(chamberIdx);
    reflectors.clear();
    pulses = [];
    playing = false;
    beatTimer = 0;
    solved = false;
    banner.classList.add('hidden');
    document.getElementById('btn-play').textContent = 'Play Pulse';
    updateHUD();
  }

  function updateHUD() {
    hudChamber.textContent = `${chamberIdx + 1} / 12`;
    hudBpm.textContent = String(chamber.bpm);
    hudRefs.textContent = `${reflectors.size} / ${chamber.maxRefs}`;
    const hitCount = chamber.chimes.filter(c => c.hit).length;
    hudChimes.textContent = `${hitCount} / ${chamber.chimes.length}`;
  }

  function emitPulses() {
    chamber.chimes.forEach(c => { c.hit = false; });
    for (const em of chamber.emitters) {
      pulses.push({
        x: em.gx * CELL + CELL / 2,
        y: em.gy * CELL + CELL / 2,
        dx: em.dx,
        dy: em.dy,
        speed: 300,
        lastCell: `${em.gx},${em.gy}`
      });
    }
    playTone(196, 0.08, 'triangle');
  }

  function update(dt) {
    if (playing && !solved) {
      const beatInterval = 60 / chamber.bpm;
      beatTimer += dt;
      if (beatTimer >= beatInterval) {
        beatTimer -= beatInterval;
        emitPulses();
      }
    }

    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.x += p.dx * p.speed * dt;
      p.y += p.dy * p.speed * dt;

      if (p.x < 0 || p.x >= canvas.width || p.y < 0 || p.y >= canvas.height) {
        pulses.splice(i, 1);
        continue;
      }

      const gx = Math.floor(p.x / CELL);
      const gy = Math.floor(p.y / CELL);
      const key = `${gx},${gy}`;

      if (key !== p.lastCell) {
        const cx = gx * CELL + CELL / 2;
        const cy = gy * CELL + CELL / 2;
        if (Math.hypot(p.x - cx, p.y - cy) < 12) {
          p.lastCell = key;

          if (chamber.blocks.some(b => b.gx === gx && b.gy === gy)) {
            pulses.splice(i, 1);
            continue;
          }

          const ref = reflectors.get(key);
          if (ref === '/') {
            const ndx = -p.dy;
            const ndy = -p.dx;
            p.dx = ndx; p.dy = ndy;
            p.x = cx; p.y = cy;
            playTone(520, 0.06, 'sine');
          } else if (ref === '\\') {
            const ndx = p.dy;
            const ndy = p.dx;
            p.dx = ndx; p.dy = ndy;
            p.x = cx; p.y = cy;
            playTone(620, 0.06, 'sine');
          }

          for (const ch of chamber.chimes) {
            if (ch.gx === gx && ch.gy === gy && !ch.hit) {
              ch.hit = true;
              playTone(ch.freq, 0.35, 'sine');
            }
          }
        }
      }
    }

    if (!solved && chamber.chimes.every(c => c.hit)) {
      solved = true;
      playing = false;
      banner.innerHTML = `<div>Harmonic Unison!</div><div style="font-size:0.95rem;color:#e2e8f0">Chamber ${chamberIdx + 1} Solved — Click Next</div>`;
      banner.classList.remove('hidden');
    }

    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Grid
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, canvas.height); ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(canvas.width, y * CELL); ctx.stroke();
    }

    // Blocks
    for (const b of chamber.blocks) {
      ctx.fillStyle = '#1e1b2e';
      ctx.fillRect(b.gx * CELL + 6, b.gy * CELL + 6, CELL - 12, CELL - 12);
      ctx.strokeStyle = '#475569';
      ctx.strokeRect(b.gx * CELL + 6, b.gy * CELL + 6, CELL - 12, CELL - 12);
    }

    // Emitters
    for (const em of chamber.emitters) {
      const cx = em.gx * CELL + CELL / 2;
      const cy = em.gy * CELL + CELL / 2;
      ctx.fillStyle = '#a78bfa';
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chimes
    for (const ch of chamber.chimes) {
      const cx = ch.gx * CELL + CELL / 2;
      const cy = ch.gy * CELL + CELL / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fillStyle = ch.hit ? 'rgba(34, 197, 94, 0.3)' : 'rgba(56, 189, 248, 0.18)';
      ctx.fill();
      ctx.strokeStyle = ch.hit ? '#22c55e' : '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Reflectors
    reflectors.forEach((type, key) => {
      const [gx, gy] = key.split(',').map(Number);
      const x0 = gx * CELL + 12;
      const y0 = gy * CELL + 12;
      const x1 = (gx + 1) * CELL - 12;
      const y1 = (gy + 1) * CELL - 12;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      if (type === '/') {
        ctx.moveTo(x0, y1); ctx.lineTo(x1, y0);
      } else {
        ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      }
      ctx.stroke();
    });

    // Pulses
    for (const p of pulses) {
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor((((e.clientX - rect.left) / rect.width) * canvas.width) / CELL);
    const gy = Math.floor((((e.clientY - rect.top) / rect.height) * canvas.height) / CELL);
    const key = `${gx},${gy}`;

    if (chamber.emitters.some(em => em.gx === gx && em.gy === gy)) return;
    if (chamber.chimes.some(c => c.gx === gx && c.gy === gy)) return;
    if (chamber.blocks.some(b => b.gx === gx && b.gy === gy)) return;

    const cur = reflectors.get(key);
    if (!cur) {
      if (reflectors.size < chamber.maxRefs) reflectors.set(key, '/');
    } else if (cur === '/') {
      reflectors.set(key, '\\');
    } else {
      reflectors.delete(key);
    }
    updateHUD();
  });

  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor((((e.clientX - rect.left) / rect.width) * canvas.width) / CELL);
    const gy = Math.floor((((e.clientY - rect.top) / rect.height) * canvas.height) / CELL);
    reflectors.delete(`${gx},${gy}`);
    updateHUD();
  });

  function togglePlay() {
    playing = !playing;
    document.getElementById('btn-play').textContent = playing ? 'Stop' : 'Play Pulse';
    if (playing) emitPulses();
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { togglePlay(); e.preventDefault(); }
    if (e.code === 'KeyR') loadChamber(chamberIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadChamber(chamberIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadChamber(chamberIdx + 1));
  document.getElementById('btn-play').addEventListener('click', togglePlay);
  document.getElementById('btn-reset').addEventListener('click', () => loadChamber(chamberIdx));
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

  loadChamber(0);
  requestAnimationFrame(loop);
})();
