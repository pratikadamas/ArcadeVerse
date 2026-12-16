const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mbb = require('../assets/js/magnetic-bottle-boris.js');

test('exact kinetic energy invariance under pure static B-fields (|dE/E| < 1e-10)', () => {
  let state = { x: [0.2, 0.1, 0], v: [0.5, 1.2, 0.6] };
  const e0 = mbb.computeKineticEnergy(state.v);

  for (let i = 0; i < 1000; i++) {
    const B = mbb.sampleMirrorField(state.x[0], state.x[1], state.x[2]);
    state = mbb.borisStep(state, [0, 0, 0], B, 3.0, 0.01);
  }

  const eFinal = mbb.computeKineticEnergy(state.v);
  const relErr = Math.abs(eFinal - e0) / e0;
  assert.ok(relErr < 1e-10, `expected |dE/E| < 1e-10, got ${relErr}`);
});

test('accurate loss-cone reflection angle threshold', () => {
  const bMin = 1.0;
  const bMax = 4.0;
  const theta = mbb.computeLossConeAngle(bMin, bMax);
  // arcsin(sqrt(1/4)) = arcsin(0.5) = pi/6
  assert.ok(Math.abs(theta - Math.PI / 6) < 1e-12);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/magnetic-bottle-boris.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/magnetic-bottle-boris.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
