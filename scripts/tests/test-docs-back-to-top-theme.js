const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("docs.html loads theme-amber-terminal.css exactly once", () => {
  const html = read("docs.html");
  const matches = html.match(/theme-amber-terminal\.css/g) || [];
  assert.equal(matches.length, 1, "Expected theme-amber-terminal.css linked once in docs.html");
});

test("navbar.js tracks .docs-content scrollTop for #back-to-top-btn", () => {
  const js = read("assets/js/navbar.js");
  assert.ok(js.includes(".docs-content"), "Expected .docs-content container lookup");
  assert.ok(js.includes("scrollTop"), "Expected scrollTop check alongside window.scrollY");
});

function createScrollHarness(relPath) {
  const listeners = { win: {}, doc: {}, btn: {} };
  const classes = new Set();
  const attrs = {};
  const backToTopBtn = {
    style: {},
    classList: {
      add: (...xs) => xs.forEach((x) => classes.add(x)),
      remove: (...xs) => xs.forEach((x) => classes.delete(x)),
      toggle: (x, force) => (force === undefined ? (classes.has(x) ? classes.delete(x) : classes.add(x)) : force ? classes.add(x) : classes.delete(x)),
      contains: (x) => classes.has(x),
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => attrs[k] ?? null,
    addEventListener: (ev, fn) => { listeners.btn[ev] = fn; },
  };
  let footerTop = 2600;
  const footerEl = {
    getBoundingClientRect: () => ({ top: footerTop, bottom: footerTop + 200 }),
  };
  const win = {
    scrollY: 0,
    pageYOffset: 0,
    innerHeight: 800,
    innerWidth: 1280,
    location: { pathname: "/index.html", hash: "", search: "" },
    scrollTo: ({ top }) => {
      win.scrollY = top;
      win.pageYOffset = top;
      docEl.scrollTop = top;
    },
    dispatchEvent: () => {},
    addEventListener: (ev, fn) => {
      listeners.win[ev] = listeners.win[ev] || [];
      listeners.win[ev].push(fn);
    },
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
  };
  const docEl = {
    scrollHeight: 2800,
    scrollTop: 0,
    classList: { contains: () => false, add: () => {}, remove: () => {}, toggle: () => {} },
    setAttribute: () => {},
    getAttribute: () => null,
    removeAttribute: () => {},
    style: { removeProperty: () => {} },
  };
  const makeMockEl = () => ({
    style: {},
    classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    appendChild: () => {},
    append: () => {},
    prepend: () => {},
    setAttribute: () => {},
    getAttribute: () => null,
    addEventListener: () => {},
  });
  const doc = {
    readyState: "loading",
    documentElement: docEl,
    head: makeMockEl(),
    body: { ...makeMockEl(), scrollHeight: 2800 },
    addEventListener: (ev, fn) => {
      listeners.doc[ev] = listeners.doc[ev] || [];
      listeners.doc[ev].push(fn);
    },
    getElementById: (id) => (id === "back-to-top-btn" ? backToTopBtn : null),
    querySelector: (sel) => (sel.includes("footer") ? footerEl : null),
    querySelectorAll: () => [],
    createElement: makeMockEl,
  };
  const ctx = vm.createContext({
    window: win,
    document: doc,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    CustomEvent: function CustomEvent(t, opts) { this.type = t; this.detail = opts && opts.detail; },
    URLSearchParams,
    navigator: {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
  });
  ctx.globalThis = ctx;
  vm.runInContext(read(relPath), ctx, { filename: relPath });
  for (const fn of listeners.doc.DOMContentLoaded || []) fn();

  const dispatchScroll = (y, fTop) => {
    win.scrollY = y;
    win.pageYOffset = y;
    docEl.scrollTop = y;
    footerTop = fTop;
    for (const fn of listeners.win.scroll || []) fn();
  };

  return { backToTopBtn, attrs, dispatchScroll };
}

for (const scriptPath of ["assets/js/navbar.js"]) {
  test(`${scriptPath} keeps up arrow until scrolling back to navbar`, () => {
    const h = createScrollHarness(scriptPath);
    assert.equal(h.backToTopBtn.classList.contains("visible"), false);

    // Scrolling down -> down arrow visible
    h.dispatchScroll(300, 2300);
    assert.equal(h.backToTopBtn.classList.contains("visible"), true);
    assert.equal(h.backToTopBtn.classList.contains("is-scroll-down"), true);

    // Reaching footer -> up arrow
    h.dispatchScroll(2000, 600);
    assert.equal(h.backToTopBtn.classList.contains("visible"), true);
    assert.equal(h.backToTopBtn.classList.contains("is-scroll-down"), false);
    assert.equal(h.attrs["aria-label"], "Back to top");

    // Scrolling back up before reaching navbar -> stays up arrow
    for (const [y, fTop] of [[1500, 1100], [600, 2000], [120, 2480], [50, 2550]]) {
      h.dispatchScroll(y, fTop);
      assert.equal(h.backToTopBtn.classList.contains("visible"), true, `expected visible at y=${y}`);
      assert.equal(h.backToTopBtn.classList.contains("is-scroll-down"), false, `expected up arrow kept at y=${y}`);
    }

    // Reaching navbar (<= 36px) -> converts back to down arrow
    h.dispatchScroll(20, 2580);
    assert.equal(h.backToTopBtn.classList.contains("visible"), true);
    assert.equal(h.backToTopBtn.classList.contains("is-scroll-down"), true);
    assert.equal(h.attrs["aria-label"], "Scroll to bottom");
  });
}
