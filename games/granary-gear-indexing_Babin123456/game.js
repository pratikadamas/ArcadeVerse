"use strict";
const batches = [
  { crop: "Oats", sizes: [6, 6, 6], start: [5, 1, 3], targets: [0, 2, 1] },
  { crop: "Millet", sizes: [8, 6, 8], start: [2, 4, 3], targets: [4, 1, 5] },
  { crop: "Rye", sizes: [8, 10, 6], start: [7, 5, 1], targets: [3, 0, 4] },
  { crop: "Barley", sizes: [12, 8, 10], start: [2, 7, 4], targets: [8, 3, 1] },
  { crop: "Wheat", sizes: [12, 10, 12], start: [6, 2, 8], targets: [0, 5, 11] },
];
function prime(index) {
  return {
    index,
    positions: batches[index].start.slice(),
    pins: [false, false, false],
    moves: 0,
    selected: 0,
  };
}
function indexed(mill, i) {
  return mill.positions[i] === batches[mill.index].targets[i];
}
function ready(mill) {
  return mill.positions.every((_, i) => indexed(mill, i));
}
function rotate(mill, direction) {
  const axle = mill.selected;
  if (mill.pins[axle]) return mill;
  const positions = mill.positions.map((pos, i) => {
    const distance = Math.abs(i - axle);
    if (mill.pins[i] || distance > 1) return pos;
    const size = batches[mill.index].sizes[i];
    const offset = distance === 0 ? direction : -direction;
    return (pos + offset + size) % size;
  });
  return { ...mill, positions, moves: mill.moves + 1 };
}
function lock(mill) {
  const i = mill.selected;
  if (!indexed(mill, i)) return mill;
  const pins = mill.pins.slice();
  pins[i] = !pins[i];
  return { ...mill, pins };
}
function sacks(mill) {
  return ready(mill) ? Math.max(10, 60 - mill.moves) : 0;
}
const screenUI = (id) => document.getElementById(id);
const modal = document.querySelector("dialog");
const millNode = screenUI("mill");
const labels = ["West", "Center", "East"];
let mill = prime(0),
  bank = 0;
