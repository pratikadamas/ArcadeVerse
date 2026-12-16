const test = require('node:test');
const assert = require('node:assert');
const { PendulumSwingGame, COURSES } = require('../games/pendulum-swing_babin/game.js');

test('Nearest in-range anchor selection finds closest anchor under max grapple radius', () => {
  const game = new PendulumSwingGame(null);
  game.loadCourse(0);

  // Player at (80, 350). Anchor A1 at (260, 120), Anchor A2 at (500, 120)
  // Distance to A1: sqrt(180^2 + 230^2) = sqrt(32400 + 52900) = sqrt(85300) = 292 > 260
  // Move player closer to A1
  game.player.x = 240;
  game.player.y = 200;

  const nearest = game.findNearestAnchor();
  assert.strictEqual(nearest !== null, true);
  assert.strictEqual(nearest.id, 'A1');
});

test('Grapple attachment projects velocity onto circular tangent and removes radial expansion', () => {
  const game = new PendulumSwingGame(null);
  game.loadCourse(0);

  game.player.x = 260; // Directly beneath Anchor A1 (260, 120)
  game.player.y = 220;
  game.player.vx = 100;
  game.player.vy = 200; // downward velocity (radial outward)

  const attached = game.attachGrapple();
  assert.strictEqual(attached, true);
  assert.strictEqual(game.player.isGrappled, true);

  // Since dx = 0 and dy = 100 (straight down), radial outward is (0, 1), tangent is (1, 0)
  // vTangential should be 100, vy should be clamped to 0!
  assert.strictEqual(Math.abs(game.player.vx - 100) < 0.001, true);
  assert.strictEqual(Math.abs(game.player.vy) < 0.001, true);
});

test('Radial distance is clamped to rope length (|p - anchor| <= ropeLen)', () => {
  const game = new PendulumSwingGame(null);
  game.loadCourse(0);

  game.player.x = 260;
  game.player.y = 220;
  game.attachGrapple();

  const initLen = game.player.ropeLen; // 100
  // Step physics with heavy gravity
  for (let i = 0; i < 20; i++) {
    game.update(1 / 60);
    const d = Math.hypot(game.player.x - game.player.anchor.x, game.player.y - game.player.anchor.y);
    assert.strictEqual(d <= initLen + 0.01, true);
  }
});

test('All 8 subterranean courses define valid start, goal, and anchor coordinates', () => {
  assert.strictEqual(COURSES.length, 8);

  COURSES.forEach((course, idx) => {
    assert.strictEqual(course.id, idx + 1);
    assert.strictEqual(course.start.x >= 0 && course.start.x <= 800, true);
    assert.strictEqual(course.goal.x >= 0 && course.goal.x <= 800, true);
    assert.strictEqual(course.anchors.length >= 2, true);
  });
});
