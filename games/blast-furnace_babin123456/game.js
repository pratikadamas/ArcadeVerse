(() => {
  const canvas = document.getElementById('furnace-canvas');
  const ctx = canvas.getContext('2d');

  const CAMPAIGNS = Array.from({ length: 12 }, (_, i) => ({
    targetIron: 80 + i * 25
  }));

  const state = {
    campIdx: 0,
    temp: 1480,
    blast: 65,
    ironPool: 25,
    ironTapped: 0,
    slag: 20,
    layers: ['coke', 'ore', 'flux', 'coke', 'ore'],
    lastTime: performance.now()
  };

  const el = {
    campLabel: document.getElementById('camp-label'),
    tempVal: document.getElementById('temp-val'),
    ironVal: document.getElementById('iron-val'),
    slagVal: document.getElementById('slag-val'),
    blastSlider: document.getElementById('blast-slider'),
    blastReadout: document.getElementById('blast-readout'),
    btnCoke: document.getElementById('btn-coke'),
    btnOre: document.getElementById('btn-ore'),
    btnFlux: document.getElementById('btn-flux'),
    btnTapSlag: document.getElementById('btn-tap-slag'),
    btnTapIron: document.getElementById('btn-tap-iron'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadCampaign(idx) {
    state.campIdx = idx;
    state.temp = 1480;
    state.ironPool = 25;
    state.ironTapped = 0;
    state.slag = 20;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Target: Tap ${CAMPAIGNS[idx].targetIron}t pig iron.`;
    updateHUD();
  }

  function updateHUD() {
    el.campLabel.textContent = `${state.campIdx + 1} / ${CAMPAIGNS.length}`;
    el.tempVal.textContent = `${Math.round(state.temp)} C`;
    el.ironVal.textContent = `${Math.round(state.ironTapped)} / ${CAMPAIGNS[state.campIdx].targetIron} t`;
    el.slagVal.textContent = `${Math.round(state.slag)}%`;
    el.blastReadout.textContent = `${state.blast}`;
  }

  function charge(type) {
    state.layers.push(type);
    if (state.layers.length > 8) state.layers.shift();
    if (type === 'coke') state.temp += 35;
    if (type === 'ore') state.ironPool += 15;
    if (type === 'flux') state.slag = Math.max(0, state.slag - 8);
  }

  function step(dt) {
    state.temp += ((state.blast - 60) * 0.65) * dt;
    state.temp = Math.max(1100, Math.min(1800, state.temp));
    if (state.temp >= 1350) {
      state.ironPool = Math.min(100, state.ironPool + dt * 2.2);
      state.slag = Math.min(100, state.slag + dt * 2.8);
    }
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;

    // Furnace shaft
    ctx.fillStyle = '#292524';
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 80, 40);
    ctx.lineTo(cx + 80, 40);
    ctx.lineTo(cx + 130, 300);
    ctx.lineTo(cx + 100, 420);
    ctx.lineTo(cx - 100, 420);
    ctx.lineTo(cx - 130, 300);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Burden layers
    const colors = { coke: '#1c1917', ore: '#b91c1c', flux: '#d6d3d1' };
    state.layers.forEach((l, i) => {
      const y = 70 + i * 24;
      ctx.fillStyle = colors[l];
      ctx.fillRect(cx - 70, y, 140, 18);
    });

    // Molten iron & slag hearth
    ctx.fillStyle = '#f97316';
    ctx.fillRect(cx - 96, 416 - state.ironPool * 0.7, 192, state.ironPool * 0.7);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(cx - 96, 416 - state.ironPool * 0.7 - state.slag * 0.4, 192, state.slag * 0.4);

    requestAnimationFrame(draw);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  el.btnCoke.addEventListener('click', () => charge('coke'));
  el.btnOre.addEventListener('click', () => charge('ore'));
  el.btnFlux.addEventListener('click', () => charge('flux'));
  el.blastSlider.addEventListener('input', (e) => { state.blast = Number(e.target.value); });
  el.btnTapSlag.addEventListener('click', () => { state.slag = 0; });
  el.btnTapIron.addEventListener('click', () => {
    if (state.ironPool < 10) return;
    state.ironTapped += state.ironPool;
    state.ironPool = 0;
    if (state.ironTapped >= CAMPAIGNS[state.campIdx].targetIron) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Campaign tonnage achieved! Proceed to next campaign.';
      el.btnNext.disabled = state.campIdx >= CAMPAIGNS.length - 1;
    }
    updateHUD();
  });

  el.btnReset.addEventListener('click', () => loadCampaign(0));
  el.btnNext.addEventListener('click', () => {
    if (state.campIdx < CAMPAIGNS.length - 1) loadCampaign(state.campIdx + 1);
  });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadCampaign(0);
  requestAnimationFrame(draw);
  requestAnimationFrame(loop);
})();
