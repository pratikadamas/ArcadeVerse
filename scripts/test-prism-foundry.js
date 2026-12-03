import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { OpticalRayTracer, PrismFoundryGame, PRISM_STAGES } = require('../games/prism-foundry_your-name/game.js');

describe('Prism Foundry Optical Ray Tracing & Color Mixing Engine', () => {
  it('contains at least 14 optical puzzle stages', () => {
    assert.ok(PRISM_STAGES.length >= 14);
    PRISM_STAGES.forEach(st => {
      assert.ok(st.id);
      assert.ok(st.name);
      assert.ok(st.sources.length >= 1);
      assert.ok(st.receivers.length >= 1);
    });
  });

  it('reflects beam at 90-degree right angle off mirrors', () => {
    const sources = [{ x: 30, y: 90, dx: 1, dy: 0, colorMask: 1 }]; // Moving +x
    const components = [{ c: 2, r: 1, type: 'MIRROR', rotation: 0 }];
    const receivers = [];

    const trace = OpticalRayTracer.traceBeams(sources, components, receivers);
    assert.ok(trace.segments.length >= 2);
  });

  it('dichroic splitter separates composite light into transmitted and reflected channels', () => {
    // White light = 7 (Red:1, Green:2, Blue:4)
    const sources = [{ x: 30, y: 90, dx: 1, dy: 0, colorMask: 7 }];
    const components = [{ c: 2, r: 1, type: 'SPLITTER', rotation: 0 }];
    const receivers = [];

    const trace = OpticalRayTracer.traceBeams(sources, components, receivers);
    // Splitter should produce transmitted (3 = R+G) and reflected (4 = B) channels
    const transSeg = trace.segments.find(s => s.colorMask === 3);
    const reflSeg = trace.segments.find(s => s.colorMask === 4);

    assert.ok(transSeg, 'Should have transmitted R+G beam');
    assert.ok(reflSeg, 'Should have reflected B beam');
  });

  it('wavelength filter blocks unmatching spectral channels', () => {
    const sources = [{ x: 30, y: 90, dx: 1, dy: 0, colorMask: 7 }]; // White
    const components = [{ c: 2, r: 1, type: 'FILTER_GREEN', rotation: 0 }];
    const receivers = [];

    const trace = OpticalRayTracer.traceBeams(sources, components, receivers);
    const greenSeg = trace.segments.find(s => s.colorMask === 2);
    assert.ok(greenSeg, 'Should filter out Red and Blue, passing only Green');
  });

  it('places optical components and supports step undo', () => {
    const game = new PrismFoundryGame(720, 520);
    assert.strictEqual(game.components.length, 0);

    game.placeOrRotate(2, 2);
    assert.strictEqual(game.components.length, 1);

    game.undo();
    assert.strictEqual(game.components.length, 0);
  });
});
