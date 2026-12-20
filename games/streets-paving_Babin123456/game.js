(function () {
  "use strict";

  const ROWS = 8;
  const COLS = 12;
  const CELL = 56;
  const OFFSET_X = 84;
  const OFFSET_Y = 6;

  const canvas = document.getElementById("paveCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudJoints = document.getElementById("hudJoints");
  const hudPlaced = document.getElementById("hudPlaced");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const btnH = document.getElementById("btnH");
  const btnHalf = document.getElementById("btnHalf");
  const btnFan = document.getElementById("btnFan");
  const btnClear = document.getElementById("btnClear");
  const btnCheck = document.getElementById("btnCheck");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 1;
  let score = 0;
  let mode = 2; // 2 = full sett, 1 = half closure
  let grid = [];
  let stoneId = 1;

  function initGrid() {
    grid = Array.from({ length: ROWS }, function () { return Array(COLS).fill(0); });
    stoneId = 1;
    btnNext.disabled = true;
    updateStats();
    draw();
  }

  function countRunningJoints() {
    let joints = 0;
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const jTop = grid[r][c] > 0 && grid[r][c + 1] > 0 && grid[r][c] !== grid[r][c + 1];
        const jBot = grid[r + 1][c] > 0 && grid[r + 1][c + 1] > 0 && grid[r + 1][c] !== grid[r + 1][c + 1];
        if (jTop && jBot) joints++;
      }
    }
    return joints;
  }

  function countPlaced() {
    let n = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (grid[r][c] > 0) n++;
    return n;
  }

  function updateStats() {
    hudStage.textContent = stage + " / 10";
    hudJoints.textContent = String(countRunningJoints());
    hudPlaced.textContent = countPlaced() + " / " + (ROWS * COLS);
    hudScore.textContent = String(score);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Granite gutters
    ctx.fillStyle = "#3f3f46";
    ctx.fillRect(0, 0, OFFSET_X - 6, canvas.height);
    ctx.fillRect(OFFSET_X + COLS * CELL + 6, 0, canvas.width, canvas.height);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = OFFSET_X + c * CELL;
        const y = OFFSET_Y + r * CELL;
        const id = grid[r][c];
        if (id > 0) {
          const shade = 75 + ((id * 17) % 35);
          ctx.fillStyle = "rgb(" + shade + "," + (shade + 3) + "," + (shade + 8) + ")";
          ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
          // Connect same stone horizontally
          if (c < COLS - 1 && grid[r][c + 1] === id) {
            ctx.fillRect(x + CELL - 4, y + 2, 8, CELL - 4);
          }
        } else {
          ctx.fillStyle = "#18181b";
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
          ctx.strokeStyle = "#27272a";
          ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);
        }
      }
    }

    // Highlight running joints in red
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 3;
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const jTop = grid[r][c] > 0 && grid[r][c + 1] > 0 && grid[r][c] !== grid[r][c + 1];
        const jBot = grid[r + 1][c] > 0 && grid[r + 1][c + 1] > 0 && grid[r + 1][c] !== grid[r + 1][c + 1];
        if (jTop && jBot) {
          const jx = OFFSET_X + (c + 1) * CELL;
          const jy = OFFSET_Y + r * CELL;
          ctx.beginPath(); ctx.moveTo(jx, jy + 4); ctx.lineTo(jx, jy + CELL * 2 - 4); ctx.stroke();
        }
      }
    }
  }

  canvas.addEventListener("click", function (e) {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    const c = Math.floor((mx - OFFSET_X) / CELL);
    const r = Math.floor((my - OFFSET_Y) / CELL);
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;

    if (mode === 2 && c < COLS - 1) {
      grid[r][c] = stoneId;
      grid[r][c + 1] = stoneId;
      stoneId++;
    } else {
      grid[r][c] = stoneId++;
    }
    updateStats();
    draw();
  });

  function setMode(m) {
    mode = m;
    btnH.className = "btn " + (m === 2 ? "primary" : "secondary");
    btnHalf.className = "btn " + (m === 1 ? "primary" : "secondary");
  }

  btnH.addEventListener("click", function () { setMode(2); });
  btnHalf.addEventListener("click", function () { setMode(1); });
  btnFan.addEventListener("click", function () {
    initGrid();
    for (let r = 0; r < ROWS; r++) {
      let c = 0;
      if (r % 2 === 1) {
        grid[r][0] = stoneId++;
        c = 1;
      }
      while (c < COLS - 1) {
        grid[r][c] = stoneId;
        grid[r][c + 1] = stoneId;
        stoneId++;
        c += 2;
      }
      if (c === COLS - 1) grid[r][c] = stoneId++;
    }
    updateStats();
    draw();
    statusBar.textContent = "Staggered running bond laid. Click Inspect Bond to verify.";
  });
  btnClear.addEventListener("click", initGrid);
  btnCheck.addEventListener("click", function () {
    const placed = countPlaced();
    const joints = countRunningJoints();
    if (placed < ROWS * COLS) {
      statusBar.textContent = "Street bed incomplete (" + placed + "/" + (ROWS * COLS) + "). Fill every slot.";
      return;
    }
    if (joints > 0) {
      statusBar.textContent = "Found " + joints + " running vertical joint(s). Stagger alternate rows with half closures.";
      return;
    }
    score += 150;
    btnNext.disabled = stage >= 10;
    statusBar.textContent = "Clean bond verified! Zero running joints across the gutters.";
    updateStats();
  });
  btnNext.addEventListener("click", function () { if (stage < 10) { stage++; initGrid(); } });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") helpModal.classList.add("hidden");
    else if (e.key === "1") setMode(2);
    else if (e.key === "2") setMode(1);
    else if (e.key.toLowerCase() === "c") initGrid();
  });
  window.addEventListener("message", function () {});

  initGrid();
})();
