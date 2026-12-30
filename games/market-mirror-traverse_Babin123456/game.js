"use strict";
const get = (id) => document.getElementById(id);
const modal = document.querySelector("dialog");
const map = get("tiles");
const routes = [
  { shop: "Spice alley", path: [12, 14, 2, 5], decoys: [7, 22] },
  { shop: "Silk exchange", path: [6, 10, 28, 25, 13, 15], decoys: [2, 23] },
  {
    shop: "Copper court",
    path: [24, 26, 2, 5, 17, 16, 28],
    decoys: [6, 9, 19],
  },
  {
    shop: "Glass arcade",
    path: [0, 3, 21, 19, 7, 11, 29, 27],
    decoys: [4, 12, 16],
  },
  {
    shop: "Midnight souk",
    path: [18, 20, 2, 5, 29, 25, 7, 9, 21, 22],
    decoys: [0, 10, 16],
  },
];
const manual =
  "Send the amber beam from the lantern to the eight-point star. Tap a silver mirror to switch its diagonal. Each flip spends one turn. The shutters close when your turns run out.\n\nUse arrows to move between mirrors and Space or Enter to rotate. U undoes a flip, P pauses, R restarts the campaign and ? opens this guide.\n\nClear five stalls. Earn 100 gold per stall plus 10 per unused turn. A missed stall can be retried.";
let stage = 0,
  gold = 0,
  mirrors,
  historyStack,
  budget,
  source,
  target,
  focused;
const x = (id) => id % 6;
const y = (id) => Math.floor(id / 6);
const center = (id) => [100 * x(id) + 50, 100 * y(id) + 50];
function direction(a, b) {
  return [Math.sign(x(b) - x(a)), Math.sign(y(b) - y(a))];
}
function layout(route) {
  const pieces = new Map();
  const path = route.path;
  for (let i = 1; i < path.length - 1; i++) {
    const [dx, dy] = direction(path[i - 1], path[i]);
    const [nx, ny] = direction(path[i], path[i + 1]);
    const backslash = dx === ny && dy === nx;
    pieces.set(path[i], !backslash);
  }
  for (const tile of route.decoys) pieces.set(tile, tile % 2 === 0);
  return pieces;
}
function trace(start, end, glass) {
  let cell = start,
    dx = 1,
    dy = 0;
  const seen = new Set();
  const points = [center(start)];
  while (true) {
    const col = x(cell) + dx,
      row = y(cell) + dy;
    if (col < 0 || col >= 6 || row < 0 || row >= 5) {
      const [cx, cy] = center(cell);
      points.push([cx + dx * 50, cy + dy * 50]);
      return { points, result: "edge" };
    }
    cell = row * 6 + col;
    points.push(center(cell));
    if (cell === end) return { points, result: "lit" };
    if (cell === start) return { points, result: "return" };
    const key = [cell, dx, dy].join("/");
    if (seen.has(key)) return { points, result: "loop" };
    seen.add(key);
    if (glass.has(cell)) {
      const sign = glass.get(cell) ? 1 : -1;
      [dx, dy] = [dy * sign, dx * sign];
    }
  }
}
const lantern =
  '<path d="M36 31V21Q50 4 64 21V31M50 73V94" stroke="#ffd279" fill="none" stroke-width="5"/><rect x="22" y="27" width="56" height="50" rx="20" fill="#df623b"/><ellipse cx="50" cy="52" rx="14" ry="25" fill="#ffdd77"/><path d="M30 27H70M30 77H70" stroke="#ffbd65" stroke-width="7"/>';
const star =
  '<path d="M50 6 59 31 81 19 69 41 94 50 69 59 81 81 59 69 50 94 41 69 19 81 31 59 6 50 31 41 19 19 41 31Z" fill="#FFBE62"/><circle cx="50" cy="50" r="14" fill="#6d3646"/>';
