'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { WW_HEAD, WW_TAIL, WW_COND, WireworldGrid, stepElementaryCA } = require('../assets/js/wireworld-ca-studio.js');

describe('WireworldGrid — 4-state transition rules', () => {
  it('Head -> Tail -> Conductor, and Conductor with 1 or 2 Head neighbors -> Head', () => {
    const g = new WireworldGrid(5, 3);
    g.set(1, 1, WW_HEAD);
    g.set(2, 1, WW_COND);
    g.set(3, 1, WW_COND);
    g.step();
    assert.strictEqual(g.get(1, 1), WW_TAIL);
    assert.strictEqual(g.get(2, 1), WW_HEAD);
    assert.strictEqual(g.get(3, 1), WW_COND);
    g.step();
    assert.strictEqual(g.get(1, 1), WW_COND);
    assert.strictEqual(g.get(2, 1), WW_TAIL);
    assert.strictEqual(g.get(3, 1), WW_HEAD);
  });
});

describe('stepElementaryCA — Rule 110 truth table', () => {
  it('produces exact Rule 110 bit transitions', () => {
    // 01101110 = 110: 111->0, 110->1, 101->1, 100->0, 011->1, 010->1, 001->1, 000->0
    const row = new Uint8Array([0, 0, 1, 0, 0]);
    const next = stepElementaryCA(row, 110);
    assert.deepStrictEqual(Array.from(next), [0, 1, 1, 0, 0]);
  });
});
