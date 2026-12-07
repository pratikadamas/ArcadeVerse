(() => {
  const canvas = document.getElementById('dome-canvas');
  const ctx = canvas.getContext('2d');

  const GRADES = {
    alu: { name: 'Aluminum', cost: 8, strength: 1.0, color: '#94a3b8' },
    steel: { name: 'Steel', cost: 14, strength: 1.55, color: '#38bdf8' },
    ti: { name: 'Titanium', cost: 22, strength: 2.2, color: '#a78bfa' },
  };

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    targetWind: 70 + i * 9,
    minStruts: 9 + (i % 4) * 2,
    budget: 240 + i * 18,
  }));

  const state = {
    levelIdx: 0,
    nodes: [],
    struts: [],
    selectedNode: null,
    budget: 240,
    wind: 70,
    testing: false,
    testTime: 0,
    maxStress: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    struts: document.getElementById('hud-struts'),
    stress: document.getElementById('hud-stress'),
    budget: document.getElementById('hud-budget'),
    ctrlGrade: document.getElementById('ctrl-grade'),
    ctrlWind: document.getElementById('ctrl-wind'),
    valWind: document.getElementById('val-wind'),
    btnTest: document.getElementById('btn-test'),
    btnAuto: document.getElementById('btn-auto'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    targetDesc: document.getElementById('target-desc'),
    status: document.getElementById('status-banner'),
  };

  function buildNodes() {
    const baseY = 440;
    return [
      { id: 0, x: 140, y: baseY, fixed: true },
      { id: 1, x: 320, y: baseY, fixed: true },
      { id: 2, x: 520, y: baseY, fixed: true },
      { id: 3, x: 700, y: baseY, fixed: true },
      { id: 4, x: 220, y: 290, fixed: false },
      { id: 5, x: 420, y: 260, fixed: false },
      { id: 6, x: 620, y: 290, fixed: false },
      { id: 7, x: 320, y: 150, fixed: false },
      { id: 8, x: 520, y: 150, fixed: false },
      { id: 9, x: 420, y: 80, fixed: false },
    ];
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.nodes = buildNodes();
    state.struts = [];
    state.selectedNode = null;
    state.budget = lv.budget;
    state.wind = lv.targetWind;
    state.testing = false;
    state.maxStress = 0;
    state.won = false;
    els.ctrlWind.value = String(lv.targetWind);
    els.valWind.textContent = `${lv.targetWind} km/h`;
    els.btnNext.disabled = true;
    els.targetDesc.textContent = `Build at least ${lv.minStruts} struts and survive ${lv.targetWind} km/h wind below 95% stress.`;
    els.status.textContent = 'Click two hub nodes to place a triangulated strut.';
    updateHud();
  }

  function addStrut(a, b) {
    if (a === b) return;
    if (state.struts.some((s) => (s.a === a && s.b === b) || (s.a === b && s.b === a))) return;
    const grade = GRADES[els.ctrlGrade.value];
    if (state.budget < grade.cost) {
      els.status.textContent = 'Insufficient budget for this strut grade.';
      return;
    }
    state.budget -= grade.cost;
    state.struts.push({ a, b, grade: els.ctrlGrade.value, stress: 0 });
    updateHud();
  }

  function updateHud() {
    const lv = LEVELS[state.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.struts.textContent = `${state.struts.length} / ${lv.minStruts}`;
    els.stress.textContent = `${Math.round(state.maxStress)}%`;
    els.budget.textContent = String(state.budget);
  }

  canvas.addEventListener('click', (e) => {
    if (state.testing) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    let hit = null;
    for (const n of state.nodes) {
      if (Math.hypot(n.x - mx, n.y - my) < 22) {
        hit = n.id;
        break;
      }
    }
    if (hit === null) {
      state.selectedNode = null;
      return;
    }
    if (state.selectedNode === null) {
      state.selectedNode = hit;
    } else {
      addStrut(state.selectedNode, hit);
      state.selectedNode = null;
    }
  });

  els.ctrlWind.addEventListener('input', () => {
    state.wind = parseInt(els.ctrlWind.value, 10);
    els.valWind.textContent = `${state.wind} km/h`;
  });

  els.btnAuto.addEventListener('click', () => {
    const pairs = [
      [0, 4], [4, 1], [1, 5], [5, 2], [2, 6], [6, 3],
      [4, 5], [5, 6], [4, 7], [7, 5], [5, 8], [8, 6],
      [7, 8], [7, 9], [8, 9],
    ];
    for (const [a, b] of pairs) addStrut(a, b);
  });

  els.btnTest.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    if (state.struts.length < lv.minStruts) {
      els.status.textContent = `Need at least ${lv.minStruts} struts before wind testing.`;
      return;
    }
    state.testing = true;
    state.testTime = 0;
    state.maxStress = 0;
    els.status.textContent = 'Running wind-load simulation...';
  });

  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  let lastTime = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (state.testing) {
      state.testTime += dt;
      const lv = LEVELS[state.levelIdx];
      const windFactor = (state.wind / 100) * (1 + 0.15 * Math.sin(state.testTime * 7));
      let peak = 0;
      for (const s of state.struts) {
        const g = GRADES[s.grade];
        const len = Math.hypot(
          state.nodes[s.a].x - state.nodes[s.b].x,
          state.nodes[s.a].y - state.nodes[s.b].y
        );
        s.stress = Math.min(130, ((windFactor * len) / (g.strength * 2.1)) * (14 / Math.max(6, state.struts.length)));
        peak = Math.max(peak, s.stress);
      }
      state.maxStress = Math.max(state.maxStress, peak);
      updateHud();

      if (state.testTime >= 2.6) {
        state.testing = false;
        if (state.maxStress < 95 && state.wind >= lv.targetWind) {
          state.won = true;
          els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
          els.status.textContent = `Dome certified! Peak stress ${Math.round(state.maxStress)}%.`;
        } else {
          els.status.textContent = `Overstressed (${Math.round(state.maxStress)}%). Upgrade struts or add triangulation.`;
        }
      }
    }

    draw();
    requestAnimationFrame(tick);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#080d14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Ground line
    ctx.strokeStyle = '#263549';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, 440);
    ctx.lineTo(780, 440);
    ctx.stroke();

    // Struts
    for (const s of state.struts) {
      const a = state.nodes[s.a];
      const b = state.nodes[s.b];
      ctx.strokeStyle = state.testing
        ? s.stress > 95 ? '#f87171' : s.stress > 65 ? '#fbbf24' : '#34d399'
        : GRADES[s.grade].color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Hub nodes
    for (const n of state.nodes) {
      ctx.fillStyle = n.id === state.selectedNode ? '#fbbf24' : n.fixed ? '#34d399' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
