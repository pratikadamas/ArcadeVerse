"use strict";
const channels = [
  { pier: "Lemon", sills: [2, 3, 4], bars: [1], levels: [1, 2, 3, 4, 5, 4, 3] },
  {
    pier: "Pepper",
    sills: [3, 5, 4, 3],
    bars: [0, 2],
    levels: [2, 3, 4, 5, 6, 5, 4, 3],
  },
  {
    pier: "Pearl",
    sills: [4, 2, 5, 6],
    bars: [1, 3],
    levels: [3, 4, 3, 2, 3, 4, 5, 6, 6, 5],
  },
  {
    pier: "Textile",
    sills: [3, 4, 6, 5, 4],
    bars: [0, 2, 4],
    levels: [1, 2, 3, 4, 5, 6, 6, 5, 4, 3],
  },
  {
    pier: "Amber",
    sills: [4, 3, 2, 5, 6, 4],
    bars: [0, 1, 3, 5],
    levels: [2, 3, 4, 3, 2, 3, 4, 5, 6, 6, 5, 4, 3],
  },
];
function depart(index) {
  const channel = channels[index];
  return {
    channel,
    index,
    position: 0,
    tick: 0,
    barriers: new Set(channel.bars),
    notice: "Check the gold forecast bar before crossing.",
  };
}
function docked(v) {
  return v.position === v.channel.sills.length;
}
function drift(v, action) {
  if (docked(v) || v.tick === v.channel.levels.length) return v;
  const water = v.channel.levels[v.tick];
  const height = v.channel.sills[v.position];
  const barriers = new Set(v.barriers);
  let position = v.position;
  let notice = "Moored for one tide.";
  if (action === "lift") {
    notice = barriers.delete(position)
      ? "Barrier lifted. The buoy stays moored."
      : "Already clear. A tide passed.";
  }
  if (action === "cast") {
    if (barriers.has(position)) notice = "Blocked sill. Buoy held in place.";
    else if (water < height) notice = "Too shallow. The buoy held its berth.";
    else {
      position++;
      notice = "Clear passage into basin " + (position + 1) + ".";
    }
  }
  return { ...v, tick: v.tick + 1, barriers, position, notice };
}
function fee(v) {
  return docked(v) ? 100 + 20 * (v.channel.levels.length - v.tick) : 0;
}
const screenUI = (id) => document.getElementById(id);
const chart = screenUI("sea");
const pane = document.querySelector("dialog");
let voyage = depart(0),
  pay = 0;
