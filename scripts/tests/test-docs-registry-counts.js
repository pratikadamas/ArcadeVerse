'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('docs.html and faqs.html contain zero stale 118+ hardcoded counts', () => {
  const docsHtml = fs.readFileSync(path.join(__dirname, '../../docs.html'), 'utf8');
  const faqsHtml = fs.readFileSync(path.join(__dirname, '../../faqs.html'), 'utf8');

  assert.equal(/\b118\+/.test(docsHtml), false, 'Stale 118+ found in docs.html');
  assert.equal(/\b118\+/.test(faqsHtml), false, 'Stale 118+ found in faqs.html');
  assert.ok(docsHtml.includes('data-av-registry-count="games"'));
  assert.ok(faqsHtml.includes('data-av-registry-count="games"'));
});