function mirrorArt(backslash) {
  return (
    '<g transform="rotate(' +
    (backslash ? 45 : -45) +
    ' 50 50)"><circle cx="50" cy="50" r="19" fill="#ad7652"/><rect x="5" y="42" width="90" height="16" rx="7" fill="#7ecbcc"/><path d="M14 46H86" stroke="#fff" stroke-width="4"/><circle cx="50" cy="50" r="5" fill="#ffe3ae"/></g>'
  );
}
function drawCell(id) {
  const tile = map.children[id];
  let art = "";
  let label = "";
  if (id === source) {
    art = lantern;
    label = "Entry lantern";
  }
  if (id === target) {
    art = star;
    label = "Target star";
  }
  if (mirrors.has(id)) {
    art = mirrorArt(mirrors.get(id));
    label =
      "Mirror row " +
      (y(id) + 1) +
      ", column " +
      (x(id) + 1) +
      (mirrors.get(id) ? ", backslash" : ", slash");
  }
  if (label) {
    tile.setAttribute("aria-label", label);
    tile.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 100 100">' + art + "</svg>";
  }
}
function load() {
  const route = routes[stage];
  source = route.path[0];
  target = route.path.at(-1);
  mirrors = layout(route);
  historyStack = [];
  budget = route.path.length + 2;
  map.replaceChildren();
  for (let i = 0; i < 30; i++) {
    const tile = document.createElement(mirrors.has(i) ? "button" : "div");
    if (mirrors.has(i)) {
      tile.onclick = () => flip(i);
      tile.onfocus = () => (focused = i);
    } else tile.setAttribute("role", "img");
    map.append(tile);
    drawCell(i);
  }
  focused = route.path[1];
  refresh();
}
function popup(title, detail, action, next) {
  modal.querySelector("h2").textContent = title;
  get("detail").textContent = detail;
  get("continue").textContent = action;
  modal.oncancel = (e) => e.preventDefault();
  modal.onclose = () => {
    if (next) next();
    map.children[focused].focus({ preventScroll: true });
  };
  modal.showModal();
}
function refresh() {
  const beam = trace(source, target, mirrors);
  get("light").setAttribute(
    "points",
    beam.points.map((pair) => pair.join(",")).join(" "),
  );
  const left = budget - historyStack.length;
  get("left").textContent = left;
  get("score").textContent = gold;
  get("stage").textContent = stage + 1 + " / " + routes.length;
  get("undo").disabled = !historyStack.length;
  const messages = {
    edge: "Beam exits the market. Turn a mirror along its path.",
    return: "Beam returned to the lantern.",
    loop: "Break the mirror loop.",
    lit: "Star lit!",
  };
  get("report").textContent =
    routes[stage].shop + " - " + messages[beam.result];
  if (beam.result === "lit") {
    const reward = 100 + left * 10;
    gold += reward;
    get("score").textContent = gold;
    const done = stage === routes.length - 1;
    popup(
      done ? "Market illuminated" : "Stall illuminated",
      "Earned " + reward + " gold. Your purse holds " + gold + " gold.",
      done ? "Play again" : "Next stall",
      () => {
        if (done) restart();
        else {
          stage++;
          load();
        }
      },
    );
  } else if (!left)
    popup(
      "Nightfall",
      "The shutters closed. Keep your gold and try this route again.",
      "Retry",
      load,
    );
}
function switchGlass(id) {
  mirrors.set(id, !mirrors.get(id));
  drawCell(id);
  refresh();
}
function flip(id) {
  if (modal.open) return;
  focused = id;
  historyStack.push(id);
  switchGlass(id);
}
function undo() {
  if (!historyStack.length || modal.open) return;
  focused = historyStack.pop();
  switchGlass(focused);
  map.children[focused].focus();
}
function restart() {
  stage = 0;
  gold = 0;
  load();
}
function pause() {
  popup("Paused", "Your lantern is safe.", "Resume");
}
function help() {
  popup("How to play", manual, "Play");
}
function navigate(dx, dy) {
  const candidates = [];
  for (const id of mirrors.keys()) {
    const a = x(id) - x(focused),
      b = y(id) - y(focused);
    const ahead = a * dx + b * dy;
    if (ahead <= 0) continue;
    const offset = Math.abs(a * dy - b * dx);
    candidates.push({ id, cost: ahead + offset * 3 });
  }
  candidates.sort((a, b) => a.cost - b.cost);
  if (candidates.length) map.children[candidates[0].id].focus();
}
get("undo").onclick = undo;
get("restart").onclick = restart;
get("pause").onclick = pause;
get("help").onclick = help;
document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key.toLowerCase();
  if (modal.open) {
    if (key === "p" && get("continue").textContent === "Resume") modal.close();
    return;
  }
  const actions = {
    u: undo,
    p: pause,
    r: restart,
    "?": help,
    arrowleft: () => navigate(-1, 0),
    arrowright: () => navigate(1, 0),
    arrowup: () => navigate(0, -1),
    arrowdown: () => navigate(0, 1),
  };
  if (Object.hasOwn(actions, key)) {
    event.preventDefault();
    if (!event.repeat || key.startsWith("arrow")) actions[key]();
  }
});
load();
help();
