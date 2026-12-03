const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(__dirname, "..", "assets/js/app.js"), "utf8");

function loadHelpers(localStorage) {
  const block = app.split("// --- play counts: start ---")[1].split("// --- play counts: end ---")[0];
  const document = { querySelectorAll: () => [] };
  return vm.runInNewContext(`${block}\n({ getPlayCounts, playsBadgeMarkup, recordPlayCount })`, { localStorage, document });
}

function memoryStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

test("each launch adds one play for that game", () => {
  const storage = memoryStorage();
  const { recordPlayCount, getPlayCounts } = loadHelpers(storage);
  recordPlayCount("snake");
  recordPlayCount("snake");
  recordPlayCount("pong");
  assert.deepStrictEqual({ ...getPlayCounts() }, { snake: 2, pong: 1 });
});

test("bad saved data is ignored", () => {
  for (const raw of ["{broken", "null", "[1]", '{"a":"7","b":-1,"c":1.5}']) {
    const { getPlayCounts } = loadHelpers(memoryStorage({ arcadeverse_play_counts: raw }));
    assert.deepStrictEqual({ ...getPlayCounts() }, {}, raw);
  }
});

test("blocked storage does not throw and shows no badge", () => {
  const blocked = () => {
    throw new Error("SecurityError");
  };
  const helpers = loadHelpers({ getItem: blocked, setItem: blocked });
  assert.doesNotThrow(() => helpers.recordPlayCount("snake"));
  assert.strictEqual(helpers.playsBadgeMarkup(helpers.getPlayCounts().snake), "");
});

test("badge shows the count only when there is one", () => {
  const { playsBadgeMarkup } = loadHelpers(memoryStorage());
  assert.strictEqual(playsBadgeMarkup(0), "");
  assert.match(playsBadgeMarkup(3), /aria-label="Played 3 times"[^>]*>.*<\/svg>3<\/span>/);
});

test("cards, launch and the Most Played sort use the counts", () => {
  assert.ok(app.includes("const playsBadgeHtml = playsBadgeMarkup(getPlayCounts()[game.id]);"));
  assert.ok(app.includes("recordPlayCount(game.id);"));
  assert.ok(app.includes("(playCounts[b.id] || 0) - (playCounts[a.id] || 0)"));
});
