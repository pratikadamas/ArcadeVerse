(function () {
  "use strict";
  const ROWS = 6;
  const COLS = 8;
  const BOIL_SETS = [
    [[2, 3]], [[2, 2], [3, 5]], [[1, 3], [4, 4]], [[2, 2], [2, 5], [4, 3]],
    [[1, 2], [3, 4], [4, 6]], [[1, 4], [2, 1], [4, 5]], [[1, 1], [1, 6], [4, 3]],
    [[2, 2], [2, 4], [4, 6]], [[1, 3], [3, 1], [3, 6]], [[1, 2], [1, 5], [4, 2], [4, 5]]
  ];
  const gridEl = document.getElementById("grid");
  const hudStage = document.getElementById("hudStage");
  const hudBags = document.getElementById("hudBags");
  const hudInt = document.getElementById("hudInt");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const btnCheck = document.getElementById("btnCheck");
  const btnReset = document.getElementById("btnReset");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 0;
  let score = 0;
  let bags = 18;
  let board = [];

  function initStage(idx) {
    stage = idx;
    bags = 10 + BOIL_SETS[idx].length * 5;
    board = Array.from({ length: ROWS }, function () { return Array(COLS).fill(0); });
    BOIL_SETS[idx].forEach(function (rc) { board[rc[0]][rc[1]] = 2; });
    btnNext.disabled = true;
    render();
  }

  function render() {
    gridEl.innerHTML = "";
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tile";
        if (board[r][c] === 2) { btn.classList.add("boil"); btn.textContent = "BOIL"; }
        else if (board[r][c] === 1) { btn.classList.add("bag"); btn.textContent = "BAG"; }
        btn.addEventListener("click", (function (row, col) {
          return function () {
            if (board[row][col] === 2) return;
            if (board[row][col] === 1) { board[row][col] = 0; bags++; }
            else if (bags > 0) { board[row][col] = 1; bags--; }
            render();
          };
        })(r, c));
        gridEl.appendChild(btn);
      }
    }
    hudStage.textContent = (stage + 1) + " / 10";
    hudBags.textContent = String(bags);
    hudInt.textContent = "100%";
    hudScore.textContent = String(score);
  }

  btnCheck.addEventListener("click", function () {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let uncontained = 0;
    BOIL_SETS[stage].forEach(function (rc) {
      dirs.forEach(function (d) {
        const nr = rc[0] + d[0];
        const nc = rc[1] + d[1];
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && board[nr][nc] === 0) uncontained++;
      });
    });
    if (uncontained === 0) {
      score += 120 + bags * 5;
      btnNext.disabled = stage >= 9;
      statusBar.textContent = "All sandboils ringed and stabilized!";
    } else {
      statusBar.textContent = uncontained + " open seepage edge(s) remain. Surround every BOIL tile.";
    }
    hudScore.textContent = String(score);
  });
  btnReset.addEventListener("click", function () { initStage(stage); });
  btnNext.addEventListener("click", function () { if (stage < 9) initStage(stage + 1); });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});
  initStage(0);
})();
