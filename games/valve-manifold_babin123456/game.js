(() => {
  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    targetPsi: 420 + i * 25,
  }));

  const state = {
    levelIdx: 0,
    he: false,
    chill: false,
    lox: false,
    rp1: false,
    tempK: 290,
    psi: 15,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    temp: document.getElementById('hud-temp'),
    psi: document.getElementById('hud-psi'),
    vHe: document.getElementById('v-he'),
    vChill: document.getElementById('v-chill'),
    vLox: document.getElementById('v-lox'),
    vRp1: document.getElementById('v-rp1'),
    btnIgnite: document.getElementById('btn-ignite'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.he = false;
    state.chill = false;
    state.lox = false;
    state.rp1 = false;
    state.tempK = 290;
    state.psi = 15;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Stand ${idx + 1}: Purge Helium, Chilldown < 100 K, Open Mains, Fire Ignition.`;
    syncUI();
  }

  function syncUI() {
    const lv = LEVELS[state.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.temp.textContent = `${Math.round(state.tempK)} K`;
    els.psi.textContent = `${Math.round(state.psi)} PSI`;

    els.vHe.textContent = `1. Helium Purge: ${state.he ? 'OPEN' : 'CLOSED'}`;
    els.vHe.classList.toggle('open', state.he);
    els.vChill.textContent = `2. LOX Chilldown: ${state.chill ? 'OPEN' : 'CLOSED'}`;
    els.vChill.classList.toggle('open', state.chill);
    els.vLox.textContent = `3. LOX Main: ${state.lox ? 'OPEN' : 'CLOSED'}`;
    els.vLox.classList.toggle('open', state.lox);
    els.vRp1.textContent = `4. RP-1 Main: ${state.rp1 ? 'OPEN' : 'CLOSED'}`;
    els.vRp1.classList.toggle('open', state.rp1);
  }

  els.vHe.addEventListener('click', () => { state.he = !state.he; syncUI(); });
  els.vChill.addEventListener('click', () => {
    if (!state.he) { els.status.textContent = 'Interlock: Open Helium Purge first!'; return; }
    state.chill = !state.chill;
    syncUI();
  });
  els.vLox.addEventListener('click', () => {
    if (state.tempK > 100) { els.status.textContent = 'Interlock: Chilldown LOX below 100 K first!'; return; }
    state.lox = !state.lox;
    syncUI();
  });
  els.vRp1.addEventListener('click', () => {
    if (!state.he) { els.status.textContent = 'Interlock: Purge Helium first!'; return; }
    state.rp1 = !state.rp1;
    syncUI();
  });

  els.btnIgnite.addEventListener('click', () => {
    if (state.lox && state.rp1 && state.tempK <= 100) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = 'Static fire nominal! Clean chamber ignition.';
    } else {
      els.status.textContent = 'Unsafe ignition! Complete purge, chilldown, and main valves.';
    }
  });

  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  setInterval(() => {
    if (state.chill) state.tempK = Math.max(90, state.tempK - 35);
    else state.tempK = Math.min(290, state.tempK + 8);
    if (state.he) state.psi = Math.min(LEVELS[state.levelIdx].targetPsi, state.psi + 45);
    syncUI();
  }, 400);

  loadLevel(0);
})();
