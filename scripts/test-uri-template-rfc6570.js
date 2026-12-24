const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const utr = require('../assets/js/uri-template-rfc6570.js');

test('RFC 6570 Level 1-4 spec test vectors', () => {
  const vars = {
    var: 'value',
    hello: 'Hello World!',
    half: '50%',
    path: '/foo/bar',
    list: ['red', 'green', 'blue'],
    keys: { semi: ';', dot: '.', comma: ',' },
    empty: ''
  };

  assert.equal(utr.expandUriTemplate('{var}', vars), 'value');
  assert.equal(utr.expandUriTemplate('{hello}', vars), 'Hello%20World%21');
  assert.equal(utr.expandUriTemplate('{+path}/here', vars), '/foo/bar/here');
  assert.equal(utr.expandUriTemplate('{#hello}', vars), '#Hello%20World!');
  assert.equal(utr.expandUriTemplate('X{.var}', vars), 'X.value');
  assert.equal(utr.expandUriTemplate('{/var:1,var}', vars), '/v/value');
  assert.equal(utr.expandUriTemplate('{;x,y,empty}', { empty: '' }), ';empty');
  assert.equal(utr.expandUriTemplate('{?list}', vars), '?list=red,green,blue');
  assert.equal(utr.expandUriTemplate('{?list*}', vars), '?list=red&list=green&list=blue');
  assert.equal(utr.expandUriTemplate('{?keys*}', vars), '?semi=%3B&dot=.&comma=%2C');
  assert.equal(utr.expandUriTemplate('{&var,undef}', vars), '&var=value');
});

test('variable extraction and invalid template guard', () => {
  assert.deepEqual(
    utr.extractVariables('/users/{id}/posts{?sort,tags*,limit:2}'),
    ['id', 'sort', 'tags', 'limit']
  );
  assert.throws(() => utr.expandUriTemplate(null, {}), TypeError);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/uri-template-rfc6570.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/uri-template-rfc6570.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});
