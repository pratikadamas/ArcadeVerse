'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  utf8Encode, utf8Decode, base64UrlEncode, base64UrlDecode, sha256, hmacSha256, toHex,
  decodeJwt, signJwt, verifyJwt, formatTimestamp, describeTimeClaims
} = require('../assets/js/jwt-hs256-inspector.js');

// Well-known HS256 example (jwt.io): secret "your-256-bit-secret".
const JWT_IO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
const SECRET = 'your-256-bit-secret';

const b64u = obj => Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj)).toString('base64url');

describe('Base64URL', () => {
  it('round-trips all lengths and matches node base64url', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = crypto.randomBytes(n);
      const enc = base64UrlEncode(bytes);
      assert.strictEqual(enc, bytes.toString('base64url'));
      assert.deepStrictEqual(Buffer.from(base64UrlDecode(enc)), bytes);
    }
  });
  it('rejects illegal characters and impossible lengths', () => {
    assert.throws(() => base64UrlDecode('ab+/'), /Invalid Base64URL character/);
    assert.throws(() => base64UrlDecode('a'), /length/);
  });
  it('handles UTF-8 including astral characters', () => {
    const s = 'h\u00e9llo \u4e16\u754c \ud83d\ude80';
    assert.deepStrictEqual(Buffer.from(utf8Encode(s)), Buffer.from(s, 'utf8'));
    assert.strictEqual(utf8Decode(utf8Encode(s)), s);
  });
});

