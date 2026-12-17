const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cpt = require('../assets/js/coons-patch-tessellator.js');

test('exact boundary curve agreement at u=0,1 and v=0,1', () => {
  const curves = cpt.createDefaultCurves(0.8);
  const ts = [0, 0.25, 0.5, 0.75, 1];
  for (const t of ts) {
    const pV0 = cpt.evaluateCoonsPatch(t, 0, curves);
    const c0t = curves.c0(t);
    assert.ok(Math.hypot(pV0.x - c0t.x, pV0.y - c0t.y, pV0.z - c0t.z) < 1e-12);

    const pV1 = cpt.evaluateCoonsPatch(t, 1, curves);
    const c1t = curves.c1(t);
    assert.ok(Math.hypot(pV1.x - c1t.x, pV1.y - c1t.y, pV1.z - c1t.z) < 1e-12);

    const pU0 = cpt.evaluateCoonsPatch(0, t, curves);
    const d0t = curves.d0(t);
    assert.ok(Math.hypot(pU0.x - d0t.x, pU0.y - d0t.y, pU0.z - d0t.z) < 1e-12);

    const pU1 = cpt.evaluateCoonsPatch(1, t, curves);
    const d1t = curves.d1(t);
    assert.ok(Math.hypot(pU1.x - d1t.x, pU1.y - d1t.y, pU1.z - d1t.z) < 1e-12);
  }
});

test('bounded tessellation indices', () => {
  const curves = cpt.createDefaultCurves(0.6);
  const mesh = cpt.tessellateCoonsPatch(curves, 8, 6);
  assert.equal(mesh.vertices.length, 9 * 7);
  assert.equal(mesh.quads.length, 8 * 6);
  for (const q of mesh.quads) {
    assert.equal(q.length, 4);
    for (const idx of q) {
      assert.ok(idx >= 0 && idx < mesh.vertices.length);
    }
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/coons-patch-tessellator.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/coons-patch-tessellator.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
