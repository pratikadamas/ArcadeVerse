"use strict";
const jobs = [
  { shop: "Herbs", rows: 3, inlets: [1], outlets: [3] },
  { shop: "Spices", rows: 3, inlets: [0, 4], outlets: [1, 3] },
  { shop: "Fruit", rows: 4, inlets: [1, 2, 3], outlets: [0, 1, 2] },
  { shop: "Pottery", rows: 4, inlets: [0, 3, 4], outlets: [2, 3, 4] },
  { shop: "Cloth", rows: 5, inlets: [0, 1, 2, 3], outlets: [1, 2, 3, 4] },
];
function roof(index) {
  return {
    index,
    tiles: Array(jobs[index].rows * 5).fill(null),
    placements: 0,
    tests: 0,
  };
}
function place(board, cell) {
  const tiles = board.tiles.slice();
  const cycle = [null, 0, 1, -1];
  tiles[cell] = cycle[(cycle.indexOf(tiles[cell]) + 1) % cycle.length];
  return { ...board, tiles, placements: board.placements + 1 };
}
function inspect(board) {
  const job = jobs[board.index];
  const leaks = new Set(),
    flow = new Set(),
    drained = new Set();
  board.tiles.forEach((tile, id) => {
    if (tile === null) leaks.add(id);
  });
  let trouble = "";
  for (const inlet of job.inlets) {
    let column = inlet;
    for (let row = 0; row < job.rows; row++) {
      const id = row * 5 + column;
      const offset = board.tiles[id];
      if (offset === null) break;
      if (flow.has(id)) {
        leaks.add(id);
        trouble = "Two streams share one shingle.";
        break;
      }
      flow.add(id);
      column += offset;
      if (column < 0 || column > 4) {
        leaks.add(id);
        trouble = "Water spills over a side.";
        break;
      }
      if (row === job.rows - 1) {
        if (!job.outlets.includes(column) || drained.has(column)) {
          leaks.add(id);
          trouble = "Aim each stream into its own blue drain.";
        } else drained.add(column);
      }
    }
  }
  const topOpen = board.tiles.slice(0, 5).some((t) => t === null);
  const bare = board.tiles.filter((t) => t === null).length;
  if (topOpen) trouble = "Unsealed top seam. Cover every ridge gap.";
  else if (bare) trouble = bare + " exposed spaces remain.";
  const dry = !leaks.size && drained.size === job.outlets.length;
  return { leaks, flow, dry, trouble };
}
const screenUI = (id) => document.getElementById(id);
const dialog = document.querySelector("dialog");
const grid = screenUI("slope");
const names = { null: "bare", 0: "straight", 1: "right", "-1": "left" };
let board = roof(0),
  credit = 0;
function band(id, markers, label) {
  const host = screenUI(id);
  host.replaceChildren();
  for (let col = 0; col < 5; col++) {
    const chip = document.createElement("span");
    const wet = markers.includes(col);
    chip.textContent = wet ? label : col + 1;
    chip.classList.toggle("wet", wet);
    host.append(chip);
  }
}
function channel(value) {
  if (value === null) return "+";
  const x = 30 + value * 22;
  return (
    '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 2V19L' +
    x +
    ' 45" fill="none" stroke="#ffebbc" stroke-width="6" stroke-linecap="round"/><path fill="#ffebbc" d="M' +
    x +
    ' 54l-8 -12h16Z"/></svg>'
  );
}
function paint(report) {
  const job = jobs[board.index];
  screenUI("contract").textContent =
    job.shop +
    " " +
    (board.index + 1) +
    "/5 · " +
    credit +
    " coins · " +
    board.placements +
    " edits";
  board.tiles.forEach((type, i) => {
    const tile = grid.children[i];
    tile.innerHTML = channel(type);
    tile.className = type === null ? "" : "clay";
    tile.classList.toggle("path", Boolean(report?.flow.has(i)));
    tile.classList.toggle("leak", Boolean(report?.leaks.has(i)));
    tile.setAttribute(
      "aria-label",
      "Row " +
        (1 + Math.floor(i / 5)) +
        ", column " +
        (1 + (i % 5)) +
        ", " +
        names[type],
    );
  });
  screenUI("diagnosis").textContent = report
    ? report.trouble || "All drains flowing."
    : "Cover every gap. Route each rain inlet to a separate drain.";
}
function build(index) {
  board = roof(index);
  const job = jobs[index];
  band("ridge", job.inlets, "RAIN");
  band("gutter", job.outlets, "DRAIN");
  grid.replaceChildren();
  board.tiles.forEach((_, i) => {
    const tile = document.createElement("button");
    tile.style.zIndex = job.rows - Math.floor(i / 5);
    tile.onclick = () => {
      board = place(board, i);
      paint();
    };
    grid.append(tile);
  });
  paint();
}
function show(title, body, action, callback) {
  dialog.querySelector("h2").textContent = title;
  dialog.querySelector("p").textContent = body;
  screenUI("dismiss").textContent = action;
  dialog.onclose = () => {
    if (callback) callback();
    grid.firstElementChild.focus();
  };
  dialog.showModal();
}
function restart() {
  credit = 0;
  build(0);
}
function rain() {
  board.tests++;
  const report = inspect(board);
  paint(report);
  if (!report.dry) return;
  const gain = Math.max(40, 200 - board.placements - 5 * (board.tests - 1));
  credit += gain;
  const last = board.index === jobs.length - 1;
  show(
    last ? "Storm cleared" : "Roof sealed",
    "This roof earned " + gain + " coins. Total " + credit + ".",
    last ? "Start over" : "Next shop",
    last ? restart : () => build(board.index + 1),
  );
}
function instructions() {
  show(
    "How to play",
    "Tap a space or use arrows and Space to cycle bare, straight, right and left shingles. Each covers one space and overlaps the row below.\n\nCover the whole roof. A stream entering at RAIN shifts by the arrow on each row, including the last. Each must reach a different blue drain. Streams cannot share tiles.\n\nT tests the roof. Yellow dashes show problems. Fewer edits and tests earn more. X strips the current roof, P pauses and R restarts.",
    "Lay shingles",
  );
}
screenUI("clear").onclick = () => {
  board.tiles.fill(null);
  board.placements += 5;
  paint();
};
screenUI("how").onclick = instructions;
screenUI("test").onclick = rain;
screenUI("again").onclick = restart;
screenUI("break").onclick = () =>
  show("Paused", "Roof plan saved for this pause.", "Resume");
document.addEventListener("keydown", (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (dialog.open) {
    if (k === "p" && screenUI("dismiss").textContent === "Resume")
      dialog.close();
    return;
  }
  const step = { arrowleft: -1, arrowright: 1, arrowup: -5, arrowdown: 5 };
  const keys = { p: "break", r: "again", h: "how", t: "test", x: "clear" };
  if (Object.hasOwn(step, k)) {
    e.preventDefault();
    const at = Array.from(grid.children).indexOf(document.activeElement);
    grid.children[at < 0 ? 0 : at + step[k]]?.focus();
  } else if (Object.hasOwn(keys, k)) {
    e.preventDefault();
    screenUI(keys[k]).click();
  }
});
build(0);
instructions();