describe('SHA-256 and HMAC-SHA256', () => {
  it('matches FIPS 180-4 vectors', () => {
    assert.strictEqual(toHex(sha256(utf8Encode(''))), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    assert.strictEqual(toHex(sha256(utf8Encode('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    assert.strictEqual(
      toHex(sha256(utf8Encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))),
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'
    );
  });
  it('matches RFC 4231 test case 1 and 2', () => {
    assert.strictEqual(
      toHex(hmacSha256(Buffer.alloc(20, 0x0b), utf8Encode('Hi There'))),
      'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7'
    );
    assert.strictEqual(
      toHex(hmacSha256(utf8Encode('Jefe'), utf8Encode('what do ya want for nothing?'))),
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843'
    );
  });
  it('matches RFC 4231 test case 6 (key longer than the block size)', () => {
    assert.strictEqual(
      toHex(hmacSha256(Buffer.alloc(131, 0xaa), utf8Encode('Test Using Larger Than Block-Size Key - Hash Key First'))),
      '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54'
    );
  });
  it('agrees with node:crypto for random keys and messages across padding boundaries', () => {
    for (const len of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000]) {
      const key = crypto.randomBytes(1 + (len % 100));
      const msg = crypto.randomBytes(len);
      assert.strictEqual(toHex(sha256(msg)), crypto.createHash('sha256').update(msg).digest('hex'));
      assert.strictEqual(toHex(hmacSha256(key, msg)), crypto.createHmac('sha256', key).update(msg).digest('hex'));
    }
  });
});

describe('JWT decode and verify', () => {
  it('decodes the jwt.io sample', () => {
    const d = decodeJwt(JWT_IO);
    assert.deepStrictEqual(d.errors, []);
    assert.deepStrictEqual(d.header, { alg: 'HS256', typ: 'JWT' });
    assert.deepStrictEqual(d.payload, { sub: '1234567890', name: 'John Doe', iat: 1516239022 });
  });
  it('verifies the jwt.io sample with the right secret only', () => {
    assert.strictEqual(verifyJwt(JWT_IO, SECRET).status, 'valid');
    assert.strictEqual(verifyJwt(JWT_IO, 'your-256-bit-secreT').status, 'invalid');
    assert.strictEqual(verifyJwt(JWT_IO, '').status, 'invalid');
  });
  it('signs to the same bytes as the jwt.io sample and as node:crypto', () => {
    assert.strictEqual(signJwt({ alg: 'HS256', typ: 'JWT' }, { sub: '1234567890', name: 'John Doe', iat: 1516239022 }, SECRET), JWT_IO);
    const token = signJwt({ alg: 'HS256' }, { a: 1, u: '\u00fc' }, 'k\u00e9y');
    const [h, p, s] = token.split('.');
    assert.strictEqual(s, crypto.createHmac('sha256', Buffer.from('k\u00e9y', 'utf8')).update(h + '.' + p).digest('base64url'));
    assert.strictEqual(verifyJwt(token, 'k\u00e9y').status, 'valid');
  });
  it('verifies an RFC 7515 A.1 style token (HS256 with a raw key from the RFC)', () => {
    const keyB64 = 'AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow';
    const key = base64UrlDecode(keyB64);
    const input = 'eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ';
    assert.strictEqual(base64UrlEncode(hmacSha256(key, utf8Encode(input))), 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
  });
  it('rejects a tampered payload', () => {
    const [h, , s] = JWT_IO.split('.');
    const forged = h + '.' + b64u({ sub: '1234567890', name: 'John Doe', admin: true, iat: 1516239022 }) + '.' + s;
    const r = verifyJwt(forged, SECRET);
    assert.strictEqual(r.status, 'invalid');
    assert.ok(r.decoded.payload.admin);
  });
  it('rejects a tampered signature, truncated signature and empty signature', () => {
    const [h, p, s] = JWT_IO.split('.');
    const flip = s[0] === 'S' ? 'T' : 'S';
    assert.strictEqual(verifyJwt(h + '.' + p + '.' + flip + s.slice(1), SECRET).status, 'invalid');
    assert.strictEqual(verifyJwt(h + '.' + p + '.' + s.slice(0, -2), SECRET).status, 'invalid');
    assert.strictEqual(verifyJwt(h + '.' + p + '.', SECRET).status, 'invalid');
  });
  it('rejects alg none, including with an empty signature', () => {
    const t = b64u({ alg: 'none', typ: 'JWT' }) + '.' + b64u({ sub: 'x' }) + '.';
    assert.strictEqual(verifyJwt(t, SECRET).status, 'unsupported');
    assert.strictEqual(verifyJwt(t, '').status, 'unsupported');
    const t2 = b64u({ alg: 'NONE' }) + '.' + b64u({ sub: 'x' }) + '.';
    assert.strictEqual(verifyJwt(t2, SECRET).status, 'unsupported');
  });
  it('rejects algorithm confusion: a validly HMAC-signed token whose header claims another alg', () => {
    for (const alg of ['HS384', 'HS512', 'RS256', 'ES256', 'hs256', 'HS256 ', undefined]) {
      const header = alg === undefined ? { typ: 'JWT' } : { alg, typ: 'JWT' };
      const h = b64u(header);
      const p = b64u({ sub: 'x' });
      const sig = crypto.createHmac('sha256', SECRET).update(h + '.' + p).digest('base64url');
      assert.strictEqual(verifyJwt(h + '.' + p + '.' + sig, SECRET).status, 'unsupported', 'alg=' + alg);
    }
  });
  it('reports malformed tokens without throwing', () => {
    for (const t of ['', 'abc', 'a.b', 'a.b.c.d', '!!!.!!!.!!!', b64u('[1]') + '.' + b64u({}) + '.x', b64u('not json') + '.' + b64u({}) + '.x']) {
      assert.strictEqual(verifyJwt(t, SECRET).status, 'malformed', JSON.stringify(t));
    }
  });
  it('changing the secret flips validity both ways', () => {
    const token = signJwt({ alg: 'HS256', typ: 'JWT' }, { sub: 'a' }, 'one');
    assert.strictEqual(verifyJwt(token, 'one').status, 'valid');
    assert.strictEqual(verifyJwt(token, 'two').status, 'invalid');
  });
});

describe('Timestamps', () => {
  it('formats exp / nbf / iat as ISO strings with relative offsets', () => {
    const now = 1700000000;
    const f = formatTimestamp(1516239022, now);
    assert.strictEqual(f.iso, '2018-01-18T01:30:22.000Z');
    assert.match(f.relative, /ago$/);
    assert.match(formatTimestamp(now + 3600, now).relative, /^in 1h/);
    assert.strictEqual(formatTimestamp('1516239022', now).valid, false);
    assert.strictEqual(formatTimestamp(1e20, now).valid, false);
  });
  it('flags expired and not-yet-valid claims', () => {
    const now = 1000;
    const rows = describeTimeClaims({ exp: 900, nbf: 2000, iat: 500, sub: 'x' }, now);
    const by = Object.fromEntries(rows.map(r => [r.claim, r.state]));
    assert.deepStrictEqual(by, { exp: 'expired', nbf: 'not-yet', iat: 'info' });
    assert.strictEqual(describeTimeClaims({ exp: 1001 }, now)[0].state, 'active');
  });
});
