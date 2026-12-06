/**
 * Test Suite: Micro-Sculptor — Precision Laser Etching & Tolerance-Corridor Engine
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const gameDir = path.resolve(__dirname, '..', 'games', 'micro-sculptor_hrshjswniii');
const schemaPath = path.resolve(__dirname, '..', 'schemas', 'game.schema.json');

const {
  pointToSegmentDistance,
  evaluateCorridor,
  isShutterBlocked,
  generateProceduralSector,
  CAMPAIGN_SECTORS
} = require(path.join(gameDir, 'game.js'));

test('Manifest strictly conforms to schemas/game.schema.json', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(gameDir, 'game.json'), 'utf8'));
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));

  schema.required.forEach((field) => {
    assert.ok(field in manifest, `Missing required field: ${field}`);
  });

  Object.keys(manifest).forEach((key) => {
    assert.ok(key in schema.properties, `Unexpected extra manifest property: ${key}`);
  });

  assert.equal(manifest.title, 'Micro-Sculptor');
  assert.equal(manifest.github, 'hrshjswniii');
  assert.equal(manifest.lucideIcon, 'crosshair');
});

test('Zero Unicode emojis and zero external CDNs across all game files', () => {
  const emojiRegex = /[\uD83C-\uDBFF\uDC00-\uDFFF]|[\u2600-\u27BF]/;
  const cdnRegex = /(unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;

  ['index.html', 'style.css', 'game.js'].forEach((file) => {
    const content = fs.readFileSync(path.join(gameDir, file), 'utf8');
    assert.equal(emojiRegex.test(content), false, `Disallowed Unicode emoji in ${file}`);
    assert.equal(cdnRegex.test(content), false, `Disallowed external CDN reference in ${file}`);
  });
});

test('pointToSegmentDistance computes accurate perpendicular and endpoint distances', () => {
  const mid = pointToSegmentDistance(50, 20, 0, 0, 100, 0);
  assert.equal(mid.dist, 20);
  assert.equal(mid.t, 0.5);
  assert.equal(mid.cx, 50);
  assert.equal(mid.cy, 0);

  const clampedStart = pointToSegmentDistance(-30, 40, 0, 0, 100, 0);
  assert.equal(clampedStart.dist, 50);
  assert.equal(clampedStart.t, 0);

  const zeroLen = pointToSegmentDistance(3, 4, 0, 0, 0, 0);
  assert.equal(zeroLen.dist, 5);
});

test('evaluateCorridor classifies centerline, grazing warning, barrier breach, and aperture chambers', () => {
  const points = [{ x: 100, y: 200 }, { x: 400, y: 200 }];
  const hw = 25;

  const center = evaluateCorridor(200, 203, points, hw);
  assert.equal(center.isCenterline, true);
  assert.equal(center.isGrazing, false);
  assert.equal(center.isBreached, false);

  const graze = evaluateCorridor(200, 222, points, hw);
  assert.equal(graze.isCenterline, false);
  assert.equal(graze.isGrazing, true);
  assert.equal(graze.isBreached, false);

  const breach = evaluateCorridor(200, 226, points, hw);
  assert.equal(breach.isBreached, true);

  const apertureChamber = [{ cx: 250, cy: 200, ringRadius: 40 }];
  const inChamber = evaluateCorridor(250, 244, points, hw, apertureChamber);
  assert.equal(inChamber.isBreached, false);
});

test('isShutterBlocked enforces full-width corridor containment across edges', () => {
  const closedHorizontalShutter = { x: 250, y: 200, ang: 0, isClosed: true };
  assert.equal(isShutterBlocked(250, 200, closedHorizontalShutter, 26), true);
  assert.equal(isShutterBlocked(250, 222, closedHorizontalShutter, 26), true);
  assert.equal(isShutterBlocked(280, 200, closedHorizontalShutter, 26), false);

  const openShutter = { x: 250, y: 200, ang: 0, isClosed: false };
  assert.equal(isShutterBlocked(250, 200, openShutter, 26), false);
});

test('Campaign sectors and procedural Endless generator maintain bounded geometry', () => {
  assert.equal(CAMPAIGN_SECTORS.length, 6);
  for (let i = 1; i <= 5; i++) {
    const sector = generateProceduralSector(i);
    assert.ok(sector.points.length >= 5);
    assert.ok(sector.halfWidth >= 17 && sector.halfWidth <= 27);
    sector.points.forEach((p) => {
      assert.ok(p.x >= 50 && p.x <= 850);
      assert.ok(p.y >= 80 && p.y <= 500);
    });
    sector.shutters.forEach((sh) => {
      assert.ok(sh.segIdx >= 0 && sh.segIdx < sector.points.length - 1);
    });
  }
});
