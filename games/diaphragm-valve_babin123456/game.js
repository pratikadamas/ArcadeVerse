(() => {
  const canvas = document.getElementById('tube-canvas');
  const ctx = canvas.getContext('2d');

  const STATIONS = ['Station A', 'Station B', 'Station C', 'Station D'];
  const NETWORKS = Array.from({ length: 12 }, (_, i) => ({
    targetIdx: i % 4
  }));

  const state = { netIdx: 0, v1: 0, v2: 0, canisterT: 0, moving: false };

  const el = {
    netLabel: document.getElementById('net-label'),
    targetVal: document.getElementById('target-val'),
    valveList: document.getElementById('valve-list'),
    btnDispatch: document.getElementById('btn-dispatch'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function renderValves() {
    el.valveList.innerHTML = '';
    [
      { label: `Junction 1: ${state.v1 === 0 ? 'UPPER' : 'LOWER'}`, toggle: () => { state.v1 = 1 - state.v1; } },
      { label: `Junction 2: ${state.v2 === 0 ? 'UPPER' : 'LOWER'}`, toggle: () => { state.v2 = 1 - state.v2; } }
    ].forEach((v) => {
      const btn = document.createElement('button');
      btn.className = 'btn secondary';
      btn.textContent = v.label;
      btn.addEventListener('click', () => { v.toggle(); renderValves(); });
      el.valveList.appendChild(btn);
    });
  }

  function loadNetwork(idx) {
    state.netIdx = idx; state.canisterT = 0; state.moving = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Route brass canister to ${STATIONS[NETWORKS[idx].targetIdx]}.`;
    el.netLabel.textContent = `${idx + 1} / ${NETWORKS.length}`;
    el.targetVal.textContent = STATIONS[NETWORKS[idx].targetIdx];
    renderValves();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Tubes
    ctx.strokeStyle = '#4c566a'; ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(60, 220); ctx.lineTo(260, 220);
    ctx.lineTo(440, 120); ctx.lineTo(660, 70);
    ctx.moveTo(440, 120); ctx.lineTo(660, 170);
    ctx.moveTo(260, 220); ctx.lineTo(440, 320); ctx.lineTo(660, 270);
    ctx.moveTo(440, 320); ctx.lineTo(660, 370);
    ctx.stroke();

    // Stations
    const target = NETWORKS[state.netIdx].targetIdx;
    [70, 170, 270, 370].forEach((y, i) => {
      ctx.fillStyle = i === target ? '#ebcb8b' : '#434c5e';
      ctx.fillRect(660, y - 16, 60, 32);
      ctx.fillStyle = i === target ? '#111318' : '#eceff4';
      ctx.font = '12px sans-serif';
      ctx.fillText(STATIONS[i].replace('Station ', 'Stn '), 668, y + 4);
    });

    // Canister
    if (state.moving) {
      state.canisterT = Math.min(1, state.canisterT + 0.025);
      const destIdx = state.v1 * 2 + state.v2;
      const destY = [70, 170, 270, 370][destIdx];
      const x = 60 + state.canisterT * 600;
      const y = state.canisterT < 0.35 ? 220 : 220 + ((destY - 220) * (state.canisterT - 0.35)) / 0.65;
      ctx.fillStyle = '#ebcb8b';
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
      if (state.canisterT >= 1) {
        state.moving = false;
        if (destIdx === target) {
          el.statusBanner.className = 'status-banner ok';
          el.statusBanner.textContent = `Delivered to ${STATIONS[target]}!`;
          el.btnNext.disabled = state.netIdx >= NETWORKS.length - 1;
        } else {
          el.statusBanner.className = 'status-banner bad';
          el.statusBanner.textContent = `Misrouted to ${STATIONS[destIdx]}. Adjust valves!`;
        }
      }
    }
    requestAnimationFrame(draw);
  }

  el.btnDispatch.addEventListener('click', () => { state.canisterT = 0; state.moving = true; });
  el.btnReset.addEventListener('click', () => loadNetwork(state.netIdx));
  el.btnNext.addEventListener('click', () => { if (state.netIdx < NETWORKS.length - 1) loadNetwork(state.netIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadNetwork(0);
  requestAnimationFrame(draw);
})();
