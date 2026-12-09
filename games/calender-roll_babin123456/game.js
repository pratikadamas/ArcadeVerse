(() => {
  const canvas = document.getElementById('roll-canvas');
  const ctx = canvas.getContext('2d');

  const GRADES = Array.from({ length: 10 }, (_, i) => ({
    targetGloss: 65 + i * 3,
    idealCrown: 40 + (i % 5) * 10
  }));

  const state = { gradeIdx: 0, nip: 120, crown: 50, tension: 60, phase: 0 };

  const el = {
    gradeLabel: document.getElementById('grade-label'),
    glossVal: document.getElementById('gloss-val'),
    tensVal: document.getElementById('tens-val'),
    nipSlider: document.getElementById('nip-slider'),
    crownSlider: document.getElementById('crown-slider'),
    tensSlider: document.getElementById('tens-slider'),
    nipReadout: document.getElementById('nip-readout'),
    crownReadout: document.getElementById('crown-readout'),
    tensReadout: document.getElementById('tens-readout'),
    btnRun: document.getElementById('btn-run'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function calcGloss() {
    return Math.round(35 + state.nip * 0.35 - Math.abs(state.crown - GRADES[state.gradeIdx].idealCrown) * 0.2);
  }

  function loadGrade(idx) {
    state.gradeIdx = idx;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Target Gloss: ${GRADES[idx].targetGloss} GU (tolerance +/- 4 GU).`;
    updateHUD();
  }

  function updateHUD() {
    el.gradeLabel.textContent = `${state.gradeIdx + 1} / ${GRADES.length}`;
    el.glossVal.textContent = `${calcGloss()} GU`;
    el.tensVal.textContent = state.tension > 88 ? 'WEB BREAK RISK' : 'SAFE';
    el.nipReadout.textContent = `${state.nip}`;
    el.crownReadout.textContent = `${state.crown}`;
    el.tensReadout.textContent = `${state.tension}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    state.phase = (state.phase + 0.08) % (Math.PI * 2);

    // Top & bottom calender rolls
    ctx.fillStyle = '#64748b';
    ctx.beginPath(); ctx.arc(380, 145, 65, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(380, 295, 65, 0, Math.PI * 2); ctx.fill();

    // Paper web
    ctx.strokeStyle = state.tension > 88 ? '#ef4444' : '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(40, 220);
    ctx.lineTo(720, 220);
    ctx.stroke();

    requestAnimationFrame(draw);
  }

  el.nipSlider.addEventListener('input', (e) => { state.nip = Number(e.target.value); updateHUD(); });
  el.crownSlider.addEventListener('input', (e) => { state.crown = Number(e.target.value); updateHUD(); });
  el.tensSlider.addEventListener('input', (e) => { state.tension = Number(e.target.value); updateHUD(); });

  el.btnRun.addEventListener('click', () => {
    const g = GRADES[state.gradeIdx];
    const gloss = calcGloss();
    if (state.tension > 88) {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'Web snapped! Lower dancer tension below 88%.';
    } else if (Math.abs(gloss - g.targetGloss) <= 4) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Grade passed! Gloss ${gloss} GU.`;
      el.btnNext.disabled = state.gradeIdx >= GRADES.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Gloss ${gloss} GU vs target ${g.targetGloss} GU. Adjust nip/crown.`;
    }
  });

  el.btnReset.addEventListener('click', () => loadGrade(0));
  el.btnNext.addEventListener('click', () => { if (state.gradeIdx < GRADES.length - 1) loadGrade(state.gradeIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadGrade(0);
  requestAnimationFrame(draw);
})();
