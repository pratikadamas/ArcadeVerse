(() => {
  const canvas = document.getElementById('truss-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    trainTons: 75 + i * 10,
    minMembers: 9 + (i % 3) * 2,
  }));

  const state = {
    levelIdx: 0,
    nodes: [],
    members: [],
    selected: null,
    running: false,
    trainX: 80,
    peakLoad: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    members: document.getElementById('hud-members'),
    load: document.getElementById('hud-load'),
    btnRun: document.getElementById('btn-run'),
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
    return [
      { id: 0, x: 140, y: 340 },
      { id: 1, x: 310, y: 340 },
      { id: 2, x: 480, y: 340 },
      { id: 3, x: 650, y: 340 },
      { id: 4, x: 225, y: 210 },
      { id: 5, x: 395, y: 210 },
      { id: 6, x: 565, y: 210 },
    ];
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.nodes = buildNodes();
    state.members = [];
    state.selected = null;
    state.running = false;
    state.trainX = 80;
    state.peakLoad = 0;
    state.won = false;
    els.btnNext.disabled = true;
    els.targetDesc.textContent = `Span ${lv.id}: Carry ${lv.trainTons} t locomotive with >= ${lv.minMembers} members.`;
    els.status.textContent = 'Click two joints to place a girder member.';
  }

  function addMember(a, b) {
    if (a === b) return;
    if (state.members.some((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a))) return;
    state.members.push({ a, b, stress: 0 });
  }

  canvas.addEventListener('click', (e) => {
    if (state.running) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const hit = state.nodes.find((n) => Math.hypot(n.x - mx, n.y - my) < 20);
    if (!hit) { state.selected = null; return; }
    if (state.selected === null) state.selected = hit.id;
    else { addMember(state.selected, hit.id); state.selected = null; }
  });

  els.btnAuto.addEventListener('click', () => {
    [[0, 1], [1, 2], [2, 3], [0, 4], [4, 1], [1, 5], [5, 2], [2, 6], [6, 3], [4, 5], [5, 6]].forEach(([a, b]) => addMember(a, b));
  });

  els.btnRun.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    if (state.members.length < lv.minMembers) {
      els.status.textContent = `Need at least ${lv.minMembers} members before running the train.`;
      return;
    }
    state.running = true;
    state.trainX = 80;
    state.peakLoad = 0;
    els.status.textContent = 'Locomotive crossing span...';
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
    const lv = LEVELS[state.levelIdx];

    if (state.running) {
      state.trainX += 150 * dt;
      for (const m of state.members) {
        const mx = (state.nodes[m.a].x + state.nodes[m.b].x) * 0.5;
        const prox = Math.max(0.2, 1 - Math.abs(mx - state.trainX) / 260);
        m.stress = (lv.trainTons / Math.max(6, state.members.length)) * prox * 7.5;
        state.peakLoad = Math.max(state.peakLoad, m.stress);
      }
      if (state.trainX >= 740) {
        state.running = false;
        if (state.peakLoad < 95) {
          state.won = true;
          els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
          els.status.textContent = `Span passed! Peak load ${Math.round(state.peakLoad)}%.`;
        } else {
          els.status.textContent = `Overstressed (${Math.round(state.peakLoad)}%)! Add more triangulation.`;
        }
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.members.textContent = `${state.members.length} / ${lv.minMembers}`;
    els.load.textContent = `${Math.round(state.peakLoad)}%`;
    draw();
    requestAnimationFrame(tick);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#080d14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Canyon abutments
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 340, 140, 160);
    ctx.fillRect(650, 340, 190, 160);

    // Members
    for (const m of state.members) {
      const a = state.nodes[m.a], b = state.nodes[m.b];
      ctx.strokeStyle = state.running
        ? m.stress > 95 ? '#ef4444' : m.stress > 65 ? '#f59e0b' : '#34d399'
        : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Joints
    for (const n of state.nodes) {
      ctx.fillStyle = n.id === state.selected ? '#f59e0b' : '#e6eef8';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Locomotive
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(state.trainX - 30, 304, 60, 32);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
