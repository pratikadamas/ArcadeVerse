const test = require('node:test');
const assert = require('node:assert');
const { HexCoord, Element, Reactions, CAMPAIGN, HexaAlchemistGame } = require('../games/hexa-alchemist_babin/game.js');

test('Axial/Cube coordinate rounding pixelToHex converts back to exact hex coordinates', () => {
  const originX = 400;
  const originY = 270;
  const radius = 34;

  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      const { x, y } = HexCoord.hexToPixel(q, r, radius, originX, originY);
      const rounded = HexCoord.pixelToHex(x, y, radius, originX, originY);
      assert.strictEqual(rounded.q, q);
      assert.strictEqual(rounded.r, r);
      assert.strictEqual(rounded.s, -q - r);
    }
  }
});

test('Hex neighbor navigation preserves axial coordinate invariants', () => {
  const origin = new HexCoord(0, 0);
  for (let d = 0; d < 6; d++) {
    const n = HexCoord.neighbor(origin.q, origin.r, d);
    assert.strictEqual(n.q + n.r + n.s, 0);
  }
});

test('Elemental fusion reaction table transforms opposing elements into PURIFIED state', () => {
  assert.strictEqual(Reactions.fuse(Element.FIRE, Element.WATER), Element.PURIFIED);
  assert.strictEqual(Reactions.fuse(Element.WATER, Element.FIRE), Element.PURIFIED);
  assert.strictEqual(Reactions.fuse(Element.EARTH, Element.FIRE), Element.PURIFIED);
  assert.strictEqual(Reactions.fuse(Element.AETHER, Element.FIRE), Element.PURIFIED);
});

test('Conduit placement propagates beam and purifies target blight hexes', () => {
  const game = new HexaAlchemistGame(null);
  game.loadCampaignStage(0);

  // Stage 1 has blight at (0, 0) and (1, -1)
  const cell0 = game.board.get('0,0');
  assert.strictEqual(cell0.isBlight, true);

  // Place conduit at (-1, 0) pointing East (direction index 1 is {q:1, r:0})
  game.selectedElement = Element.FIRE;
  game.selectedDirection = 1;
  const placed = game.placeConduit(-1, 0);

  assert.strictEqual(placed, true);
  // Beam propagates into (0, 0) and purifies it!
  assert.strictEqual(cell0.isBlight, false);
  assert.strictEqual(cell0.isPurified, true);
});

test('All 10 campaign boards define valid blight coordinates within grid radius', () => {
  assert.strictEqual(CAMPAIGN.length, 10);

  CAMPAIGN.forEach((stage, idx) => {
    assert.strictEqual(stage.id, idx + 1);
    assert.strictEqual(stage.blightHexes.length >= 2, true);
    stage.blightHexes.forEach(b => {
      assert.strictEqual(Math.abs(b.q) <= stage.radius, true);
      assert.strictEqual(Math.abs(b.r) <= stage.radius, true);
      assert.strictEqual(Math.abs(-b.q - b.r) <= stage.radius, true);
    });
  });
});
