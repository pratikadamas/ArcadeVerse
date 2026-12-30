'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  MEDIA_QUERY,
  isForcedColorsActive,
  applyForcedColorsAttribute,
  init,
  destroy
} = require('./feature.js');

describe('Tag Autocomplete - forced-colors active outlines', () => {
  it('defines @media (forced-colors: active) rules with system color keywords', () => {
    const css = fs.readFileSync(path.join(__dirname, 'feature.css'), 'utf8');
    assert.match(css, /@media\s*\(forced-colors:\s*active\)/);
    assert.match(css, /\bHighlight\b/);
    assert.match(css, /\bHighlightText\b/);
    assert.match(css, /\bButtonText\b/);
    assert.match(css, /\bCanvasText\b/);
    assert.match(css, /\bCanvas\b/);
    assert.match(css, /:focus-visible/);
    assert.match(css, /\[aria-selected="true"\]/);
  });

  it('tracks forced-colors media query state and cleans up listeners', () => {
    let listener = null;
    let removed = false;
    const mockWindow = {
      matchMedia(query) {
        assert.equal(query, MEDIA_QUERY);
        return {
          matches: true,
          addEventListener(type, fn) {
            if (type === 'change') listener = fn;
          },
          removeEventListener(type, fn) {
            if (type === 'change' && fn === listener) removed = true;
          }
        };
      }
    };

    const attrs = {};
    const mockEl = {
      setAttribute(k, v) {
        attrs[k] = v;
      }
    };

    const handle = init({ window: mockWindow, element: mockEl });
    assert.equal(isForcedColorsActive(mockWindow), true);
    assert.equal(attrs['data-forced-colors'], 'active');

    listener({ matches: false });
    assert.equal(attrs['data-forced-colors'], 'none');

    assert.equal(applyForcedColorsAttribute(mockEl, true), true);
    assert.equal(attrs['data-forced-colors'], 'active');

    handle.destroy();
    destroy();
    assert.equal(removed, true);
  });
});

