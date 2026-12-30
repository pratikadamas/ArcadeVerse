(() => {
  "use strict";

  const SIZE = 3;
  const CHANNELS = ["#38bdf8", "#f59e0b", "#34d399", "#f472b6"];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudSeams = document.getElementById("hud-seams");
  const statusText = document.getElementById("status-text");
  const tileGridEl = document.getElementById("tile-grid");

  const btnRotate = document.getElementById("btn-rotate");
  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    paused: false,
    tiles: [],
    cursorIdx: 0,
    selectedIdx: -1
  };

  function rotateEdges(edges, steps) {
    const out = edges.slice();
    for (let s = 0; s < steps; s += 1) {
      out.unshift(out.pop());
    }
    return out;
  }

  function countMatchingSeams(tiles) {
    let matched = 0;
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const idx = r * SIZE + c;
        const cur = tiles[idx].edges;
        if (c < SIZE - 1) {
          const right = tiles[idx + 1].edges;
          if (cur[1] === right[3]) matched += 1;
        }
        if (r < SIZE - 1) {
          const down = tiles[idx + SIZE].edges;
          if (cur[2] === down[0]) matched += 1;
        }
      }
    }
    return matched;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.selectedIdx = -1;
    state.cursorIdx = 0;

    // Build a guaranteed-solvable 3x3 board, then shuffle & rotate
    const solved = [];
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const top = r === 0 ? Math.floor(Math.random() * CHANNELS.length) : solved[(r - 1) * SIZE + c].edges[2];
        const left = c === 0 ? Math.floor(Math.random() * CHANNELS.length) : solved[r * SIZE + (c - 1)].edges[1];
        const right = Math.floor(Math.random() * CHANNELS.length);
        const bottom = Math.floor(Math.random() * CHANNELS.length);
        solved.push({ edges: [top, right, bottom, left] });
      }
    }

    state.tiles = solved.map((t) => ({
      edges: rotateEdges(t.edges, Math.floor(Math.random() * 4))
    }));

    // Swap two tiles so board is not trivially solved
    const tmp = state.tiles[0];
    state.tiles[0] = state.tiles[4];
    state.tiles[4] = tmp;

    renderAll();
  }

  function makeTileSvg(edges) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("class", "tile-svg");
    svg.setAttribute("aria-hidden", "true");

    const tris = [
      "0,0 100,0 50,50",
      "100,0 100,100 50,50",
      "0,100 100,100 50,50",
      "0,0 0,100 50,50"
    ];

    tris.forEach((pts, idx) => {
      const poly = document.createElementNS(svgNS, "polygon");
      poly.setAttribute("points", pts);
      poly.setAttribute("fill", CHANNELS[edges[idx]]);
      poly.setAttribute("stroke", "#1c1917");
      poly.setAttribute("stroke-width", "2");
      svg.appendChild(poly);
    });

    return svg;
  }

  function renderAll() {
    const matched = countMatchingSeams(state.tiles);
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudSeams.textContent = matched + "/12";

    if (matched === 12) {
      statusText.textContent = "All 12 seams joined! Advancing...";
      state.score += 150 * state.round;
      startRound(state.round + 1);
      return;
    }

    tileGridEl.innerHTML = "";
    state.tiles.forEach((tile, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tile-btn";
      if (idx === state.cursorIdx) btn.classList.add("cursor");
      if (idx === state.selectedIdx) btn.classList.add("selected");
      btn.appendChild(makeTileSvg(tile.edges));
      btn.addEventListener("click", () => handleTileClick(idx));
      tileGridEl.appendChild(btn);
    });
  }

  function handleTileClick(idx) {
    if (state.paused) return;
    state.cursorIdx = idx;
    if (state.selectedIdx === -1) {
      state.selectedIdx = idx;
      statusText.textContent = "Selected tile #" + (idx + 1) + ". Click another tile to swap or press R to rotate.";
    } else if (state.selectedIdx === idx) {
      state.selectedIdx = -1;
      statusText.textContent = "Selection cleared.";
    } else {
      const tmp = state.tiles[state.selectedIdx];
      state.tiles[state.selectedIdx] = state.tiles[idx];
      state.tiles[idx] = tmp;
      state.selectedIdx = -1;
      statusText.textContent = "Swapped tiles.";
    }
    renderAll();
  }

  function rotateSelected() {
    if (state.paused) return;
    const target = state.selectedIdx !== -1 ? state.selectedIdx : state.cursorIdx;
    state.tiles[target].edges = rotateEdges(state.tiles[target].edges, 1);
    renderAll();
  }

  window.addEventListener("keydown", (e) => {
    if (state.paused) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      state.cursorIdx = (state.cursorIdx + 1) % (SIZE * SIZE);
      renderAll();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.cursorIdx = (state.cursorIdx - 1 + SIZE * SIZE) % (SIZE * SIZE);
      renderAll();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      state.cursorIdx = (state.cursorIdx + SIZE) % (SIZE * SIZE);
      renderAll();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.cursorIdx = (state.cursorIdx - SIZE + SIZE * SIZE) % (SIZE * SIZE);
      renderAll();
    } else if (e.key === "r" || e.key === "R") {
      rotateSelected();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleTileClick(state.cursorIdx);
    }
  });

  btnRotate.addEventListener("click", rotateSelected);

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

