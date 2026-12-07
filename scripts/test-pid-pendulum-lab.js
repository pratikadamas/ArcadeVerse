'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createCartPoleSim,
    stepCartPole,
    applyPoke
} = require('../assets/js/pid-pendulum-lab.js');

test('Anti-windup clamps integral term within [-integralLimit, integralLimit]', () => {
    const sim = createCartPoleSim({ theta: 0.5, integralLimit: 0.4, kp: 0, ki: 10, kd: 0 });
    for (let i = 0; i < 120; i++) {
        stepCartPole(sim, 1 / 60);
        assert.ok(
            Math.abs(sim.integral) <= sim.integralLimit + 1e-12,
            `Integral exceeded limit: ${sim.integral}`
        );
    }
});

test('Default PID gains stabilize inverted pendulum from 10 deg initial tilt and recover from poke', () => {
    const sim = createCartPoleSim({ theta: (10 * Math.PI) / 180 });
    for (let i = 0; i < 360; i++) {
        stepCartPole(sim, 1 / 60);
        assert.ok(Number.isFinite(sim.theta) && Number.isFinite(sim.x));
    }

    assert.ok(Math.abs(sim.theta) < 0.02, `Failed to converge: theta=${sim.theta}`);
    assert.ok(Math.abs(sim.thetaDot) < 0.1, `Residual angular velocity: thetaDot=${sim.thetaDot}`);

    // Apply lateral poke disturbance and verify recovery
    applyPoke(sim, 1.5);
    for (let i = 0; i < 360; i++) {
        stepCartPole(sim, 1 / 60);
    }
    assert.ok(Math.abs(sim.theta) < 0.03, `Failed to recover after poke: theta=${sim.theta}`);
});

test('No Unicode emojis in pid-pendulum-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'pid-pendulum-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'pid-pendulum-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
