const test = require("node:test");
const assert = require("node:assert/strict");
const sandbox = require("../../assets/standalone/js/game-sandbox-manager.js");
const { auditGameFile } = require("../audit-game-lifecycle.js");

test("sandbox transitions cleanly through IDLE -> RUNNING -> PAUSED -> RUNNING -> TEARDOWN -> IDLE", () => {
  const sent = [];
  const mgr = sandbox.createSandboxManager({
    onMessage: (msg) => sent.push(msg)
  });

  assert.equal(mgr.getState(), sandbox.STATES.IDLE);
  assert.equal(mgr.launch({ id: "demo-game", title: "Demo" }), true);
  assert.equal(mgr.getState(), sandbox.STATES.RUNNING);

  assert.equal(mgr.pause(), true);
  assert.equal(mgr.getState(), sandbox.STATES.PAUSED);

  assert.equal(mgr.resume(), true);
  assert.equal(mgr.getState(), sandbox.STATES.RUNNING);

  assert.equal(mgr.notifyResize(800, 600), true);
  assert.equal(mgr.setMuted(true), true);
  assert.equal(mgr.isMuted(), true);

  assert.equal(mgr.teardown("close"), true);
  assert.equal(mgr.getState(), sandbox.STATES.TEARDOWN);

  // Teardown is idempotent
  assert.equal(mgr.teardown("duplicate"), false);

  assert.equal(mgr.reset(), true);
  assert.equal(mgr.getState(), sandbox.STATES.IDLE);

  const types = sent.map((m) => m.type);
  assert.deepEqual(types, ["AV_INIT", "AV_PAUSE", "AV_RESUME", "AV_RESIZE", "AV_MUTE", "ARCADEVERSE_TEARDOWN"]);
});

test("safeStorageSet and safeStorageGet handle quota errors gracefully", () => {
  const mockStorage = {
    setItem() {
      const err = new Error("quota");
      err.name = "QuotaExceededError";
      throw err;
    },
    getItem() {
      return null;
    }
  };
  const res = sandbox.safeStorageSet(mockStorage, "k", { a: 1 });
  assert.equal(res.ok, false);
  assert.equal(res.reason, "quota");
  assert.deepEqual(sandbox.safeStorageGet(mockStorage, "k", { fallback: true }), { fallback: true });
});

test("reportError moves sandbox to ERROR state and allows recovery", () => {
  let captured = null;
  const mgr = sandbox.createSandboxManager({
    onError: (err) => { captured = err; }
  });
  mgr.launch({ id: "broken-game" });
  mgr.reportError(new Error("boom"));
  assert.equal(mgr.getState(), sandbox.STATES.ERROR);
  assert.equal(captured.message, "boom");
  mgr.reset();
  assert.equal(mgr.getState(), sandbox.STATES.IDLE);
});

test("auditGameFile detects missing teardown, unclosed AudioContext, and CDN URLs", () => {
  const dirty = `
    const ctx = new AudioContext();
    requestAnimationFrame(() => {});
    window.addEventListener("resize", () => {});
    const cdn = "https://unpkg.com/something";
  `;
  const report = auditGameFile("dirty-game", dirty);
  const codes = report.issues.map((i) => i.code);
  assert.ok(codes.includes("MISSING_TEARDOWN"));
  assert.ok(codes.includes("UNCLOSED_AUDIO_CTX"));
  assert.ok(codes.includes("UNCANCELLED_RAF"));
  assert.ok(codes.includes("MISSING_AV_RESIZE"));
  assert.ok(codes.includes("EXTERNAL_CDN"));
});

test("auditGameFile passes clean compliant game source", () => {
  const clean = `
    const ctx = new AudioContext();
    const id = requestAnimationFrame(() => {});
    window.addEventListener("message", (e) => {
      if (e.data.type === "ARCADEVERSE_TEARDOWN") {
        cancelAnimationFrame(id);
        ctx.close();
      } else if (e.data.type === "AV_RESIZE") {}
    });
    window.addEventListener("resize", () => {});
  `;
  const report = auditGameFile("clean-game", clean);
  assert.equal(report.issues.length, 0);
});