function draw(tag, attrs, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, val);
  if (text !== undefined) node.textContent = text;
  chart.append(node);
}
function slab(x, y, width, height, fill) {
  draw("rect", { x, y, width, height, fill });
}
function letter(x, y, text, fill = "#143552") {
  draw(
    "text",
    {
      x,
      y,
      fill,
      "font-size": 22,
      "text-anchor": "middle",
      "font-weight": "bold",
    },
    text,
  );
}
function profile(v) {
  chart.replaceChildren();
  const { sills, levels } = v.channel;
  const bay = 640 / (sills.length + 1);
  const surface = 260 - 30 * levels[Math.max(0, v.tick - 1)];
  draw("circle", { cx: 72, cy: 53, r: 32, fill: "#fff3a9" });
  for (let i = 0; i < 18; i++) {
    const height = 16 + ((i * 19) % 35);
    slab(i * 37, 80 - height, 35, height, "#87b5bc");
  }
  slab(0, surface, 640, 300 - surface, "#207f9c");
  for (let y = surface + 8; y < 296; y += 18) {
    for (let x = (y % 7) * 6; x < 630; x += 48) slab(x, y, 22, 2, "#52adc0");
  }
  slab(0, 260, 640, 40, "#143552");
  sills.forEach((h, i) => {
    const x = (i + 1) * bay,
      top = 260 - 30 * h;
    slab(x - 10, top, 20, 260 - top, "#27425a");
    slab(x - 14, top, 28, 6, "#ffce85");
    letter(x, 288, h, "#fff0c3");
    if (v.barriers.has(i)) {
      slab(x - 4, top - 45, 8, 45, "#a03835");
      slab(x - 16, top - 45, 32, 20, "#c73332");
      slab(x - 10, top - 38, 20, 5, "white");
    }
  });
  const berth = 640 - bay / 2;
  slab(berth - 24, 245, 48, 15, "#ffa15a");
  letter(berth, 288, "END", "#fff");
  const bx = (v.position + 0.5) * bay;
  slab(bx - 3, surface - 53, 6, 53, "#4b3343");
  draw("circle", { cx: bx, cy: surface - 52, r: 8, fill: "#ff742f" });
  draw("path", {
    d: "M" + (bx - 25) + " " + (surface - 14) + "h50l-9 25h-32Z",
    fill: "#f65a26",
    stroke: "#74332b",
    "stroke-width": 2,
  });
  slab(bx - 20, surface - 6, 40, 7, "#fff3cf");
}
function update() {
  const { channel, index, tick, position, notice, barriers } = voyage;
  screenUI("pay").textContent =
    channel.pier + " " + (index + 1) + "/5\n" + pay + " tokens";
  const forecast = screenUI("forecast");
  forecast.replaceChildren();
  channel.levels.forEach((level, i) => {
    const bar = document.createElement("span");
    bar.textContent = level;
    bar.className = i < tick ? "past" : i === tick ? "next" : "";
    bar.style.height = 22 + level * 12 + "%";
    bar.setAttribute("aria-label", "Turn " + (i + 1) + ", water " + level);
    forecast.append(bar);
  });
  profile(voyage);
  const info = docked(voyage)
    ? "Safe berth"
    : "Next tide " +
      (channel.levels[tick] ?? "ended") +
      " / sill " +
      channel.sills[position] +
      (barriers.has(position) ? " / blocked" : " / clear");
  screenUI("pilot").textContent = info + "\n" + notice;
}
function message(title, copy, action, then) {
  pane.querySelector("h2").textContent = title;
  pane.querySelector("p").textContent = copy;
  screenUI("resume").textContent = action;
  pane.onclose = () => {
    if (then) then();
    screenUI("cast").focus();
  };
  pane.showModal();
}
function reset() {
  pay = 0;
  voyage = depart(0);
  update();
}
function act(action) {
  if (pane.open) return;
  voyage = drift(voyage, action);
  pay += fee(voyage);
  update();
  const { index, channel, tick } = voyage;
  if (docked(voyage)) {
    const last = index === channels.length - 1;
    message(
      last ? "Harbor secured" : "Buoy delivered",
      "Earned " + fee(voyage) + " tokens. Total " + pay + ".",
      last ? "Play again" : "Next basin",
      last
        ? reset
        : () => {
            voyage = depart(index + 1);
            update();
          },
    );
  } else if (tick === channel.levels.length) {
    message(
      "Tide exhausted",
      "Try clearing a barrier during low water. Earlier rewards are safe.",
      "Retry",
      () => {
        voyage = depart(index);
        update();
      },
    );
  }
}
function guide() {
  message(
    "How to play",
    "Escort each buoy to END. The gold bar predicts water for your next action. The drawing shows the last tide.\n\nCross (C) if water meets or exceeds the next sill number. Clear a red barrier with L first. Wait (W) to let a shallow tide pass. Each action uses one bar.\n\nEach delivery earns 100 plus 20 per unused bar. P pauses, H opens help and R restarts all five routes.",
    "Take command",
  );
}
const keys = {
  c: "cast",
  l: "lift",
  w: "wait",
  p: "stop",
  r: "reset",
  h: "manual",
};
for (const id of ["cast", "lift", "wait"]) screenUI(id).onclick = () => act(id);
screenUI("manual").onclick = guide;
screenUI("reset").onclick = reset;
screenUI("stop").onclick = () =>
  message("Paused", "The tide is frozen.", "Resume");
document.addEventListener("keydown", (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
  const key = e.key.toLowerCase();
  if (pane.open) {
    if (key === "p" && screenUI("resume").textContent === "Resume")
      pane.close();
    return;
  }
  if (Object.hasOwn(keys, key)) {
    e.preventDefault();
    screenUI(keys[key]).click();
  }
});
update();
guide();
