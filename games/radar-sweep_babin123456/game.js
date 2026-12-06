(() => {
  const canvas = document.getElementById('ppi-canvas');
  const ctx = canvas.getContext('2d');
  const CX = 300, CY = 300, R = 270;

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    aircraftCount: 4 + Math.floor(i / 2),
    clutterCount: 18 + i * 4,
    speed: 14 + i * 1.5,
  }));

  const state = {
    levelIdx: 0,
    sweepAngle: 0,
    rpm: 18,
    gate: 35,
    aircraft: [],
    clutter: [],
    selectedId: null,
    cleared: 0,
    conflicts: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    cleared: document.getElementById('hud-cleared'),
    conflicts: document.getElementById('hud-conflicts'),
    ctrlGate: document.getElementById('ctrl-gate'),
    ctrlRpm: document.getElementById('ctrl-rpm'),
    valGate: document.getElementById('val-gate'),
    valRpm: document.getElementById('val-rpm'),
    selInfo: document.getElementById('sel-info'),
    status: document.getElementById('status-banner'),
    btnLeft: document.getElementById('btn-left'),
    btnRight: document.getElementById('btn-right'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.cleared = 0;
    state.conflicts = 0;
    state.won = false;
    state.selectedId = null;
    els.btnNext.disabled = true;

    state.aircraft = Array.from({ length: lv.aircraftCount }, (_, k) => {
      const a = (k / lv.aircraftCount) * Math.PI * 2 + 0.3;
      const dist = 190 + (k % 2) * 45;
      return {
        id: `FLT-${101 + k}`,
        x: CX + Math.cos(a) * dist,
        y: CY + Math.sin(a) * dist,
        heading: a + Math.PI + (k % 2 === 0 ? 0.35 : -0.35),
        speed: lv.speed,
        rcs: 45 + (k % 3) * 18,
        phosphor: 1.0,
        landed: false,
      };
    });

    state.clutter = Array.from({ length: lv.clutterCount }, (_, k) => {
      const a = (k * 2.399) % (Math.PI * 2);
      const d = 60 + ((k * 37) % 190);
      return {
        x: CX + Math.cos(a) * d,
        y: CY + Math.sin(a) * d,
        strength: 20 + (k % 5) * 12,
      };
    });

    els.status.textContent = 'Vector all aircraft into the center 28px ILS ring.';
  }

  els.ctrlGate.addEventListener('input', () => {
    state.gate = parseInt(els.ctrlGate.value, 10);
    els.valGate.textContent = `${state.gate}%`;
  });
  els.ctrlRpm.addEventListener('input', () => {
    state.rpm = parseInt(els.ctrlRpm.value, 10);
    els.valRpm.textContent = `${state.rpm} RPM`;
  });
  els.btnLeft.addEventListener('click', () => {
    const ac = state.aircraft.find((a) => a.id === state.selectedId);
    if (ac) ac.heading -= (15 * Math.PI) / 180;
  });
  els.btnRight.addEventListener('click', () => {
    const ac = state.aircraft.find((a) => a.id === state.selectedId);
    if (ac) ac.heading += (15 * Math.PI) / 180;
  });
  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    let best = null;
    let bestD = 26;
    for (const ac of state.aircraft) {
      if (ac.landed) continue;
      const d = Math.hypot(ac.x - mx, ac.y - my);
      if (d < bestD) {
        bestD = d;
        best = ac;
      }
    }
    state.selectedId = best ? best.id : null;
    els.selInfo.textContent = best
      ? `${best.id} selected — Heading ${Math.round(((best.heading * 180) / Math.PI + 360) % 360)} deg`
      : 'Click a blip on the PPI scope to vector it.';
  });

  let lastTime = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const lv = LEVELS[state.levelIdx];

    state.sweepAngle = (state.sweepAngle + (state.rpm / 60) * Math.PI * 2 * dt) % (Math.PI * 2);

    for (const ac of state.aircraft) {
      if (ac.landed) continue;
      ac.x += Math.cos(ac.heading) * ac.speed * dt;
      ac.y += Math.sin(ac.heading) * ac.speed * dt;
      const ang = (Math.atan2(ac.y - CY, ac.x - CX) + Math.PI * 2) % (Math.PI * 2);
      if (Math.abs(ang - state.sweepAngle) < 0.16 && ac.rcs >= state.gate) {
        ac.phosphor = 1.0;
      } else {
        ac.phosphor = Math.max(0.15, ac.phosphor - dt * 0.35);
      }

      const distCenter = Math.hypot(ac.x - CX, ac.y - CY);
      if (distCenter < 28) {
        ac.landed = true;
        state.cleared += 1;
        if (state.cleared >= lv.aircraftCount) {
          state.won = true;
          els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
          els.status.textContent = 'All sector traffic safely vectored to ILS!';
        }
      } else if (distCenter > R) {
        ac.heading += Math.PI;
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.cleared.textContent = `${state.cleared} / ${lv.aircraftCount}`;
    els.conflicts.textContent = String(state.conflicts);

    draw();
    requestAnimationFrame(tick);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#040a07';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Range rings
    ctx.strokeStyle = '#123022';
    ctx.lineWidth = 1;
    for (let r = 60; r <= R; r += 70) {
      ctx.beginPath();
      ctx.arc(CX, CY, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(CX, CY, 28, 0, Math.PI * 2);
    ctx.stroke();

    // Sweep beam
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(CX + Math.cos(state.sweepAngle) * R, CY + Math.sin(state.sweepAngle) * R);
    ctx.stroke();

    // Clutter
    for (const c of state.clutter) {
      if (c.strength < state.gate) continue;
      ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
      ctx.fillRect(c.x - 2, c.y - 2, 4, 4);
    }

    // Aircraft blips
    for (const ac of state.aircraft) {
      if (ac.landed) continue;
      ctx.fillStyle = `rgba(34, 197, 94, ${ac.phosphor})`;
      ctx.beginPath();
      ctx.arc(ac.x, ac.y, ac.id === state.selectedId ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d7f7e6';
      ctx.font = '11px monospace';
      ctx.fillText(ac.id, ac.x + 9, ac.y + 4);
    }
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