function point(index, count, radius) {
  const angle = (2 * Math.PI * index) / count;
  return [100 + Math.sin(angle) * radius, 100 - Math.cos(angle) * radius];
}
function brass(size) {
  const contour = [];
  for (let i = 0; i < size; i++) {
    for (const [delta, radius] of [
      [-0.5, 68],
      [-0.26, 68],
      [-0.19, 79],
      [0.19, 79],
      [0.26, 68],
    ]) {
      contour.push(point(i + delta, size, radius).join(","));
    }
  }
  return (
    '<polygon points="' +
    contour.join(" ") +
    '" fill="#c18c41" stroke="#ffe3a1" stroke-width="2"/>'
  );
}
function wheel(i) {
  const batch = batches[mill.index];
  const size = batch.sizes[i];
  const angle = (360 * mill.positions[i]) / size;
  const target = (360 * batch.targets[i]) / size;
  const rim = indexed(mill, i) ? "#7affb9" : "#ffa887";
  let markup = '<svg viewBox="0 0 200 200" aria-hidden="true">';
  markup +=
    '<circle cx="100" cy="100" r="91" fill="#181511" stroke="#755d33" stroke-width="2"/>';
  markup += '<g transform="rotate(' + angle + ' 100 100)">' + brass(size);
  markup +=
    '<circle cx="100" cy="100" r="57" fill="#79502a" stroke="#efca76" stroke-width="3"/>';
  for (let k = 0; k < size; k++) {
    const [x, y] = point(k, size, 44);
    markup += '<circle cx="' + x + '" cy="' + y + '" r="7" fill="#301d13"/>';
  }
  markup +=
    '<path d="M100 22L111 101H89Z" fill="#fff7d1" stroke="#623913" stroke-width="2"/></g>';
  markup +=
    '<path transform="rotate(' +
    target +
    ' 100 100)" d="M84 3H116L100 20Z" fill="' +
    rim +
    '"/>';
  markup +=
    '<circle cx="100" cy="100" r="19" fill="#201f19" stroke="' +
    rim +
    '" stroke-width="4"/>';
  if (mill.pins[i])
    markup += '<rect x="92" y="92" width="16" height="16" fill="#87e3aa"/>';
  return markup + "</svg>";
}
function refresh(message) {
  const batch = batches[mill.index];
  document.querySelector("output").textContent =
    batch.crop +
    " · " +
    (mill.index + 1) +
    "/5 · " +
    bank +
    " sacks · " +
    mill.moves +
    " turns";
  labels.forEach((name, i) => {
    const button = millNode.children[i];
    button.innerHTML =
      i +
      1 +
      " " +
      name +
      wheel(i) +
      mill.positions[i] +
      " / " +
      batch.targets[i] +
      "<br>" +
      (mill.pins[i] ? "Locked" : indexed(mill, i) ? "Aligned" : "Free");
    button.setAttribute("aria-pressed", String(mill.selected === i));
    button.classList.toggle("locked", mill.pins[i]);
  });
  screenUI("pin").textContent = mill.pins[mill.selected]
    ? "Unlock (L)"
    : "Lock (L)";
  screenUI("log").textContent =
    message ||
    (ready(mill)
      ? "Pointers aligned. Release the grain."
      : labels[mill.selected] +
        " selected. Match position to target, then lock.");
}
function select(i) {
  mill = { ...mill, selected: i };
  refresh();
}
function step(dir) {
  const next = rotate(mill, dir);
  const blocked = next === mill;
  mill = next;
  refresh(blocked ? "Locked axle. Select another wheel or unlock." : "");
}
function toggle() {
  if (!indexed(mill, mill.selected))
    return refresh("Align the pointer before locking.");
  mill = lock(mill);
  refresh();
}
function notice(heading, text, label, next) {
  modal.querySelector("h2").textContent = heading;
  modal.querySelector("p").textContent = text;
  screenUI("ok").textContent = label;
  screenUI("ok").onclick = () => {
    modal.close();
    if (next) next();
    millNode.children[mill.selected].focus();
  };
  modal.oncancel = (e) => e.preventDefault();
  modal.showModal();
}
function restart() {
  bank = 0;
  mill = prime(0);
  refresh();
}
function release() {
  if (!ready(mill))
    return refresh("Feed gate closed. All three wheels must align.");
  bank += sacks(mill);
  if (mill.index === batches.length - 1) {
    notice(
      "Granary full",
      "Five batches yielded " + bank + " sacks.",
      "New harvest",
      restart,
    );
  } else {
    notice(
      "Batch released",
      "Earned " + sacks(mill) + " sacks. Total " + bank + ".",
      "Next crop",
      () => {
        mill = prime(mill.index + 1);
        refresh();
      },
    );
  }
}
function guide() {
  notice(
    "How to play",
    "Tap a brass wheel or press 1, 2 or 3. The numbers show current position and target. D steps forward and A reverses. Adjacent free wheels step in the opposite direction.\n\nL locks an aligned axle or unlocks it. Try pinning the center first. When all three match, press Space to release grain. Each turn costs one of 60 sacks per batch, with ten guaranteed.\n\nH opens help, P pauses and R restarts.",
    "Start milling",
  );
}
labels.forEach((_, i) => {
  const b = document.createElement("button");
  b.onclick = () => select(i);
  millNode.append(b);
});
const actions = {
  back: () => step(-1),
  forward: () => step(1),
  pin: toggle,
  spill: release,
  new: restart,
  how: guide,
  pause: () =>
    notice("Mill stopped", "The axle positions are preserved.", "Resume"),
};
for (const [id, action] of Object.entries(actions))
  screenUI(id).onclick = action;
document.addEventListener("keydown", (event) => {
  if (event.altKey || event.metaKey || event.ctrlKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (modal.open) {
    if (key === "p" && screenUI("ok").textContent === "Resume") modal.close();
    return;
  }
  if (["1", "2", "3"].includes(key)) select(Number(key) - 1);
  const ids = {
    a: "back",
    d: "forward",
    l: "pin",
    " ": "spill",
    h: "how",
    p: "pause",
    r: "new",
  };
  if (Object.hasOwn(ids, key)) {
    event.preventDefault();
    screenUI(ids[key]).click();
  }
});
refresh();
guide();
