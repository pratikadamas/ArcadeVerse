'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/sample-hold-slew-lab.js');

const { renderCV, slewStep, slopeStats, countHeldSteps, quantizeSemitones, cvToFrequency, makeRng, SampleHoldSlew } = L;

/** Indices of clock triggers in a render. */
function triggerIndices(r) {
  const out = [];
  for (let i = 0; i < r.triggers.length; i++) if (r.triggers[i]) out.push(i);
  return out;
}

describe('sample-and-hold invariance', () => {
  for (const source of L.SOURCES) {
    it('held CV is exactly constant between clock triggers (' + source + ')', () => {
      const r = renderCV({ source, clockHz: 4, rise: 0, fall: 0, seed: 77 }, 6);
      const trig = triggerIndices(r);
      assert.ok(trig.length >= 23 && trig.length <= 26, 'trigger count ' + trig.length);
      for (let k = 0; k < trig.length; k++) {
        const a = trig[k];
        const b = k + 1 < trig.length ? trig[k + 1] : r.held.length;
        for (let i = a + 1; i < b; i++) {
          assert.strictEqual(r.held[i], r.held[a], 'sample ' + i + ' changed between triggers');
        }
      }
    });
  }

  it('the held value changes only on trigger samples', () => {
    const r = renderCV({ source: 'noise', clockHz: 7.3, seed: 5 }, 4);
    for (let i = 1; i < r.held.length; i++) {
      if (r.held[i] !== r.held[i - 1]) assert.equal(r.triggers[i], 1, 'unexpected change at ' + i);
    }
  });

  it('number of distinct stair steps equals trigger count for white noise', () => {
    const r = renderCV({ source: 'noise', clockHz: 5, seed: 9 }, 3);
    assert.equal(countHeldSteps(r.held), triggerIndices(r).length);
  });

  it('trigger spacing matches the clock period', () => {
    const r = renderCV({ clockHz: 8, sampleRate: 1000 }, 3);
    const t = triggerIndices(r);
    for (let k = 1; k < t.length; k++) assert.ok(Math.abs(t[k] - t[k - 1] - 125) <= 1);
  });

  it('is deterministic for a seed and different across seeds', () => {
    const a = renderCV({ seed: 3 }, 1), b = renderCV({ seed: 3 }, 1), c = renderCV({ seed: 4 }, 1);
    assert.deepEqual(Array.from(a.slewed), Array.from(b.slewed));
    assert.notDeepEqual(Array.from(a.held), Array.from(c.held));
  });

  it('every held value stays inside -1..1', () => {
    const r = renderCV({ source: 'noise', clockHz: 16, seed: 21 }, 5);
    for (const v of r.held) assert.ok(v >= -1 && v <= 1);
  });
});

