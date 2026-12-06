const test = require('node:test');
const assert = require('node:assert/strict');
const Phyllo = require('../assets/js/phyllotaxis-botany-lab.js');

test('Vogel phyllotaxis spacing and deterministic L-system expansion', () => {
  const pts = Phyllo.generatePhyllotaxis(50, Phyllo.GOLDEN_ANGLE_DEG, 4);
  assert.equal(pts.length, 50);
  assert.equal(pts[0].x, 0);
  assert.equal(pts[0].y, 0);

  const expanded = Phyllo.expandLSystem('F', { F: 'F[+F]F[-F]F' }, 2);
  assert.equal(expanded.length, 61);
});
