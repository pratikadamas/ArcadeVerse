'use strict';
/**
 * test-lsystem-turtle-studio.js
 * Unit tests for LSysRewriter, TurtleRenderer, and LSysTurtleStudio.
 * Run with: node --test scripts/test-lsystem-turtle-studio.js
 */

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

const {
  LSysRewriter,
  TurtleRenderer,
  LSYS_PRESETS,
} = require('../assets/js/lsystem-turtle-studio.js');

/* ───────────────────────────────────────────────
   1. L-System String Rewriting
─────────────────────────────────────────────── */
describe('LSysRewriter — constructor validation', () => {
  it('throws on empty axiom', () => {
    assert.throws(() => new LSysRewriter('', {}), /axiom/i);
  });

  it('throws on non-string axiom', () => {
    assert.throws(() => new LSysRewriter(42, {}), /axiom/i);
  });

  it('negative n throws', () => {
    const rw = new LSysRewriter('F', {});
    assert.throws(() => rw.expand(-1), /non-negative/i);
  });

  it('fractional n throws', () => {
    const rw = new LSysRewriter('F', {});
    assert.throws(() => rw.expand(1.5), /non-negative/i);
  });
});

describe('LSysRewriter — n=0 returns axiom unchanged', () => {
  it('Koch axiom n=0', () => {
    const rw = new LSysRewriter('F--F--F', { F: 'F+F--F+F' });
    const { sentence, capped } = rw.expand(0);
    assert.strictEqual(sentence, 'F--F--F');
    assert.strictEqual(capped, false);
  });
});

describe('LSysRewriter — exact expansion Koch Snowflake', () => {
  /**
   * Koch: axiom = F, rule F -> F+F--F+F, angle=60
   * n=1: F -> F+F--F+F
   * n=2: each F in above expands again
   *   F+F--F+F ->
   *   (F+F--F+F)+(F+F--F+F)--(F+F--F+F)+(F+F--F+F)
   */
  it('n=1 expansion', () => {
    const rw = new LSysRewriter('F', { F: 'F+F--F+F' });
    const { sentence } = rw.expand(1);
    assert.strictEqual(sentence, 'F+F--F+F');
  });

  it('n=2 expansion', () => {
    const rw = new LSysRewriter('F', { F: 'F+F--F+F' });
    const { sentence } = rw.expand(2);
    const expected = 'F+F--F+F+F+F--F+F--F+F--F+F+F+F--F+F';
    assert.strictEqual(sentence, expected);
  });
});

describe('LSysRewriter — Dragon Curve n=1', () => {
  it('X -> X+YF+', () => {
    const rw = new LSysRewriter('FX', { X: 'X+YF+', Y: '-FX-Y' });
    const { sentence } = rw.expand(1);
    assert.strictEqual(sentence, 'FX+YF+');
  });
});

describe('LSysRewriter — symbols without rules are kept verbatim', () => {
  it('+ and - pass through', () => {
    const rw = new LSysRewriter('A+B-C', { A: 'AA' });
    const { sentence } = rw.expand(1);
    assert.strictEqual(sentence, 'AA+B-C');
  });
});

describe('LSysRewriter — max length safety capping', () => {
  it('caps output at maxLen and sets capped=true', () => {
    // Rule that doubles: 10 iterations on F -> FF would be 1024 chars,
    // but we cap at 50
    const rw = new LSysRewriter('F', { F: 'FF' }, 50);
    const { sentence, capped } = rw.expand(10);
    assert.ok(capped, 'capped flag should be true');
    assert.ok(sentence.length <= 50, `length ${sentence.length} exceeds cap 50`);
  });

  it('does NOT cap when output is within maxLen', () => {
    const rw = new LSysRewriter('F', { F: 'FF' }, 200000);
    const { sentence, capped } = rw.expand(5); // 2^5 = 32 chars
    assert.strictEqual(capped, false);
    assert.strictEqual(sentence.length, 32);
  });
});

describe('LSysRewriter — stochastic rule (array of plain strings)', () => {
  it('always produces one of the given replacements', () => {
    const rw = new LSysRewriter('A', { A: ['X', 'Y', 'Z'] });
    const results = new Set();
    for (let i = 0; i < 50; i++) {
      const { sentence } = rw.expand(1);
      results.add(sentence);
    }
    assert.ok(
      [...results].every(r => ['X','Y','Z'].includes(r)),
      `unexpected result in stochastic choices: ${[...results]}`
    );
  });
});

/* ───────────────────────────────────────────────
   2. Turtle Renderer — Stack Push / Pop State
─────────────────────────────────────────────── */
describe('TurtleRenderer — constructor defaults', () => {
  it('creates instance with default options', () => {
    const r = new TurtleRenderer();
    assert.strictEqual(r.angle, 25);
    assert.strictEqual(r.startAngle, -90);
  });

  it('accepts custom options', () => {
    const r = new TurtleRenderer({ stepLen: 20, angle: 90, startAngle: 0 });
    assert.strictEqual(r.stepLen, 20);
    assert.strictEqual(r.angle, 90);
  });
});

describe('TurtleRenderer — boundingBox returns finite values', () => {
  it('Koch n=1 bounding box has positive size', () => {
    const rw = new LSysRewriter('F', { F: 'F+F--F+F' });
    const { sentence } = rw.expand(1);
    const renderer = new TurtleRenderer({ stepLen: 10, angle: 60, startAngle: 0 });
    const bb = renderer.boundingBox(sentence);
    assert.ok(isFinite(bb.minX));
    assert.ok(isFinite(bb.maxX));
    assert.ok(isFinite(bb.minY));
    assert.ok(isFinite(bb.maxY));
    assert.ok(bb.maxX > bb.minX || bb.maxY > bb.minY, 'bounding box should have non-zero size');
  });
});

