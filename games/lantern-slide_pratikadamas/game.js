(function () {
  'use strict';

  var PROGRAMS = [
    { name: 'Alpine Glacier Dawn', themeA: '#1e3a5f', themeB: '#f59e0b', shapeA: 'peaks', shapeB: 'sun' },
    { name: 'Phantasmagoria: Spectral Coach', themeA: '#1e1b4b', themeB: '#10b981', shapeA: 'arch', shapeB: 'orb' },
    { name: 'Voyage Along the Nile', themeA: '#78350f', themeB: '#0284c7', shapeA: 'pyramid', shapeB: 'sail' },
    { name: 'Vesuvius Nocturne', themeA: '#31102f', themeB: '#ef4444', shapeA: 'peaks', shapeB: 'flame' },
    { name: 'Crystal Palace Exhibition', themeA: '#0f172a', themeB: '#38bdf8', shapeA: 'arch', shapeB: 'dome' },
    { name: 'Polar Aurora Borealis', themeA: '#064e3b', themeB: '#a855f7', shapeA: 'waves', shapeB: 'rays' },
    { name: 'Venetian Canal Lanterns', themeA: '#1e293b', themeB: '#fbbf24', shapeA: 'arch', shapeB: 'orb' },
    { name: 'Observatory Transit of Venus', themeA: '#090d16', themeB: '#f97316', shapeA: 'dome', shapeB: 'sun' },
    { name: 'Subterranean Grotto Echoes', themeA: '#134e4a', themeB: '#2dd4bf', shapeA: 'peaks', shapeB: 'waves' },
    { name: 'Grand Finale: Celestial Orrery', themeA: '#1e1b4b', themeB: '#fde047', shapeA: 'orb', shapeB: 'rays' }
  ];

  var CUES = [
    { label: 'Lens A Solo (Iris 0%, Focus 55%)', targetIris: 0, targetRack: 55 },
    { label: 'Dissolving View (Iris 50%, Focus 70%)', targetIris: 50, targetRack: 70 },
    { label: 'Lens B Solo (Iris 100%, Focus 60%)', targetIris: 100, targetRack: 60 },
    { label: 'Curtain Fade (Iris 50%, Focus 50%)', targetIris: 50, targetRack: 50 }
  ];

  var canvas = document.getElementById('ls-canvas');
  var ctx = canvas.getContext('2d');
  var oxyEl = document.getElementById('ls-oxy');
  var irisEl = document.getElementById('ls-iris');
  var rackEl = document.getElementById('ls-rack');
  var oxyVal = document.getElementById('ls-oxy-val');
  var irisVal = document.getElementById('ls-iris-val');
  var rackVal = document.getElementById('ls-rack-val');
  var progIdxEl = document.getElementById('ls-prog-idx');
  var cueIdxEl = document.getElementById('ls-cue-idx');
  var scoreEl = document.getElementById('ls-score');
  var limeEl = document.getElementById('ls-lime');
  var progTitleEl = document.getElementById('ls-prog-title');
  var cuePromptEl = document.getElementById('ls-cue-prompt');
  var progSelect = document.getElementById('ls-program-select');
  var helpModal = document.getElementById('ls-help-modal');

  var state = {
    progIdx: 0,
    cueIdx: 0,
    score: 0,
    limeHealth: 100,
    sootCracks: 0
  };

  PROGRAMS.forEach(function (p, i) {
    var opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = (i + 1) + '. ' + p.name;
    progSelect.appendChild(opt);
  });

  function drawMotif(shape, color, alpha, blurPx) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    if (blurPx > 0.5) {
      ctx.filter = 'blur(' + blurPx.toFixed(1) + 'px)';
    }

    var cx = canvas.width / 2;
    var cy = canvas.height / 2;

    if (shape === 'peaks' || shape === 'pyramid') {
      ctx.beginPath();
      ctx.moveTo(cx - 170, cy + 95);
      ctx.lineTo(cx - 50, cy - 65);
      ctx.lineTo(cx + 30, cy + 45);
      ctx.lineTo(cx + 100, cy - 85);
      ctx.lineTo(cx + 190, cy + 95);
      ctx.closePath();
      ctx.fill();
    } else if (shape === 'sun' || shape === 'orb') {
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 68, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'arch' || shape === 'dome') {
      ctx.beginPath();
      ctx.arc(cx, cy + 40, 110, Math.PI, 0);
      ctx.lineTo(cx + 110, cy + 100);
      ctx.lineTo(cx - 110, cy + 100);
      ctx.closePath();
      ctx.stroke();
    } else {
      for (var r = 0; r < 8; r++) {
        var ang = (r / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * 140, cy + Math.sin(ang) * 100);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function render() {
    var prog = PROGRAMS[state.progIdx];
    var cue = CUES[state.cueIdx];
    var oxy = parseInt(oxyEl.value, 10);
    var iris = parseInt(irisEl.value, 10);
    var rack = parseInt(rackEl.value, 10);

    oxyVal.textContent = oxy + '%';
    irisVal.textContent = iris + '%';
    rackVal.textContent = rack + '%';

    progIdxEl.textContent = (state.progIdx + 1) + ' / ' + PROGRAMS.length;
    cueIdxEl.textContent = (state.cueIdx + 1) + ' / ' + CUES.length;
    scoreEl.textContent = String(state.score);
    limeEl.textContent = Math.max(0, Math.round(state.limeHealth)) + '%';
    progTitleEl.textContent = 'Program ' + (state.progIdx + 1) + ': ' + prog.name;
    cuePromptEl.textContent = 'Target: ' + cue.label;

    var brightness = 1 - Math.abs(oxy - 55) / 80;
    brightness = Math.max(0.25, Math.min(1, brightness)) * (0.4 + 0.6 * (state.limeHealth / 100));
    var blurPx = Math.abs(rack - cue.targetRack) * 0.14;

    ctx.fillStyle = '#050403';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Circular limelight projection vignette
    ctx.save();
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, 168, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#14110f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    var alphaA = (1 - iris / 100) * brightness;
    var alphaB = (iris / 100) * brightness;
    drawMotif(prog.shapeA, prog.themeA, alphaA, blurPx);
    drawMotif(prog.shapeB, prog.themeB, alphaB, blurPx);

    // Soot crack overlay if lime health is low
    if (state.limeHealth < 55) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2 - 40, canvas.height / 2 - 60);
      ctx.lineTo(canvas.width / 2 + 10, canvas.height / 2 + 20);
      ctx.lineTo(canvas.width / 2 + 50, canvas.height / 2 + 70);
      ctx.stroke();
    }
    ctx.restore();

    // Brass lens ring
    ctx.strokeStyle = '#92672d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, 168, 0, Math.PI * 2);
    ctx.stroke();
  }

  function lockCue() {
    var cue = CUES[state.cueIdx];
    var oxy = parseInt(oxyEl.value, 10);
    var iris = parseInt(irisEl.value, 10);
    var rack = parseInt(rackEl.value, 10);

    var irisErr = Math.abs(iris - cue.targetIris);
    var rackErr = Math.abs(rack - cue.targetRack);
    var oxyErr = Math.abs(oxy - 55);

    var pts = Math.max(10, Math.round(120 - irisErr * 1.2 - rackErr * 1.2 - oxyErr * 0.8));
    if (state.limeHealth < 50) pts = Math.round(pts * 0.5);
    state.score += pts;

    state.cueIdx++;
    if (state.cueIdx >= CUES.length) {
      state.cueIdx = 0;
      state.progIdx = (state.progIdx + 1) % PROGRAMS.length;
      progSelect.value = String(state.progIdx);
    }
    render();
  }

  setInterval(function () {
    var oxy = parseInt(oxyEl.value, 10);
    var wear = oxy > 70 || oxy < 30 ? 1.8 : 0.7;
    state.limeHealth = Math.max(15, state.limeHealth - wear);
    render();
  }, 600);

  document.getElementById('ls-rotate-btn').addEventListener('click', function () {
    state.limeHealth = 100;
    render();
  });

  document.getElementById('ls-cue-btn').addEventListener('click', lockCue);
  progSelect.addEventListener('change', function () {
    state.progIdx = parseInt(progSelect.value, 10) || 0;
    state.cueIdx = 0;
    render();
  });

  [oxyEl, irisEl, rackEl].forEach(function (el) {
    el.addEventListener('input', render);
  });

  document.getElementById('ls-help-btn').addEventListener('click', function () {
    helpModal.classList.add('is-open');
  });
  document.getElementById('ls-help-close').addEventListener('click', function () {
    helpModal.classList.remove('is-open');
  });

  render();
})();
