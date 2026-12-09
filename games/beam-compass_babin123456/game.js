(() => {
  const canvas = document.getElementById('draft-canvas');
  const ctx = canvas.getContext('2d');

  const BLUEPRINTS = Array.from({ length: 12 }, (_, i) => ({
    a: 100 + ((i * 25) % 110),
    b: 60 + ((i * 20) % 100),
    rot: (i * 15) % 180
  }));

  const state = {
    bpIdx: 0,
    a: 150,
    b: 90,
    rot: 0,
    theta: 0
  };

  const el = {
    bpLabel: document.getElementById('bp-label'),
    matchVal: document.getElementById('match-val'),
    aSlider: document.getElementById('a-slider'),
    bSlider: document.getElementById('b-slider'),
    rotSlider: document.getElementById('rot-slider'),
    aVal: document.getElementById('a-val'),
    bVal: document.getElementById('b-val'),
    rotVal: document.getElementById('rot-val'),
    btnCheck: document.getElementById('btn-check'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function calcMatch() {
    const bp = BLUEPRINTS[state.bpIdx];
    const errA = Math.abs(state.a - bp.a) / 220;
    const errB = Math.abs(state.b - bp.b) / 180;
    const errR = Math.min(Math.abs(state.rot - bp.rot), 180 - Math.abs(state.rot - bp.rot)) / 90;
    return Math.max(0, Math.round(100 * (1 - (errA + errB + errR) / 1.5)));
  }

  function loadBlueprint(idx) {
    state.bpIdx = idx;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Align the solid cyan curve with the dashed gold blueprint.';
    updateHUD();
  }

  function updateHUD() {
    el.bpLabel.textContent = `${state.bpIdx + 1} / ${BLUEPRINTS.length}`;
    el.matchVal.textContent = `${calcMatch()}%`;
    el.aVal.textContent = `${state.a}`;
    el.bVal.textContent = `${state.b}`;
    el.rotVal.textContent = `${state.rot}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const bp = BLUEPRINTS[state.bpIdx];

    // Blueprint ellipse
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((bp.rot * Math.PI) / 180);
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(0, 0, bp.a, bp.b, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // User trammel ellipse + shuttle
    state.theta = (state.theta + 0.03) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((state.rot * Math.PI) / 180);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, state.a, state.b, 0, 0, Math.PI * 2);
    ctx.stroke();

    const px = state.a * Math.cos(state.theta);
    const py = state.b * Math.sin(state.theta);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    requestAnimationFrame(draw);
  }

  el.aSlider.addEventListener('input', (e) => { state.a = Number(e.target.value); updateHUD(); });
  el.bSlider.addEventListener('input', (e) => { state.b = Number(e.target.value); updateHUD(); });
  el.rotSlider.addEventListener('input', (e) => { state.rot = Number(e.target.value); updateHUD(); });

  el.btnCheck.addEventListener('click', () => {
    const match = calcMatch();
    if (match >= 92) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Blueprint drafted (${match}% match)!`;
      el.btnNext.disabled = state.bpIdx >= BLUEPRINTS.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Match is ${match}% (need 92%+). Tune arms & rotation.`;
    }
  });

  el.btnReset.addEventListener('click', () => loadBlueprint(state.bpIdx));
  el.btnNext.addEventListener('click', () => {
    if (state.bpIdx < BLUEPRINTS.length - 1) loadBlueprint(state.bpIdx + 1);
  });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadBlueprint(0);
  requestAnimationFrame(draw);
})();
