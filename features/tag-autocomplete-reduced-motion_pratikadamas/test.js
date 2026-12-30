'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  MEDIA_QUERY,
  isReducedMotionPreferred,
  settleAnimatedElement,
  init,
  destroy
} = require('./feature.js');

describe('Tag Autocomplete - reduced-motion overrides', () => {
  it('guards prefers-reduced-motion, html.a11y-reduced-motion, and body.arcade-reduced-motion in CSS', () => {
    const css = fs.readFileSync(path.join(__dirname, 'feature.css'), 'utf8');
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.match(css, /html\.a11y-reduced-motion/);
    assert.match(css, /body\.arcade-reduced-motion/);
    assert.match(css, /transition:\s*none/);
    assert.match(css, /animation:\s*none/);
  });

  it('settles animated elements without leaving them mid-transition', () => {
    const htmlClasses = new Set(['a11y-reduced-motion']);
    const bodyClasses = new Set();
    const attrs = {};
    const mockDoc = {
      documentElement: {
        classList: { contains: (c) => htmlClasses.has(c) },
        setAttribute: (k, v) => { attrs[k] = v; }
      },
      body: {
        classList: { contains: (c) => bodyClasses.has(c) }
      }
    };
    const mockEl = { style: { transition: 'opacity 150ms', animation: 'fade 200ms', transform: 'translateY(8px)', opacity: '0.4' } };

    const handle = init({ document: mockDoc, elements: [mockEl] });
    assert.equal(handle.isReduced(), true);
    assert.equal(attrs['data-tag-ac-reduced-motion'], 'reduce');
    assert.equal(mockEl.style.transition, 'none');
    assert.equal(mockEl.style.animation, 'none');
    assert.equal(mockEl.style.transform, 'none');
    assert.equal(mockEl.style.opacity, '1');

    htmlClasses.clear();
    assert.equal(isReducedMotionPreferred({ document: mockDoc }), false);

    bodyClasses.add('arcade-reduced-motion');
    assert.equal(isReducedMotionPreferred({ document: mockDoc }), true);

    assert.equal(settleAnimatedElement(mockEl), true);
    handle.destroy();
    destroy();
  });

  it('reacts to prefers-reduced-motion media query', () => {
    const mockWindow = {
      matchMedia: (q) => ({
        matches: q === MEDIA_QUERY,
        addEventListener: () => {},
        removeEventListener: () => {}
      })
    };
    assert.equal(isReducedMotionPreferred({ window: mockWindow }), true);
  });
});
