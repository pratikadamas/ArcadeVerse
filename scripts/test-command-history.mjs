import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ArcadeVerse = require("../assets/js/arcadeverse-sdk.js");

function makeGridHistory(initialState = { cells: {} }) {
  const history = ArcadeVerse.createCommandHistory({
    initialState,
    maxHistory: 5,
  });

  history.registerCommand("SET_CELL", {
    apply: (state, payload) => {
      if (payload.failApply) throw new Error("apply failed");
      const prev = state.cells[payload.key] ?? null;
      payload._prev = prev; // note: cloned payload in apply doesn't mutate stored history; pass explicit prev
      state.cells[payload.key] = payload.value;
      return state;
    },
    revert: (state, payload) => {
      if (payload.failRevert) throw new Error("revert failed");
      if (payload.prev === null || payload.prev === undefined) {
        delete state.cells[payload.key];
      } else {
        state.cells[payload.key] = payload.prev;
      }
      return state;
    },
  });

  return history;
}

test("CommandHistory: apply/undo/redo restores exact canonical state hash and invalidates redo on branch (#2026)", () => {
  const history = makeGridHistory();
  const initialHash = history.getCanonicalHash();

  history.execute("SET_CELL", { key: "0,0", value: "wall", prev: null });
  history.execute("SET_CELL", { key: "1,0", value: "coin", prev: null });
  const hashAfterTwo = history.getCanonicalHash();

  const chk1 = history.createCheckpoint("two-edits");

  assert.equal(history.undo().ok, true);
  assert.equal(history.undo().ok, true);
  assert.equal(history.getCanonicalHash(), initialHash);
  assert.equal(history.canRedo(), true);

  assert.equal(history.redo().ok, true);
  assert.equal(history.redo().ok, true);
  assert.equal(history.getCanonicalHash(), hashAfterTwo);

  // Branch after undo invalidates redo
  assert.equal(history.undo().ok, true);
  history.execute("SET_CELL", { key: "2,0", value: "gem", prev: null });
  assert.equal(history.canRedo(), false);

  // Restore checkpoint
  assert.equal(history.restoreCheckpoint(chk1).ok, true);
  assert.equal(history.getState().cells["1,0"], "coin");
});

test("CommandHistory: atomic transaction rollback and recoverable error state on inverse failure", () => {
  const history = makeGridHistory({ cells: { "0,0": "floor" } });
  const beforeHash = history.getCanonicalHash();

  // Transaction fails on 2nd step -> automatically rolls back 1st step
  const txRes = history.runTransaction("paint-row", () => {
    history.execute("SET_CELL", { key: "0,0", value: "lava", prev: "floor" });
    history.execute("SET_CELL", { key: "1,0", value: "bad", prev: null, failApply: true });
  });

  assert.equal(txRes.ok, false);
  assert.equal(txRes.rolledBack, true);
  assert.equal(history.getCanonicalHash(), beforeHash);
  assert.ok(history.getErrorState());
  history.clearErrorState();
  assert.equal(history.getErrorState(), null);

  // Inverse failure during undo surfaces recoverable error instead of silent success
  history.execute("SET_CELL", { key: "5,5", value: "locked", prev: null, failRevert: true });
  const undoFail = history.undo();
  assert.equal(undoFail.ok, false);
  assert.equal(history.getErrorState().phase, "undo");
});

test("CommandHistory: bounded maxHistory budget and serializable export", () => {
  const history = makeGridHistory();
  for (let i = 0; i < 8; i++) {
    history.execute("SET_CELL", { key: `k${i}`, value: i, prev: null });
  }
  assert.equal(history.getCounts().undoCount, 5);
  const exported = history.exportHistory();
  assert.equal(exported.undoStack.length, 5);
});
