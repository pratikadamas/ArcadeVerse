'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createBoxBody,
    collideBoxes,
    stepWorld,
    createStackScene
} = require('../assets/js/sequential-impulse-2d.js');

test('SAT clipping generates 2-point contact manifold for overlapping boxes and null when separated', () => {
    const ground = createBoxBody({ id: 'g', x: 0, y: 10, width: 10, height: 2, isStatic: true });
    const resting = createBoxBody({ id: 'b1', x: 0, y: 8.61, width: 1.2, height: 0.8 });
    const manifold = collideBoxes(ground, resting);

    assert.ok(manifold !== null);
    assert.equal(manifold.contacts.length, 2);
    assert.ok(Math.abs(manifold.nx) < 1e-6);
    assert.ok(manifold.ny < -0.99);
    for (const c of manifold.contacts) {
        assert.ok(c.penetration > 0 && c.penetration < 0.05);
    }

    const separated = createBoxBody({ id: 'b2', x: 0, y: 5, width: 1.2, height: 0.8 });
    assert.equal(collideBoxes(ground, separated), null);
});

test('Resting box stack remains stable without interpenetration or jitter', () => {
    const world = createStackScene(7, { warmStarting: true, iterations: 12, friction: 0.65 });
    const initialYs = world.bodies.slice(1).map((b) => b.y);

    for (let step = 0; step < 180; step++) {
        stepWorld(world, 1 / 60);
    }

    assert.ok(
        world.lastStats.maxPenetration < 0.03,
        `Excessive penetration: ${world.lastStats.maxPenetration}`
    );
    assert.ok(
        world.lastStats.maxSpeed < 0.15,
        `Stack is jittering/moving: maxSpeed=${world.lastStats.maxSpeed}`
    );

    for (let i = 1; i < world.bodies.length; i++) {
        const b = world.bodies[i];
        assert.ok(Math.abs(b.x) < 0.05, `Box ${i} drifted laterally: x=${b.x}`);
        assert.ok(Math.abs(b.angle) < 0.05, `Box ${i} tilted: angle=${b.angle}`);
        assert.ok(
            Math.abs(b.y - initialYs[i - 1]) < 0.05,
            `Box ${i} sagged excessively: ${b.y} vs ${initialYs[i - 1]}`
        );
    }
});

test('Warm-starting improves stack stability compared to cold-starting at low iterations', () => {
    const warmWorld = createStackScene(8, { warmStarting: true, iterations: 4, friction: 0.6 });
    const coldWorld = createStackScene(8, { warmStarting: false, iterations: 4, friction: 0.6 });

    for (let step = 0; step < 120; step++) {
        stepWorld(warmWorld, 1 / 60);
        stepWorld(coldWorld, 1 / 60);
    }

    assert.ok(
        warmWorld.lastStats.maxPenetration <= coldWorld.lastStats.maxPenetration + 1e-4,
        `Expected warm maxPen (${warmWorld.lastStats.maxPenetration}) <= cold maxPen (${coldWorld.lastStats.maxPenetration})`
    );
    assert.ok(
        warmWorld.lastStats.totalKineticEnergy < coldWorld.lastStats.totalKineticEnergy + 0.05,
        `Expected warm KE (${warmWorld.lastStats.totalKineticEnergy}) < cold KE (${coldWorld.lastStats.totalKineticEnergy})`
    );
});

test('Coulomb friction decelerates sliding box to rest', () => {
    const world = createStackScene(1, { warmStarting: true, iterations: 10, friction: 0.7 });
    const box = world.bodies[1];
    box.vx = 2.0;

    for (let step = 0; step < 120; step++) {
        stepWorld(world, 1 / 60);
    }

    assert.ok(Math.abs(box.vx) < 0.05, `Box failed to stop under friction: vx=${box.vx}`);
    assert.ok(box.x > 0.1, 'Box should have slid forward before stopping');
});

test('No Unicode emojis in sequential-impulse-2d JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'sequential-impulse-2d.js'),
        path.join(__dirname, '..', 'assets', 'css', 'sequential-impulse-2d.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
