const test = require('node:test');
const assert = require('node:assert/strict');
const { estimateReadingTimeMinutes, extractHeadings } = require('../assets/js/docs-floating-toc-readtime.js');

test('estimateReadingTimeMinutes strips HTML and code blocks', () => {
  const words = Array(400).fill('arcade').join(' ');
  const html = `<p>${words}</p><pre><code>const x = 1;</code></pre>`;
  assert.equal(estimateReadingTimeMinutes(html, 200), 2);
  assert.equal(estimateReadingTimeMinutes('', 200), 0);
});

test('extractHeadings handles missing container safely', () => {
  assert.deepEqual(extractHeadings(null), []);
});
