import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ArcadeVerse = require("../assets/js/arcadeverse-sdk.js");

test("TickScheduler: deterministic ordering, insertion tie-breaking, and 60Hz/240Hz parity (#2024)", () => {
  const runSchedule = (hz) => {
    const scheduler = ArcadeVerse.createTickScheduler();
    const log = [];

    scheduler.scheduleOnce(10, (t) => log.push(`A@${t}`));
    scheduler.scheduleOnce(10, (t) => log.push(`B@${t}`));
    scheduler.scheduleRepeat(5, (t) => log.push(`R@${t}`), { catchUpPolicy: "bounded" });

    const loop = ArcadeVerse.createGameLoop({
      fixedDt: 1000 / 60,
      maxSubSteps: 10,
      autoPause: false,
      update: () => {
        scheduler.advanceToTick(scheduler.getCurrentTick() + 1);
      },
      render: () => {},
    });

    const frames = Math.round(hz);
    const frameDt = 1000 / hz;
    for (let i = 0; i < frames; i++) {
      loop.stepManual(frameDt);
    }
    loop.destroy();
    scheduler.destroy();
    return log;
  };

  const log60 = runSchedule(60);
  const log240 = runSchedule(240);
  assert.deepEqual(log60, log240);
  assert.ok(log60.indexOf("A@10") < log60.indexOf("B@10"));
});

test("TickScheduler: pause, bounded catch-up, cancellation, error isolation, reentrancy, and destroy", () => {
  const errors = [];
  const scheduler = ArcadeVerse.createTickScheduler({
    maxCatchUpTicks: 3,
    onError: (err) => errors.push(err.message),
  });

  // Invalid inputs rejected
  assert.throws(() => scheduler.scheduleOnce(-1, () => {}), TypeError);
  assert.throws(() => scheduler.scheduleRepeat(0, () => {}), TypeError);

  const log = [];
  scheduler.scheduleOnce(2, () => {
    throw new Error("boom");
  });
  const handle = scheduler.scheduleOnce(2, (t) => log.push(`ok@${t}`), { owner: "enemy-1" });
  scheduler.scheduleOnce(2, () => {
    // Reentrant advanceToTick must throw (caught by error handler without corrupting queue)
    scheduler.advanceToTick(5);
  });
  scheduler.scheduleOnce(2, (t) => log.push(`after-reentrant@${t}`), { owner: "enemy-2" });

  // Pause prevents advancement
  scheduler.pause();
  const pausedRes = scheduler.advanceToTick(2);
  assert.equal(pausedRes.paused, true);
  assert.equal(scheduler.getCurrentTick(), 0);
  scheduler.resume();

  // Owner cancellation
  assert.equal(scheduler.cancelByOwner("enemy-1"), 1);
  assert.equal(handle.cancel(), false);

  const res = scheduler.advanceToTick(2);
  assert.equal(res.executedCount, 1); // after-reentrant ran; boom & reentrant threw cleanly
  assert.equal(errors.length, 2);
  assert.deepEqual(log, ["after-reentrant@2"]);

  // Bounded catch-up on large lag spike
  let repeatCount = 0;
  scheduler.scheduleRepeat(1, () => repeatCount++, { catchUpPolicy: "bounded" });
  scheduler.advanceToTick(1002); // 1000-tick jump, capped at maxCatchUpTicks=3
  assert.equal(repeatCount, 3);

  scheduler.destroy();
  assert.equal(scheduler.getPendingCount(), 0);
  assert.throws(() => scheduler.advanceToTick(1003));
});

test("TickScheduler: 10,000-job reproducible benchmark", () => {
  const scheduler = ArcadeVerse.createTickScheduler({ maxCatchUpTicks: 100 });
  let count = 0;
  const t0 = performance.now();
  for (let i = 0; i < 10_000; i++) {
    scheduler.scheduleOnce((i % 50) + 1, () => {
      count++;
    });
  }
  scheduler.advanceToTick(50);
  const elapsedMs = performance.now() - t0;
  assert.equal(count, 10_000);
  assert.equal(scheduler.getPendingCount(), 0);
  assert.ok(Number.isFinite(elapsedMs));
  scheduler.destroy();
});