describe('TurtleRenderer — push/pop restores position and angle', () => {
  /**
   * Sentence: F[+F]-F
   * - After F: moved forward (angle=-90 by default => moved up)
   * - [ saves state
   * - +F: turns left, draws forward (new position)
   * - ] restores state saved before +F
   * - -F: turns right from RESTORED state
   *
   * We verify via boundingBox: symmetric left-right branches should produce
   * minX <= 0 and maxX >= 0 from a centered start (or just that the box
   * is wider than a straight line alone would be).
   */
  it('stack does not permanently shift heading', () => {
    // Simple: F+[F]-F — after pop from [F], heading should be un-modified
    // so final F continues in original direction
    const renderer = new TurtleRenderer({ stepLen: 10, angle: 90, startAngle: 0 });
    // "F[+F]F" — push after F, turn +90, draw F, pop => back to after first F, draw F again
    const bb1 = renderer.boundingBox('FF');           // straight line
    const bb2 = renderer.boundingBox('F[+F]F');       // should still have same horizontal span
    // Both should have the same X span since after pop we continue in original dir
    assert.ok(
      Math.abs((bb1.maxX - bb1.minX) - (bb2.maxX - bb2.minX)) < 1e-6,
      'X extents differ: push/pop should restore direction'
    );
  });

  it('nested brackets restore correctly', () => {
    const renderer = new TurtleRenderer({ stepLen: 10, angle: 90, startAngle: 0 });
    // F[[+F]-F]: inner bracket should not corrupt outer bracket state
    const bb = renderer.boundingBox('F[[+F]-F]F');
    // All numbers should be finite
    assert.ok(isFinite(bb.minX) && isFinite(bb.maxX) && isFinite(bb.minY) && isFinite(bb.maxY));
  });

  it('empty bracket pair is a no-op', () => {
    const renderer = new TurtleRenderer({ stepLen: 10, angle: 90, startAngle: 0 });
    const bb1 = renderer.boundingBox('FF');
    const bb2 = renderer.boundingBox('F[]F');
    assert.ok(Math.abs((bb1.maxX - bb1.minX) - (bb2.maxX - bb2.minX)) < 1e-6);
  });
});

/* ───────────────────────────────────────────────
   3. TurtleRenderer — SVG Export
─────────────────────────────────────────────── */
describe('TurtleRenderer — SVG export', () => {
  it('toSVG returns a string containing svg tag', () => {
    const rw = new LSysRewriter('F', { F: 'F+F--F+F' });
    const { sentence } = rw.expand(2);
    const renderer = new TurtleRenderer({ stepLen: 10, angle: 60, startAngle: 0 });
    const svg = renderer.toSVG(sentence, 400, 300);
    assert.ok(typeof svg === 'string');
    assert.ok(svg.includes('<svg '), 'SVG should include <svg> tag');
    assert.ok(svg.includes('</svg>'), 'SVG should include closing </svg>');
    assert.ok(svg.includes('<line'), 'SVG should contain <line> elements');
  });

  it('toSVG uses provided dimensions', () => {
    const renderer = new TurtleRenderer({ stepLen: 10, angle: 60, startAngle: 0 });
    const svg = renderer.toSVG('F+F--F+F', 1024, 768);
    assert.ok(svg.includes('width="1024"'));
    assert.ok(svg.includes('height="768"'));
  });
});

/* ───────────────────────────────────────────────
   4. LSYS_PRESETS sanity checks
─────────────────────────────────────────────── */
describe('LSYS_PRESETS — all built-in presets are valid', () => {
  const names = ['Koch Snowflake', 'Dragon Curve', 'Sierpinski Triangle', 'Fractal Fern', 'Algorithmic Tree'];

  for (const name of names) {
    it(`"${name}" has required fields`, () => {
      const p = LSYS_PRESETS[name];
      assert.ok(p, `Preset "${name}" not found`);
      assert.ok(typeof p.axiom  === 'string' && p.axiom.length > 0,  'axiom required');
      assert.ok(typeof p.rules  === 'object' && p.rules !== null,     'rules required');
      assert.ok(typeof p.angle  === 'number' && p.angle > 0,         'angle required');
      assert.ok(typeof p.stepLen === 'number' && p.stepLen > 0,       'stepLen required');
      assert.ok(typeof p.defaultN === 'number' && p.defaultN >= 1,    'defaultN required');
    });

    it(`"${name}" expands without crash`, () => {
      const p  = LSYS_PRESETS[name];
      const rw = new LSysRewriter(p.axiom, p.rules);
      const { sentence } = rw.expand(Math.min(p.defaultN, 3));
      assert.ok(typeof sentence === 'string' && sentence.length > 0, 'expanded sentence should be non-empty');
    });
  }
});

/* ───────────────────────────────────────────────
   5. Edge cases
─────────────────────────────────────────────── */
describe('LSysRewriter — edge cases', () => {
  it('axiom with no matching rules passes through unchanged', () => {
    const rw = new LSysRewriter('XYZ', {});
    const { sentence } = rw.expand(5);
    assert.strictEqual(sentence, 'XYZ');
  });

  it('single character axiom with identity rule', () => {
    const rw = new LSysRewriter('F', { F: 'F' });
    const { sentence } = rw.expand(10);
    assert.strictEqual(sentence, 'F');
  });
});
