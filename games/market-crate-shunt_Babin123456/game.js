"use strict";
const yards = [
  [2, 1, 3],
  [3, 1, 4, 2],
  [4, 2, 5, 1, 3],
  [5, 3, 2, 6, 1, 4],
  [6, 4, 7, 3, 1, 5, 2],
  [8, 5, 3, 7, 6, 2, 4, 1],
];
const tracks = ["Intake", "Spur A", "Spur B", "Sent"];
function marshal(level) {
  return { level, rails: [yards[level].slice(), [], [], []], moves: 0 };
}
function capacity(level, index) {
  return index === 0 || index === 3
    ? yards[level].length
    : Math.ceil(yards[level].length / 2);
}
function route(yard, source, destination) {
  if (source === destination || source === 3) return yard;
  const rails = yard.rails.map((track) => track.slice());
  if (!rails[source].length) return yard;
  if (rails[destination].length >= capacity(yard.level, destination))
    return yard;
  const cart = rails[source][0];
  if (destination === 3 && cart !== rails[3].length + 1) return yard;
  rails[source].shift();
  if (destination === 3) rails[3].push(cart);
  else rails[destination].unshift(cart);
  return { level: yard.level, rails, moves: yard.moves + 1 };
}
function cleared(yard) {
  return yard.rails[3].length === yards[yard.level].length;
}
function payout(yard) {
  return cleared(yard) ? Math.max(30, 200 - yard.moves * 5) : 0;
}
const screenUI = (id) => document.getElementById(id);
const popup = document.querySelector("dialog");
const bays = screenUI("tracks");
let yard = marshal(0);
let logbook = [];
let bank = 0;
let active = null;
function build() {
  tracks.forEach((name, i) => {
    const row = document.createElement(i === 3 ? "div" : "button");
    row.className = i === 3 ? "rail arrived" : "rail";
    const title = document.createElement("strong");
    title.textContent = i === 3 ? name : i + 1 + " " + name;
    row.append(title);
    const bed = document.createElement("span");
    bed.className = "bed";
    row.append(bed);
    row.append(document.createElement("small"));
    if (i !== 3) row.onclick = () => choose(i);
    bays.append(row);
  });
}
function paint(message) {
  yard.rails.forEach((line, index) => {
    const button = bays.children[index];
    const bed = button.querySelector(".bed");
    bed.replaceChildren();
    for (const number of line) {
      const wagon = document.createElement("span");
      wagon.className = "cart";
      wagon.textContent = number;
      bed.append(wagon);
    }
    if (index !== 3)
      button.setAttribute("aria-pressed", String(index === active));
    button.setAttribute(
      "aria-label",
      tracks[index] + " " + (line.join(", ") || "empty"),
    );
    button.querySelector("small").textContent =
      line.length + "/" + capacity(yard.level, index);
  });
  screenUI("undo").disabled = logbook.length === 0;
  screenUI("send").disabled = active === null;
  screenUI("quota").textContent =
    "Train " +
    (yard.level + 1) +
    "/6 · " +
    yard.moves +
    " moves · " +
    bank +
    " credits";
  screenUI("signal").textContent =
    message ||
    "Select a track. Next dispatch is cart " + (yard.rails[3].length + 1) + ".";
}
function choose(index) {
  if (popup.open) return;
  if (active === null) {
    if (!yard.rails[index].length) {
      paint("An empty spur can receive a cart. Select a loaded track first.");
      return;
    }
    active = index;
    paint(
      "Cart " +
        yard.rails[index][0] +
        " selected. Choose its destination or dispatch.",
    );
    return;
  }
  if (index === active) {
    active = null;
    paint();
    return;
  }
  const next = route(yard, active, index);
  if (next === yard) {
    paint(
      index === 3
        ? "Dispatch cart " + (yard.rails[3].length + 1) + " first."
        : "That spur is full.",
    );
    return;
  }
  logbook.push(yard);
  yard = next;
  active = null;
  paint();
  if (cleared(yard)) settle();
}
function restore() {
  active = null;
  if (logbook.length) yard = logbook.pop();
  paint();
}
function begin(level) {
  yard = marshal(level);
  active = null;
  logbook = [];
  paint();
}
function restart() {
  bank = 0;
  begin(0);
}
function modal(title, copy, label, action) {
  popup.querySelector("h2").textContent = title;
  popup.querySelector("p").textContent = copy;
  screenUI("ok").textContent = label;
  screenUI("ok").onclick = () => {
    popup.close();
    if (action) action();
    bays.children[0].focus();
  };
  popup.oncancel = (e) => e.preventDefault();
  popup.showModal();
}
function settle() {
  const pay = payout(yard);
  bank += pay;
  paint("Train complete.");
  if (yard.level === yards.length - 1) {
    modal(
      "Last train out",
      "Six trains cleared for " + bank + " credits.",
      "Play again",
      restart,
    );
  } else {
    modal(
      "Departed",
      "Earned " + pay + " credits for " + yard.moves + " moves.",
      "Next train",
      () => begin(yard.level + 1),
    );
  }
}
function help() {
  modal(
    "How to play",
    "Send carts in order starting at 1. The leftmost cart on each track is available. Select a track with 1, 2 or 3 and then choose a different track to put the cart at its front. Empty spurs are valid destinations. Select the same track to cancel.\n\nUse D to dispatch a selected cart. Each move costs five credits from a 200 credit fare, down to 30. U undoes one move and T retries this train.\n\nP pauses, H shows help and R restarts the six trains.",
    "To the yard",
  );
}
function pause() {
  modal("Signals held", "The current train is waiting.", "Resume");
}
const controls = {
  send: () => {
    if (active !== null) choose(3);
  },
  undo: restore,
  retry: () => begin(yard.level),
  help,
  brake: pause,
  new: restart,
};
for (const [name, handler] of Object.entries(controls))
  screenUI(name).onclick = handler;
const shortcuts = {
  d: "send",
  u: "undo",
  t: "retry",
  h: "help",
  p: "brake",
  r: "new",
};
document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (popup.open) {
    if (key === "p" && screenUI("ok").textContent === "Resume")
      screenUI("ok").click();
    return;
  }
  if (["1", "2", "3"].includes(key)) {
    event.preventDefault();
    choose(Number(key) - 1);
  } else if (Object.hasOwn(shortcuts, key)) {
    event.preventDefault();
    screenUI(shortcuts[key]).click();
  }
});
build();
paint();
help();