describe('asymmetric slew slope bounds', () => {
  it('linear slew never exceeds 2/rise upward and 2/fall downward', () => {
    const p = { source: 'noise', clockHz: 6, rise: 0.05, fall: 0.4, shape: 'linear', seed: 11 };
    const r = renderCV(p, 8);
    const s = slopeStats(r.slewed, r.sampleRate);
    assert.ok(s.maxRise <= 2 / p.rise + 1e-6, 'rise slope ' + s.maxRise);
    assert.ok(s.maxFall <= 2 / p.fall + 1e-6, 'fall slope ' + s.maxFall);
    assert.ok(s.maxRise > s.maxFall * 2, 'rise should be much steeper than fall');
  });

  it('swapping rise and fall swaps which direction is faster', () => {
    const a = slopeStats(renderCV({ rise: 0.02, fall: 0.5, seed: 8 }, 6).slewed, 1000);
    const b = slopeStats(renderCV({ rise: 0.5, fall: 0.02, seed: 8 }, 6).slewed, 1000);
    assert.ok(a.maxRise > a.maxFall);
    assert.ok(b.maxFall > b.maxRise);
  });

  it('a full-scale up step takes exactly the rise time with linear slew', () => {
    let y = -1;
    let n = 0;
    while (y < 1 && n < 100000) { y = slewStep(y, 1, { rise: 0.25, fall: 1, shape: 'linear' }, 0.001); n++; }
    assert.ok(Math.abs(n - 250) <= 1, 'steps ' + n);
  });

  it('a full-scale down step takes exactly the fall time with linear slew', () => {
    let y = 1;
    let n = 0;
    while (y > -1 && n < 100000) { y = slewStep(y, -1, { rise: 0.01, fall: 0.6, shape: 'linear' }, 0.001); n++; }
    assert.ok(Math.abs(n - 600) <= 1, 'steps ' + n);
  });

  it('zero slew time passes the held CV straight through', () => {
    const r = renderCV({ rise: 0, fall: 0, source: 'noise', seed: 2 }, 2);
    for (let i = 0; i < r.held.length; i++) assert.equal(r.slewed[i], r.held[i]);
  });

  it('slewed output never overshoots the held value', () => {
    for (const shape of ['linear', 'exp']) {
      let y = 0.3;
      for (let i = 0; i < 2000; i++) {
        y = slewStep(y, 0.9, { rise: 0.2, fall: 0.2, shape }, 0.001);
        assert.ok(y <= 0.9 + 1e-12);
      }
    }
  });

  it('exponential slew reaches 63 percent of a step after one time constant', () => {
    let y = 0;
    const p = { rise: 0.1, fall: 0.1, shape: 'exp' };
    for (let i = 0; i < 100; i++) y = slewStep(y, 1, p, 0.001);
    assert.ok(Math.abs(y - (1 - Math.exp(-1))) < 1e-9, 'y ' + y);
  });

  it('exponential slew is asymmetric: the fall tau is used going down', () => {
    let up = 0, down = 1;
    const p = { rise: 0.05, fall: 0.5, shape: 'exp' };
    for (let i = 0; i < 100; i++) { up = slewStep(up, 1, p, 0.001); down = slewStep(down, 0, p, 0.001); }
    assert.ok(up > 0.8 && down > 0.8, 'up ' + up + ' down ' + down);
    assert.ok(up > 1 - down);
  });
});

describe('quantizer, mapping and params', () => {
  it('quantized held values are whole semitones', () => {
    const r = renderCV({ quantize: true, depth: 12, source: 'noise', seed: 31, rise: 0, fall: 0 }, 4);
    for (const v of r.held) assert.ok(Math.abs(v * 12 - Math.round(v * 12)) < 1e-9);
  });

  it('quantizeSemitones rounds to the nearest step', () => {
    assert.ok(Math.abs(quantizeSemitones(0.51 / 12, 12) * 12 - 1) < 1e-12);
    assert.equal(quantizeSemitones(0.4 / 12, 12), 0);
  });

  it('cvToFrequency doubles per octave', () => {
    assert.ok(Math.abs(cvToFrequency(1, 100, 12) - 200) < 1e-9);
    assert.ok(Math.abs(cvToFrequency(-1, 100, 12) - 50) < 1e-9);
    assert.equal(cvToFrequency(0, 440, 24), 440);
  });

  it('rng is in [0,1) and deterministic', () => {
    const a = makeRng(1), b = makeRng(1);
    for (let i = 0; i < 100; i++) { const v = a(); assert.equal(v, b()); assert.ok(v >= 0 && v < 1); }
  });

  it('changing the voice count keeps independent voices', () => {
    const e = new SampleHoldSlew({ voices: 3, source: 'noise', seed: 4 });
    const r = e.step();
    assert.equal(r.voices.length, 3);
    assert.notEqual(r.voices[0].held, r.voices[1].held);
    e.setParams({ voices: 2 });
    assert.equal(e.step().voices.length, 2);
  });

  it('a faster clock produces more triggers', () => {
    const slow = triggerIndices(renderCV({ clockHz: 2 }, 5)).length;
    const fast = triggerIndices(renderCV({ clockHz: 10 }, 5)).length;
    assert.ok(fast > slow * 4);
  });
});
