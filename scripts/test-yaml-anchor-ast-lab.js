const test = require('node:test');
const assert = require('node:assert/strict');
const { parseYaml } = require('../assets/js/yaml-anchor-ast-lab.js');

test('YAML parser resolves block scalars, anchors/aliases, and rejects prototype pollution', () => {
  const doc = parseYaml(`
base: &cfg
  fps: 60
game:
  ref: *cfg
  literal: |
    alpha
    beta
  folded: >
    hello
    world
`);
  assert.equal(doc.game.ref.fps, 60);
  assert.equal(doc.game.literal, 'alpha\nbeta');
  assert.equal(doc.game.folded, 'hello world');

  assert.throws(() => parseYaml('__proto__:\n  polluted: true'), /Forbidden prototype key/);
});
