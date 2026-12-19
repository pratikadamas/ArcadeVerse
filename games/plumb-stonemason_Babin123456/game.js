(() => {
  const canvas = document.getElementById('masonCanvas');
  const ctx = canvas.getContext('2d');
  const courseEl = document.getElementById('courseDisplay');
  const plumbEl = document.getElementById('plumbDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const bedSlider = document.getElementById('bedSlider');
  const shimSlider = document.getElementById('shimSlider');
  const bedVal = document.getElementById('bedVal');
  const shimVal = document.getElementById('shimVal');
  const setBtn = document.getElementById('setBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let course = 1;
  let score = 0;
  let stoneTilt = 3.5;

  function setupCourse(lvl) {
    stoneTilt = (lvl % 2 === 0 ? 1 : -1) * (1.5 + (lvl % 5) * 1.1);
    updateHud();
    draw();
  }

  function getNetTilt() {
    return stoneTilt + parseFloat(shimSlider.value);
  }

  function updateHud() {
    const net = getNetTilt();
    courseEl.textContent = `${course} / 10`;
    plumbEl.textContent = `${net.toFixed(1)} deg`;
    plumbEl.style.color = Math.abs(net) <= 0.5 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const bed = parseInt(bedSlider.value, 10);
    const net = getNetTilt();

    // Base course
    ctx.fillStyle = '#57534e';
    ctx.fillRect(150, 320, 600, 90);

    // Lime-putty mortar bed
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(220, 320 - bed * 1.5, 460, bed * 1.5);

    // Upper ashlar block
    ctx.save();
    ctx.translate(W / 2, 260);
    ctx.rotate((net * Math.PI) / 180);
    ctx.fillStyle = '#a8a29e';
    ctx.fillRect(-200, -55, 400, 110);
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 3;
    ctx.strokeRect(-200, -55, 400, 110);
    ctx.restore();

    // Brass plumb bob
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(190, 60);
    ctx.lineTo(190, 310);
    ctx.stroke();
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(182, 310);
    ctx.lineTo(198, 310);
    ctx.lineTo(190, 330);
    ctx.closePath();
    ctx.fill();
  }

  function setBlock() {
    const net = Math.abs(getNetTilt());
    const bed = parseInt(bedSlider.value, 10);
    if (net <= 0.5 && bed >= 5 && bed <= 8) {
      score += 120 + course * 15;
      course = course >= 10 ? 1 : course + 1;
      setupCourse(course);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  bedSlider.addEventListener('input', () => { bedVal.textContent = bedSlider.value; draw(); });
  shimSlider.addEventListener('input', () => { shimVal.textContent = parseFloat(shimSlider.value).toFixed(1); updateHud(); draw(); });
  setBtn.addEventListener('click', setBlock);
  resetBtn.addEventListener('click', () => { course = 1; score = 0; setupCourse(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); setBlock(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupCourse(1);
})();
