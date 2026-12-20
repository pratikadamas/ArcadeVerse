(() => {
  "use strict";

  const WIDTH = 7;
  const HEIGHT = 5;
  const TOOLS = [
    { type: "wire", label: "Wire", detail: "Straight trace" },
    { type: "elbow", label: "Elbow", detail: "Turn trace" },
    { type: "tee", label: "Junction", detail: "Three-way" },
    { type: "splitter", label: "Splitter", detail: "Four-way" },
    { type: "switch", label: "Switch", detail: "Toggle route" },
    { type: "relay", label: "Relay", detail: "Delay pulse" },
    { type: "blocker", label: "Blocker", detail: "Stop signal" }
  ];
  const COLORS = ["#47e8ef", "#ffbf69", "#ed79f5", "#73f1b2"];
  const levels = [
    {
      title: "Signal Calibration", description: "Connect the carrier to the relay station with a straight trace.",
      sources: [{ x: 0, y: 2, dir: "E", color: COLORS[0], label: "Cyan carrier" }],
      targets: [{ x: 6, y: 2, accepts: [COLORS[0]], label: "Relay station" }],
      hint: "Place five straight wires across the middle row and rotate each one until its ports face east and west.", walls: [], requiredTypes: [], moveTarget: 10
    },
    {
      title: "Break in the Line", description: "The central trace is severed. Route around the damaged tile.",
      sources: [{ x: 0, y: 2, dir: "E", color: COLORS[0], label: "Cyan carrier" }],
      targets: [{ x: 6, y: 2, accepts: [COLORS[0]], label: "North relay" }],
      hint: "Use the row above or below the blocked center. Two elbows turn the signal into and out of the detour.", walls: [[3, 2]], requiredTypes: [], moveTarget: 13
    },
    {
      title: "Branching Broadcast", description: "One carrier must reach both upper and lower receivers.",
      sources: [{ x: 0, y: 2, dir: "E", color: COLORS[0], label: "Cyan carrier" }],
      targets: [{ x: 6, y: 0, accepts: [COLORS[0]], label: "Upper receiver" }, { x: 6, y: 4, accepts: [COLORS[0]], label: "Lower receiver" }],
      hint: "Put a splitter in the center row. Build one branch upward and one downward, then turn both toward the receivers.", walls: [], requiredTypes: ["splitter"], moveTarget: 18
    },
    {
      title: "Switchback Channel", description: "A switch must carry the signal through a raised bypass.",
      sources: [{ x: 0, y: 1, dir: "E", color: COLORS[0], label: "Cyan carrier" }],
      targets: [{ x: 6, y: 1, accepts: [COLORS[0]], label: "Switchyard receiver" }],
      hint: "The wall at column four blocks the direct route. Use two elbows around it and place a horizontal switch on the bypass.", walls: [[3, 1], [3, 2]], requiredTypes: ["switch"], moveTarget: 17
    },
    {
      title: "Delayed Dispatch", description: "Hold the carrier for at least eight beats before it reaches the station.",
      sources: [{ x: 0, y: 2, dir: "E", color: COLORS[0], label: "Cyan carrier" }],
      targets: [{ x: 6, y: 2, accepts: [COLORS[0]], minTick: 8, label: "Timed receiver" }],
      hint: "A relay adds one beat to the signal. Put two relays in the direct path, or build a longer route with one.", walls: [], requiredTypes: ["relay"], moveTarget: 14
    },
    {
      title: "Parallel Carriers", description: "Route cyan and amber signals through separate channels.",
      sources: [{ x: 0, y: 1, dir: "E", color: COLORS[0], label: "Cyan carrier" }, { x: 0, y: 3, dir: "E", color: COLORS[1], label: "Amber carrier" }],
      targets: [{ x: 6, y: 1, accepts: [COLORS[0]], label: "Cyan receiver" }, { x: 6, y: 3, accepts: [COLORS[1]], label: "Amber receiver" }],
      hint: "Keep each carrier on its own row. Straight traces are enough unless you choose to route around the central damage.", walls: [[3, 1], [3, 3]], requiredTypes: [], moveTarget: 20
    },
    {
      title: "Three-Way Uplink", description: "Split one carrier across three receivers while avoiding the dead zone.",
      sources: [{ x: 0, y: 2, dir: "E", color: COLORS[0], label: "Cyan carrier" }],
      targets: [{ x: 6, y: 0, accepts: [COLORS[0]], label: "Upper receiver" }, { x: 6, y: 2, accepts: [COLORS[0]], label: "Center receiver" }, { x: 6, y: 4, accepts: [COLORS[0]], label: "Lower receiver" }],
      hint: "A splitter can send the pulse in three directions. Keep an eastbound branch for the center receiver and add vertical branches above and below.", walls: [[4, 2]], requiredTypes: ["splitter"], moveTarget: 22
    },
    {
      title: "Signal Separation", description: "Two colored carriers need separate paths through a damaged sector.",
      sources: [{ x: 0, y: 1, dir: "E", color: COLORS[0], label: "Cyan carrier" }, { x: 0, y: 3, dir: "E", color: COLORS[1], label: "Amber carrier" }],
      targets: [{ x: 6, y: 1, accepts: [COLORS[0]], label: "Cyan receiver" }, { x: 6, y: 3, accepts: [COLORS[1]], label: "Amber receiver" }],
      hint: "Use distinct lanes so neither carrier reaches the other color's receiver. Elbows can take each path around its blocked cell.", walls: [[3, 1], [3, 3], [4, 2]], requiredTypes: ["elbow"], moveTarget: 24
    },
    {
      title: "Relay Exchange", description: "Synchronize two carriers with delayed routes and deliver both colors.",
      sources: [{ x: 0, y: 1, dir: "E", color: COLORS[0], label: "Cyan carrier" }, { x: 0, y: 3, dir: "E", color: COLORS[1], label: "Amber carrier" }],
      targets: [{ x: 6, y: 1, accepts: [COLORS[0]], minTick: 7, label: "Cyan timing gate" }, { x: 6, y: 3, accepts: [COLORS[1]], minTick: 7, label: "Amber timing gate" }],
      hint: "Each straight lane takes six beats. Add a relay to each path to meet the seven-beat timing gates.", walls: [], requiredTypes: ["relay"], moveTarget: 24
    },
    {
      title: "Split Frequency", description: "Send two carriers to four receivers without crossing their color assignments.",
      sources: [{ x: 0, y: 1, dir: "E", color: COLORS[0], label: "Cyan carrier" }, { x: 0, y: 3, dir: "E", color: COLORS[1], label: "Amber carrier" }],
      targets: [{ x: 6, y: 0, accepts: [COLORS[0]], label: "Cyan north" }, { x: 6, y: 2, accepts: [COLORS[0]], label: "Cyan south" }, { x: 0, y: 4, accepts: [COLORS[1]], label: "Amber west" }, { x: 6, y: 4, accepts: [COLORS[1]], label: "Amber east" }],
      hint: "Use a splitter on each color's lane. Keep branches separated with elbows and avoid sending a carrier toward a receiver of the other color.", walls: [[3, 2]], requiredTypes: ["splitter", "elbow"], moveTarget: 30
    },
    {
      title: "Core Synchronizer", description: "Three carriers must pass through relays and arrive at their matching core ports.",
      sources: [{ x: 0, y: 0, dir: "E", color: COLORS[0], label: "Cyan carrier" }, { x: 0, y: 2, dir: "E", color: COLORS[1], label: "Amber carrier" }, { x: 0, y: 4, dir: "E", color: COLORS[2], label: "Magenta carrier" }],
      targets: [{ x: 6, y: 0, accepts: [COLORS[0]], minTick: 7, label: "Cyan core port" }, { x: 6, y: 2, accepts: [COLORS[1]], minTick: 7, label: "Amber core port" }, { x: 6, y: 4, accepts: [COLORS[2]], minTick: 7, label: "Magenta core port" }],
      hint: "Keep the three carriers in their own rows. Each lane needs a relay to satisfy its timing gate.", walls: [[3, 0], [3, 4]], requiredTypes: ["relay"], moveTarget: 33
    },
    {
      title: "The Living Circuit", description: "Restore the network core with split paths, a switch, a relay, and three signal colors.",
      sources: [{ x: 0, y: 0, dir: "E", color: COLORS[0], label: "Cyan carrier" }, { x: 0, y: 2, dir: "E", color: COLORS[1], label: "Amber carrier" }, { x: 0, y: 4, dir: "E", color: COLORS[2], label: "Magenta carrier" }],
      targets: [{ x: 6, y: 0, accepts: [COLORS[0]], label: "North core" }, { x: 6, y: 2, accepts: [COLORS[1]], minTick: 8, label: "Primary core" }, { x: 6, y: 4, accepts: [COLORS[2]], label: "South core" }],
      hint: "Keep color paths distinct. Route the primary carrier through a relay, place a switch on an active straight trace, and use a splitter on a branch to a side receiver.",
      walls: [[3, 0], [3, 4]], requiredTypes: ["switch", "relay", "splitter"], moveTarget: 38
    }
  ];
  let level = levels[0];
  const state = {
    pieces: new Map(),
    selected: "wire",
    erasing: false,
    moves: 0,
    activeCell: null,
    completed: false,
    level: 0,
    simulation: null,
    tick: -1,
    running: false,
    resumeAfterHost: false,
    history: [],
    hintRevealed: false,
  };
  const elements = {
    grid: document.getElementById("circuit-grid"),
    rack: document.getElementById("component-rack"),
    targets: document.getElementById("target-list"),
    levels: document.getElementById("level-selector"),
    title: document.getElementById("level-title"),
    description: document.getElementById("level-description"),
    number: document.getElementById("level-number"),
    moves: document.getElementById("move-count"),
    best: document.getElementById("best-score"),
    status: document.getElementById("run-status"),
    hint: document.getElementById("hint-text"),
    stepReadout: document.getElementById("step-readout"),
    toast: document.getElementById("toast")
  };

  const SAVE_KEY = "signal-cartographer-progress-v1";
  const SOUND_KEY = "signal-cartographer-muted-v1";
  const MOTION_KEY = "signal-cartographer-reduced-motion-v1";
  const progress = loadProgress();
  let muted = readBoolean(SOUND_KEY, false);
  let reducedMotion = readBoolean(MOTION_KEY, false);
  let audioContext = null;
  const audioTimers = new Set();

  const directions = ["N", "E", "S", "W"];
  const vectors = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const opposite = { N: "S", E: "W", S: "N", W: "E" };
  let simulationTimer = 0;

  function key(x, y) { return `${x},${y}`; }
  function rotatePort(port, turns) { return directions[(directions.indexOf(port) + turns + 4) % 4]; }
  function colorLabel(color) {
    const index = COLORS.indexOf(color);
    return ["CYAN", "AMBER", "MAGENTA", "MINT"][index] || "SIGNAL";
  }

  function readBoolean(storageKey, fallback) {
    try { return localStorage.getItem(storageKey) === "true"; }
    catch (_) { return fallback; }
  }

  function loadProgress() {
    const fresh = { unlocked: 1, completed: Array(levels.length).fill(false), bestMoves: Array(levels.length).fill(null) };
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
      if (!saved || typeof saved !== "object") return fresh;
      fresh.unlocked = Math.max(1, Math.min(levels.length, Number(saved.unlocked) || 1));
      if (Array.isArray(saved.completed)) {
        fresh.completed = fresh.completed.map((_, index) => saved.completed[index] === true);
      }
      if (Array.isArray(saved.bestMoves)) {
        fresh.bestMoves = fresh.bestMoves.map((_, index) => {
          const moves = Number(saved.bestMoves[index]);
          return Number.isFinite(moves) && moves > 0 ? Math.floor(moves) : null;
        });
      }
      return fresh;
    } catch (_) { return fresh; }
  }

  function saveProgress() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); }
    catch (_) { showToast("Progress could not be saved in this browser."); }
  }

  function recordUndo() {
    state.history.push({ pieces: Array.from(state.pieces.entries()).map(([position, piece]) => [position, { ...piece }]), moves: state.moves });
    if (state.history.length > 80) state.history.shift();
  }

  function portsFor(piece) {
    if (!piece || piece.type === "blocker") return [];
    if (piece.type === "wire" || piece.type === "relay") {
      return piece.rotation % 2 === 0 ? ["N", "S"] : ["E", "W"];
    }
    if (piece.type === "elbow") return ["N", "E"].map((port) => rotatePort(port, piece.rotation));
    if (piece.type === "tee") return ["N", "E", "W"].map((port) => rotatePort(port, piece.rotation));
    if (piece.type === "splitter") return directions.slice();
    if (piece.type === "switch") return piece.rotation % 2 === 0 ? ["N", "S"] : ["E", "W"];
    return [];
  }

  function svgFor(piece, special) {
    const cx = 16, cy = 16, reach = 12;
    let paths = "";
    const ports = special === "source" ? ["E"] : special === "receiver" ? directions.slice() : portsFor(piece);
    ports.forEach((port) => {
      const [dx, dy] = vectors[port];
      paths += `<path class="trace" d="M ${cx + dx * reach} ${cy + dy * reach} L ${cx} ${cy}"/>`;
    });
    paths += `<circle class="trace-node" cx="${cx}" cy="${cy}" r="3.2"/>`;
    if (piece && piece.type === "switch") paths += `<path d="M 11 16h10" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2"/>`;
    if (piece && piece.type === "relay") paths += `<circle cx="16" cy="16" r="6" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
    if (piece && piece.type === "blocker") paths += `<path d="M 10 10 22 22M 22 10 10 22" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;
    return `<svg viewBox="0 0 32 32" aria-hidden="true">${paths}</svg>`;
  }

  function createCell(x, y) {
    const cell = document.createElement("button");
    cell.className = "cell";
    cell.type = "button";
    cell.dataset.x = String(x);
    cell.dataset.y = String(y);
    cell.setAttribute("role", "gridcell");
    cell.setAttribute("aria-label", `Empty circuit cell, column ${x + 1}, row ${y + 1}`);
    cell.addEventListener("click", (event) => onCellClick(event, x, y));
    cell.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      rotatePiece(x, y);
    });
    cell.addEventListener("keydown", (event) => onGridKey(event, x, y));
    return cell;
  }

  function renderGrid() {
    elements.grid.innerHTML = "";
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const cell = createCell(x, y);
        if (level.walls.some(([wx, wy]) => wx === x && wy === y)) {
          cell.classList.add("wall");
          cell.textContent = "×";
          cell.setAttribute("aria-label", `Blocked cell, column ${x + 1}, row ${y + 1}`);
        } else {
          const source = level.sources.find((item) => item.x === x && item.y === y);
          const target = level.targets.find((item) => item.x === x && item.y === y);
          const piece = state.pieces.get(key(x, y));
          if (source) {
            cell.classList.add("source");
            cell.style.setProperty("--signal-color", source.color);
            cell.innerHTML = `${svgFor(null, "source")}<span class="cell-label">${colorLabel(source.color)}</span>`;
            cell.setAttribute("aria-label", `${source.label} source, sends ${source.dir}`);
          } else if (target) {
            cell.classList.add("receiver");
            cell.innerHTML = `${svgFor(null, "receiver")}<span class="cell-label">RX</span>`;
            cell.setAttribute("aria-label", `${target.label} receiver`);
          } else if (piece) {
            cell.innerHTML = `${svgFor(piece)}<span class="cell-label">${piece.type.toUpperCase()}</span>`;
            if (piece.type === "blocker") cell.classList.add("wall");
            cell.setAttribute("aria-label", `${piece.type} component, rotation ${piece.rotation * 90} degrees. Click to rotate, Delete to erase.`);
            if (state.selected === piece.type && !state.erasing) cell.classList.add("selected-tool");
          }
        }
        const events = state.simulation && state.simulation.byTick.get(state.tick);
        const activeEvent = events && events.find((item) => item.x === x && item.y === y);
        if (activeEvent) {
          cell.classList.add(activeEvent.kind === "blocked" ? "blocked" : "active", "signal-now");
          cell.style.setProperty("--signal-color", activeEvent.color);
          if (activeEvent.kind === "blocked") cell.setAttribute("aria-label", `${cell.getAttribute("aria-label")}. Signal blocked here.`);
        }
        const targetState = state.simulation && state.simulation.targetStates.get(key(x, y));
        if (targetState && targetState.complete && state.tick >= targetState.latestTick) cell.classList.add("complete");
        elements.grid.appendChild(cell);
      }
    }
  }

  function renderRack() {
    elements.rack.innerHTML = "";
    TOOLS.forEach((tool) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `rack-item${state.selected === tool.type && !state.erasing ? " selected" : ""}`;
      button.setAttribute("aria-pressed", String(state.selected === tool.type && !state.erasing));
      button.innerHTML = `${svgFor({ type: tool.type, rotation: 0 })}<span>${tool.label}</span><small>${tool.detail}</small>`;
      button.addEventListener("click", () => {
        state.selected = tool.type;
        state.erasing = false;
        document.getElementById("remove-tool").setAttribute("aria-pressed", "false");
        renderRack();
        renderGrid();
        document.getElementById("grid-instruction").textContent = `${tool.label} selected. Click an empty cell to place it.`;
      });
      elements.rack.appendChild(button);
    });
  }

  function renderTargets() {
    elements.targets.innerHTML = "";
    level.targets.forEach((target, index) => {
      const row = document.createElement("div");
      row.className = "target-row";
      const color = target.accepts[0];
      const arrivals = state.simulation && state.simulation.targetStates.get(key(target.x, target.y));
      const complete = arrivals && arrivals.complete && state.tick >= arrivals.latestTick;
      if (complete) row.classList.add("complete");
      row.innerHTML = `<i class="target-indicator" style="--target-color:${color}"></i><span>${colorLabel(color)} | ${target.label}</span><small>${index + 1} / ${level.targets.length}</small>`;
      if (complete) row.querySelector("small").textContent = "LOCKED";
      else if (target.minTick) row.querySelector("small").textContent = `AFTER ${target.minTick} BEATS`;
      elements.targets.appendChild(row);
    });
  }

  function render() {
    elements.title.textContent = level.title;
    elements.description.textContent = level.description;
    elements.number.textContent = `${String(state.level + 1).padStart(2, "0")} / ${String(levels.length).padStart(2, "0")}`;
    elements.moves.textContent = String(state.moves);
    const bestMoves = progress.bestMoves[state.level];
    elements.best.textContent = bestMoves ? `${bestMoves} MOVES / 3` : "--";
    elements.hint.textContent = state.hintRevealed ? level.hint : "Field notes are encrypted. Reveal a hint when you need a nudge.";
    document.getElementById("undo-button").disabled = state.history.length === 0;
    document.getElementById("motion-button").textContent = reducedMotion ? "Motion: Reduced" : "Motion: On";
    document.getElementById("motion-button").setAttribute("aria-pressed", String(reducedMotion));
    document.getElementById("sound-button").setAttribute("aria-pressed", String(muted));
    document.getElementById("sound-button").setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
    if (!state.simulation) {
      elements.status.textContent = "READY";
      elements.status.className = "status-pill";
      elements.stepReadout.textContent = "No signal run";
    }
    document.getElementById("step-button").disabled = !state.simulation || state.tick >= state.simulation.maxTick;
    document.getElementById("step-back-button").disabled = !state.simulation || state.tick <= 0;
    renderGrid();
    renderRack();
    renderTargets();
    renderLevels();
  }

  function renderLevels() {
    elements.levels.innerHTML = "";
    for (let index = 0; index < levels.length; index += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `level-button${index === state.level ? " current" : ""}${index < progress.unlocked ? " unlocked" : ""}${progress.completed[index] ? " complete" : ""}`;
      button.textContent = String(index + 1).padStart(2, "0");
      button.disabled = index >= progress.unlocked;
      button.title = button.disabled ? "Complete the previous level to unlock" : `Level ${index + 1}: ${levels[index].title}`;
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-current", index === state.level ? "step" : "false");
      button.addEventListener("click", () => loadLevel(index));
      elements.levels.appendChild(button);
    }
  }

  function loadLevel(index) {
    if (index < 0 || index >= progress.unlocked || index >= levels.length) return;
    state.level = index;
    level = levels[index];
    state.pieces.clear();
    state.history = [];
    state.moves = 0;
    state.hintRevealed = false;
    invalidateRun();
    render();
  }

  function onCellClick(event, x, y) {
    if (level.sources.some((source) => source.x === x && source.y === y) || level.targets.some((target) => target.x === x && target.y === y)) return;
    if (level.walls.some(([wx, wy]) => wx === x && wy === y)) return;
    const position = key(x, y);
    const existing = state.pieces.get(position);
    if (state.erasing) {
      if (existing) {
        recordUndo();
        state.pieces.delete(position);
        state.moves += 1;
        invalidateRun();
        render();
        playTone(220, 0.05, "triangle");
      }
      return;
    }
    if (existing) {
      rotatePiece(x, y);
      return;
    }
    recordUndo();
    state.pieces.set(position, { type: state.selected, rotation: 0 });
    state.moves += 1;
    invalidateRun();
    render();
    playTone(380, 0.045, "square");
  }

  function rotatePiece(x, y) {
    const piece = state.pieces.get(key(x, y));
    if (!piece) return;
    recordUndo();
    piece.rotation = (piece.rotation + 1) % 4;
    state.moves += 1;
    invalidateRun();
    render();
    playTone(460, 0.04, "sine");
  }

  function onGridKey(event, x, y) {
    const delta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    if (delta) {
      event.preventDefault();
      const nx = Math.max(0, Math.min(WIDTH - 1, x + delta[0]));
      const ny = Math.max(0, Math.min(HEIGHT - 1, y + delta[1]));
      elements.grid.querySelector(`[data-x="${nx}"][data-y="${ny}"]`)?.focus();
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      const position = key(x, y);
      if (state.pieces.has(position)) {
        recordUndo();
        state.pieces.delete(position);
        state.moves += 1;
        invalidateRun();
        render();
      }
    } else if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      rotatePiece(x, y);
    }
  }

  function invalidateRun() {
    stopSimulationTimer();
    state.running = false;
    state.completed = false;
    state.activeCell = null;
    state.simulation = null;
    state.tick = -1;
    elements.status.textContent = "READY";
    elements.status.className = "status-pill";
    elements.stepReadout.textContent = "No signal run";
    document.getElementById("step-button").disabled = true;
    document.getElementById("step-back-button").disabled = true;
    document.getElementById("run-button").textContent = "Run Signal";
    document.getElementById("undo-button").disabled = state.history.length === 0;
  }

  function stopSimulationTimer() {
    if (simulationTimer) window.clearInterval(simulationTimer);
    simulationTimer = 0;
  }

  function addEvent(byTick, item) {
    if (!byTick.has(item.tick)) byTick.set(item.tick, []);
    const bucket = byTick.get(item.tick);
    if (!bucket.some((existing) => existing.x === item.x && existing.y === item.y && existing.color === item.color && existing.kind === item.kind)) bucket.push(item);
  }

  function traceSignals() {
    const byTick = new Map();
    const targetStates = new Map();
    let maxTick = 0;
    const queue = [];

    level.sources.forEach((source, sourceIndex) => {
      addEvent(byTick, { x: source.x, y: source.y, color: source.color, tick: 0, kind: "active" });
      const [dx, dy] = vectors[source.dir];
      queue.push({ x: source.x + dx, y: source.y + dy, incoming: opposite[source.dir], color: source.color, tick: 1, sourceIndex });
    });

    const bestArrival = new Map();
    const visitedTypes = new Set();
    let operations = 0;
    while (queue.length && operations < 2500) {
      queue.sort((a, b) => a.tick - b.tick);
      const node = queue.shift();
      operations += 1;
      if (node.tick > 120 || node.x < 0 || node.y < 0 || node.x >= WIDTH || node.y >= HEIGHT) continue;
      const position = key(node.x, node.y);
      const target = level.targets.find((item) => item.x === node.x && item.y === node.y);
      if (target) {
        const accepts = target.accepts || [node.color];
        const correctColor = accepts.includes(node.color);
        const correctTiming = (!target.minTick || node.tick >= target.minTick) && (!target.maxTick || node.tick <= target.maxTick);
        const correct = correctColor && correctTiming;
        addEvent(byTick, { x: node.x, y: node.y, color: node.color, tick: node.tick, kind: correct ? "active" : "blocked" });
        if (correct) {
          if (!targetStates.has(position)) targetStates.set(position, { arrivals: new Map(), required: accepts.slice() });
          const arrivals = targetStates.get(position).arrivals;
          if (!arrivals.has(node.color)) arrivals.set(node.color, []);
          arrivals.get(node.color).push(node.tick);
        }
        maxTick = Math.max(maxTick, node.tick);
        continue;
      }

      const piece = state.pieces.get(position);
      if (!piece) {
        addEvent(byTick, { x: node.x, y: node.y, color: node.color, tick: node.tick, kind: "blocked" });
        maxTick = Math.max(maxTick, node.tick);
        continue;
      }
      const ports = portsFor(piece);
      if (!ports.includes(node.incoming)) {
        addEvent(byTick, { x: node.x, y: node.y, color: node.color, tick: node.tick, kind: "blocked" });
        maxTick = Math.max(maxTick, node.tick);
        continue;
      }

      const visitKey = `${position}|${node.incoming}|${node.color}|${node.sourceIndex}`;
      if (bestArrival.has(visitKey) && bestArrival.get(visitKey) <= node.tick) continue;
      bestArrival.set(visitKey, node.tick);
      visitedTypes.add(piece.type);
      addEvent(byTick, { x: node.x, y: node.y, color: node.color, tick: node.tick, kind: "active" });
      maxTick = Math.max(maxTick, node.tick);
      const delay = piece.type === "relay" ? 1 : 0;
      ports.filter((port) => port !== node.incoming).forEach((port) => {
        const [dx, dy] = vectors[port];
        const nx = node.x + dx;
        const ny = node.y + dy;
        if (nx < 0 || ny < 0 || nx >= WIDTH || ny >= HEIGHT) {
          addEvent(byTick, { x: node.x, y: node.y, color: node.color, tick: node.tick + 1 + delay, kind: "blocked" });
          maxTick = Math.max(maxTick, node.tick + 1 + delay);
        } else {
          queue.push({ x: nx, y: ny, incoming: opposite[port], color: node.color, tick: node.tick + 1 + delay, sourceIndex: node.sourceIndex });
        }
      });
    }

    let latestTick = 0;
    let solved = true;
    level.targets.forEach((target) => {
      const position = key(target.x, target.y);
      const result = targetStates.get(position);
      const required = target.accepts || [];
      const complete = Boolean(result && required.every((color) => result.arrivals.has(color) && result.arrivals.get(color).length > 0));
      const arrivals = result ? Array.from(result.arrivals.values()).flat() : [];
      const targetLatest = arrivals.length ? Math.max(...arrivals) : 0;
      if (!complete) solved = false;
      latestTick = Math.max(latestTick, targetLatest);
      targetStates.set(position, { arrivals: result ? result.arrivals : new Map(), required, complete, latestTick: targetLatest });
    });
    const missingTypes = (level.requiredTypes || []).filter((type) => !visitedTypes.has(type));
    if (missingTypes.length) solved = false;
    maxTick = Math.max(maxTick, latestTick, 1);
    return { byTick, targetStates, maxTick, solved, latestTick, missingTypes };
  }

  function finishSignalRun() {
    stopSimulationTimer();
    state.running = false;
    document.getElementById("run-button").textContent = "Run Again";
    state.completed = state.simulation.solved;
    elements.status.textContent = state.completed ? "ALL TARGETS LOCKED" : (state.simulation.missingTypes.length ? "MISSING REQUIRED COMPONENT" : "SIGNAL ROUTE INCOMPLETE");
    elements.status.className = `status-pill ${state.completed ? "complete" : "warning"}`;
    if (state.completed) completeLevel();
    else showToast(state.simulation.missingTypes.length ? `Route the pulse through: ${state.simulation.missingTypes.join(", ")}.` : "Some targets did not receive the required signal at the required time.");
  }

  function completeLevel() {
    const index = state.level;
    const firstClear = !progress.completed[index];
    progress.completed[index] = true;
    if (!progress.bestMoves[index] || state.moves < progress.bestMoves[index]) progress.bestMoves[index] = state.moves;
    progress.unlocked = Math.min(levels.length, Math.max(progress.unlocked, index + 2));
    saveProgress();
    renderLevels();
    const bestScore = progress.bestMoves[index];
    const rating = bestScore <= level.moveTarget ? 3 : (bestScore <= Math.ceil(level.moveTarget * 1.5) ? 2 : 1);
    elements.best.textContent = `${progress.bestMoves[index]} MOVES / ${rating}`;
    if (firstClear) playSuccess();
    const nextMessage = index + 1 < levels.length ? "Next sector unlocked." : "Campaign complete. The network is restored.";
    showToast(`Signal verified. ${rating} / 3 routing rating. ${nextMessage}`);
  }

  function undoMove() {
    const snapshot = state.history.pop();
    if (!snapshot) return;
    state.pieces = new Map(snapshot.pieces.map(([position, piece]) => [position, { ...piece }]));
    state.moves = snapshot.moves;
    invalidateRun();
    render();
    playTone(250, 0.05, "triangle");
  }

  function playTone(frequency, duration, waveType) {
    if (muted) return;
    try {
      const AudioConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioConstructor) return;
      if (!audioContext) audioContext = new AudioConstructor();
      if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const start = audioContext.currentTime;
      oscillator.type = waveType || "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.055, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.015);
    } catch (_) {}
  }

  function playSuccess() {
    [440, 554, 659, 880].forEach((frequency, index) => {
      const timer = window.setTimeout(() => {
        audioTimers.delete(timer);
        playTone(frequency, 0.16, "sine");
      }, index * 100);
      audioTimers.add(timer);
    });
  }

  function teardown() {
    stopSimulationTimer();
    audioTimers.forEach((timer) => window.clearTimeout(timer));
    audioTimers.clear();
    if (audioContext) {
      audioContext.close().catch(() => {});
      audioContext = null;
    }
  }

  function startSignalRun() {
    if (state.running) {
      stopSimulationTimer();
      state.running = false;
      document.getElementById("run-button").textContent = "Resume Signal";
      elements.status.textContent = "SIGNAL PAUSED";
      return;
    }
    stopSimulationTimer();
    if (!state.simulation || state.tick >= state.simulation.maxTick) {
      state.simulation = traceSignals();
      state.tick = 0;
    }
    state.running = true;
    state.completed = false;
    elements.status.textContent = "SIGNAL RUNNING";
    elements.status.className = "status-pill";
    document.getElementById("run-button").textContent = "Pause Signal";
    const interval = reducedMotion ? 55 : 420;
    simulationTimer = window.setInterval(() => {
      state.tick += 1;
      elements.stepReadout.textContent = `Step ${state.tick} / ${state.simulation.maxTick}`;
      renderGrid();
      renderTargets();
      if (state.tick >= state.simulation.maxTick) finishSignalRun();
      updateStepControls();
    }, interval);
    elements.stepReadout.textContent = `Step 0 / ${state.simulation.maxTick}`;
    renderGrid();
    renderTargets();
    updateStepControls();
  }

  function updateStepControls() {
    document.getElementById("step-button").disabled = !state.simulation || state.tick >= state.simulation.maxTick;
    document.getElementById("step-back-button").disabled = !state.simulation || state.tick <= 0;
  }

  function moveSimulationStep(delta) {
    if (!state.simulation) return;
    stopSimulationTimer();
    state.running = false;
    document.getElementById("run-button").textContent = "Resume Signal";
    state.tick = Math.max(0, Math.min(state.simulation.maxTick, state.tick + delta));
    elements.stepReadout.textContent = `Step ${state.tick} / ${state.simulation.maxTick}`;
    renderGrid();
    renderTargets();
    updateStepControls();
    if (state.tick >= state.simulation.maxTick) finishSignalRun();
  }

  document.getElementById("remove-tool").addEventListener("click", (event) => {
    state.erasing = !state.erasing;
    event.currentTarget.setAttribute("aria-pressed", String(state.erasing));
    event.currentTarget.classList.toggle("selected", state.erasing);
    document.getElementById("grid-instruction").textContent = state.erasing ? "Erase mode selected. Click a placed part to remove it." : "Choose a component, then click an empty grid cell to place it.";
    renderRack();
  });

  document.getElementById("reset-button").addEventListener("click", () => {
    state.pieces.clear();
    state.history = [];
    state.moves = 0;
    state.hintRevealed = false;
    invalidateRun();
    render();
  });
  document.getElementById("run-button").addEventListener("click", startSignalRun);
  document.getElementById("step-button").addEventListener("click", () => moveSimulationStep(1));
  document.getElementById("step-back-button").addEventListener("click", () => moveSimulationStep(-1));
  document.getElementById("undo-button").addEventListener("click", undoMove);
  document.getElementById("hint-button").addEventListener("click", () => {
    state.hintRevealed = true;
    elements.hint.textContent = level.hint;
    playTone(620, 0.07, "sine");
  });
  document.getElementById("sound-button").addEventListener("click", (event) => {
    muted = !muted;
    event.currentTarget.setAttribute("aria-pressed", String(muted));
    event.currentTarget.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
    try { localStorage.setItem(SOUND_KEY, String(muted)); } catch (_) {}
    if (!muted) playTone(540, 0.06, "sine");
  });
  document.getElementById("motion-button").addEventListener("click", (event) => {
    reducedMotion = !reducedMotion;
    document.body.classList.toggle("reduced-motion", reducedMotion);
    event.currentTarget.textContent = reducedMotion ? "Motion: Reduced" : "Motion: On";
    event.currentTarget.setAttribute("aria-pressed", String(reducedMotion));
    try { localStorage.setItem(MOTION_KEY, String(reducedMotion)); } catch (_) {}
  });
  document.getElementById("help-button").addEventListener("click", () => document.getElementById("help-dialog").showModal());
  document.getElementById("close-help").addEventListener("click", () => document.getElementById("help-dialog").close());
  document.getElementById("help-dialog").addEventListener("click", (event) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });
  window.addEventListener("pagehide", teardown);
  window.addEventListener("message", (event) => {
    if (!event.data || typeof event.data !== "object") return;
    if (event.source !== window.parent) return;
    const type = event.data.type;
    if (type === "ARCADEVERSE_PAUSE" || type === "ARCADEVERSE_TEARDOWN") {
      state.resumeAfterHost = state.resumeAfterHost || (type === "ARCADEVERSE_PAUSE" && state.running);
      stopSimulationTimer();
      state.running = false;
      document.getElementById("run-button").textContent = "Resume Signal";
      if (audioContext && audioContext.state === "running") audioContext.suspend().catch(() => {});
      if (type === "ARCADEVERSE_TEARDOWN") teardown();
    } else if (type === "ARCADEVERSE_RESUME") {
      if (audioContext && audioContext.state === "suspended") audioContext.resume().catch(() => {});
      if (state.resumeAfterHost) {
        state.resumeAfterHost = false;
        startSignalRun();
      }
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.running) {
      state.resumeAfterHost = true;
      stopSimulationTimer();
      state.running = false;
      document.getElementById("run-button").textContent = "Resume Signal";
    } else if (!document.hidden && state.resumeAfterHost) {
      state.resumeAfterHost = false;
      startSignalRun();
    }
  });
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undoMove();
    }
  });

  let toastTimer = 0;
  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), 2200);
  }

  document.body.classList.toggle("reduced-motion", reducedMotion);
  render();
})();
