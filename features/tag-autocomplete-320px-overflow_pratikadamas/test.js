'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  hasHorizontalOverflow,
  applyResponsiveGuard,
  init,
  destroy
} = require('./feature.js');

describe('Tag Autocomplete - 320px viewport overflow guard', () => {
  it('defines wrapping, truncation, and 320px/390px media query rules in CSS', () => {
    const css = fs.readFileSync(path.join(__dirname, 'feature.css'), 'utf8');
    assert.match(css, /@media\s*\(max-width:\s*390px\)/);
    assert.match(css, /@media\s*\(max-width:\s*320px\)/);
    assert.match(css, /max-width:\s*100%/);
    assert.match(css, /min-width:\s*0/);
    assert.match(css, /text-overflow:\s*ellipsis/);
    assert.match(css, /overflow-wrap:\s*anywhere/);
    assert.match(css, /flex-wrap:\s*wrap/);
  });

  it('detects horizontal overflow accurately and tags mobile viewports', () => {
    const attrs = {};
    const mockEl = {
      style: {},
      setAttribute(k, v) {
        attrs[k] = v;
      }
    };
    const mockWin = { innerWidth: 320, addEventListener: () => {}, removeEventListener: () => {} };
    const mockDoc = { documentElement: { scrollWidth: 320 } };

    assert.equal(hasHorizontalOverflow(mockDoc, mockWin), false);
    assert.equal(applyResponsiveGuard(mockEl, 320), 'compact-320');
    assert.equal(attrs['data-tag-ac-viewport'], 'compact-320');
    assert.equal(mockEl.style.maxWidth, '100%');
    assert.equal(mockEl.style.overflowX, 'hidden');

    assert.equal(applyResponsiveGuard(mockEl, 390), 'compact-390');
    assert.equal(applyResponsiveGuard(mockEl, 1024), 'desktop');

    mockDoc.documentElement.scrollWidth = 340;
    assert.equal(hasHorizontalOverflow(mockDoc, mockWin), true);

    const handle = init({ window: mockWin, document: mockDoc, element: mockEl });
    assert.equal(handle.hasOverflow(), true);
    handle.destroy();
    destroy();
  });
});
