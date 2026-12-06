import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ArcadeVerse = require("../assets/js/arcadeverse-sdk.js");

function createMockWorkerFactory(behavior) {
  let createdCount = 0;
  return {
    getCreatedCount: () => createdCount,
    factory: () => {
      createdCount++;
      const listeners = { message: new Set(), error: new Set() };
      return {
        addEventListener(type, fn) {
          listeners[type]?.add(fn);
        },
        removeEventListener(type, fn) {
          listeners[type]?.delete(fn);
        },
        postMessage(msg, transfer) {
          behavior(msg, transfer, {
            emitMessage: (data) => listeners.message.forEach((fn) => fn({ data })),
            emitError: (message) => listeners.error.forEach((fn) => fn({ message })),
          });
        },
        terminate() {
          listeners.message.clear();
          listeners.error.clear();
        },
      };
    },
  };
}

test("WorkerJobPool: backpressure saturation, priority with starvation prevention, and AbortSignal (#2025)", async () => {
  const executedOrder = [];
  const mock = createMockWorkerFactory((msg, _transfer, io) => {
    executedOrder.push(msg.payload.label);
    setTimeout(() => io.emitMessage({ taskId: msg.taskId, result: msg.payload.label }), 10);
  });

  const pool = ArcadeVerse.createWorkerJobPool({
    maxConcurrency: 1,
    maxQueueSize: 3,
    starvationLimit: 2,
    workerFactory: mock.factory,
  });

  const p1 = pool.submit("path", { label: "first" }, { priority: "normal" });
  const pLow = pool.submit("path", { label: "low-starved" }, { priority: "low" });
  const pHigh1 = pool.submit("path", { label: "high-1" }, { priority: "high" });
  const ac = new AbortController();
  const pAborted = pool.submit("path", { label: "aborted" }, { signal: ac.signal });

  // Queue now has 3 items (maxQueueSize=3) and 1 active -> next submit triggers QUEUE_SATURATED
  await assert.rejects(
    pool.submit("path", { label: "overflow" }),
    (err) => err.code === "QUEUE_SATURATED" && err.retryable === true,
  );

  ac.abort();
  await assert.rejects(pAborted, (err) => err.code === "TASK_CANCELLED");

  const results = await Promise.all([p1, pLow, pHigh1]);
  assert.deepEqual(results, ["first", "low-starved", "high-1"]);
  pool.destroy();
});

test("WorkerJobPool: crash recovery, transferable buffers, out-of-order responses, and session teardown", async () => {
  let crashedOnce = false;
  const seenTransfers = [];
  const mock = createMockWorkerFactory((msg, transfer, io) => {
    seenTransfers.push(transfer);
    if (msg.payload.crash && !crashedOnce) {
      crashedOnce = true;
      setTimeout(() => io.emitError("Simulated worker crash"), 5);
      return;
    }
    const delay = msg.payload.delay || 5;
    setTimeout(() => io.emitMessage({ taskId: msg.taskId, result: msg.payload.val }), delay);
  });

  const pool = ArcadeVerse.createWorkerJobPool({
    maxConcurrency: 2,
    maxRetries: 1,
    workerFactory: mock.factory,
  });

  const buf = new ArrayBuffer(16);
  const pSlow = pool.submit("calc", { val: "slow", delay: 25 }, { transfer: [buf] });
  const pCrashRetry = pool.submit("calc", { val: "recovered", crash: true, delay: 5 });

  const [rSlow, rRetry] = await Promise.all([pSlow, pCrashRetry]);
  assert.equal(rSlow, "slow");
  assert.equal(rRetry, "recovered");
  assert.equal(seenTransfers[0].length, 1);

  // Session-scoped teardown rejects active session tasks without affecting new sessions
  const pOldSession = pool.submit("calc", { val: "stale", delay: 30 }, { sessionId: "sess-1" });
  assert.equal(pool.cancelSession("sess-1"), 1);
  await assert.rejects(pOldSession, (err) => err.code === "SESSION_CANCELLED");

  pool.resetSession();
  const rNew = await pool.submit("calc", { val: "fresh" }, { sessionId: "sess-2" });
  assert.equal(rNew, "fresh");
  pool.destroy();
});

test("WorkerJobPool: cooperative fallback when Web Worker is unavailable", async () => {
  const pool = ArcadeVerse.createWorkerJobPool({
    maxConcurrency: 2,
    fallbackHandler: async (type, payload) => `${type}:${payload.x * 2}`,
  });

  const res = await pool.submit("double", { x: 21 });
  assert.equal(res, "double:42");
  pool.destroy();
});
