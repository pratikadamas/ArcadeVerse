(() => {
  "use strict";

  const SIZE = 6;
  const LEVELS = [
    {
      walls: ["0,2", "1,2", "4,3", "5,3"],
      cart: { r: 2, c: 0 },
      dock: { r: 2, c: 5 },
      crates: [
        { id: 1, peg: { r: 2, c: 2 }, arms: [{ dr: -1, dc: 0 }, { dr: 0, dc: 1 }] },
        { id: 2, peg: { r: 3, c: 4 }, arms: [{ dr: -1, dc: 0 }, { dr: 0, dc: -1 }] }
      ]
    },
    {
      walls: ["0,1", "1,4", "4,1", "5,4"],
      cart: { r: 1, c: 0 },
      dock: { r: 4, c: 5 },
      crates: [
        { id: 1, peg: { r: 2, c: 2 }, arms: [{ dr: -1, dc: 0 }, { dr: 0, dc: 1 }] },
        { id: 2, peg: { r: 3, c: 3 }, arms: [{ dr: 1, dc: 0 }, { dr: 0, dc: -1 }] }
      ]
    }
  ];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudTurns = document.getElementById("hud-turns");
  const statusText = document.getElementById("status-text");
  const pivotButtonsEl = document.getElementById("pivot-buttons");
  const mazeGridEl = document.getElementById("maze-grid");

  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    turns: 0,
    paused: false,
    walls: new Set(),
    cart: { r: 0, c: 0 },
    dock: { r: 0, c: 5 },
    crates: []
  };

  function keyOf(r, c) {
    return r + "," + c;
  }

  function startRound(roundNum) {
    const tpl = LEVELS[(roundNum - 1) % LEVELS.length];
    state.round = roundNum;
    state.turns = 0;
    state.walls = new Set(tpl.walls);
    state.cart = { r: tpl.cart.r, c: tpl.cart.c };
    state.dock = { r: tpl.dock.r, c: tpl.dock.c };
    state.crates = tpl.crates.map((cr) => ({
      id: cr.id,
      peg: { r: cr.peg.r, c: cr.peg.c },
      arms: cr.arms.map((a) => ({ dr: a.dr, dc: a.dc }))
    }));
    statusText.textContent = "Pivot crates or move cart with Arrow Keys";
    renderAll();
  }

  function getCrateCells(crate) {
    const cells = [{ r: crate.peg.r, c: crate.peg.c, isPeg: true }];
    crate.arms.forEach((a) => {
      cells.push({ r: crate.peg.r + a.dr, c: crate.peg.c + a.dc, isPeg: false });
    });
    return cells;
  }

  function isBlocked(r, c, ignoreCrateId) {
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return true;
    if (state.walls.has(keyOf(r, c))) return true;
    for (const cr of state.crates) {
      if (cr.id === ignoreCrateId) continue;
      for (const cell of getCrateCells(cr)) {
        if (cell.r === r && cell.c === c) return true;
      }
    }
    return false;
  }

  function pivotCrate(idx) {
    if (state.paused || idx < 0 || idx >= state.crates.length) return;
    const crate = state.crates[idx];
    const rotatedArms = crate.arms.map((a) => ({ dr: a.dc, dc: -a.dr }));

    for (const a of rotatedArms) {
      const nr = crate.peg.r + a.dr;
      const nc = crate.peg.c + a.dc;
      if (isBlocked(nr, nc, crate.id) || (nr === state.cart.r && nc === state.cart.c)) {
        statusText.textContent = "Collision! Crate " + crate.id + " cannot pivot into wall/peg/cart.";
        return;
      }
    }

    crate.arms = rotatedArms;
    state.turns += 1;
    statusText.textContent = "Pivoted Crate " + crate.id + " 90 deg.";
    renderAll();
  }

  function moveCart(dr, dc) {
    if (state.paused) return;
    const nr = state.cart.r + dr;
    const nc = state.cart.c + dc;
    if (isBlocked(nr, nc, -1)) {
      statusText.textContent = "Path blocked!";
      return;
    }
    state.cart.r = nr;
    state.cart.c = nc;
    state.turns += 1;

    if (nr === state.dock.r && nc === state.dock.c) {
      state.score += Math.max(50, 200 - state.turns * 5);
      startRound(state.round + 1);
      return;
    }

    renderAll();
  }

  function renderAll() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudTurns.textContent = String(state.turns);

    pivotButtonsEl.innerHTML = "";
    state.crates.forEach((cr, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-secondary";
      btn.textContent = "Pivot Crate " + cr.id + " (" + (idx + 1) + ")";
      btn.addEventListener("click", () => pivotCrate(idx));
      pivotButtonsEl.appendChild(btn);
    });

    const pegMap = new Map();
    const crateMap = new Map();
    state.crates.forEach((cr) => {
      getCrateCells(cr).forEach((cell) => {
        const k = keyOf(cell.r, cell.c);
        if (cell.isPeg) pegMap.set(k, cr.id);
        else crateMap.set(k, cr.id);
      });
    });

    mazeGridEl.innerHTML = "";
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const k = keyOf(r, c);
        const div = document.createElement("div");
        div.className = "maze-cell";

        if (state.walls.has(k)) {
          div.classList.add("wall");
          div.textContent = "WALL";
        } else if (r === state.cart.r && c === state.cart.c) {
          div.classList.add("cart");
          div.textContent = "CART";
        } else if (r === state.dock.r && c === state.dock.c) {
          div.classList.add("dock");
          div.textContent = "DOCK";
        } else if (pegMap.has(k)) {
          div.classList.add("peg");
          div.textContent = "P" + pegMap.get(k);
        } else if (crateMap.has(k)) {
          div.classList.add("crate");
          div.textContent = "C" + crateMap.get(k);
        }

        mazeGridEl.appendChild(div);
      }
    }
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "1" || e.key === "2") {
      pivotCrate(Number(e.key) - 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveCart(-1, 0);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveCart(1, 0);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      moveCart(0, -1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      moveCart(0, 1);
    }
  });

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
  });

  btnRestart.addEventListener("click", () => {
    state.score = 0;
    state.paused = false;
    btnPause.textContent = "Pause";
    startRound(1);
  });

  btnHow.addEventListener("click", () => {
    howModal.hidden = false;
  });

  btnCloseHow.addEventListener("click", () => {
    howModal.hidden = true;
  });

  howModal.addEventListener("click", (e) => {
    if (e.target === howModal) howModal.hidden = true;
  });

  startRound(1);
})();
