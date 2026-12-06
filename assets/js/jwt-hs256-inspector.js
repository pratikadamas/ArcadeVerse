/**
 * jwt-hs256-inspector.js
 * Offline JSON Web Token (JWS compact) inspector: Base64URL decoder/encoder,
 * exp / nbf / iat timestamp formatter, and a pure-JS SHA-256 / HMAC-SHA256
 * signer and verifier. No WebCrypto, no external libs, runs in node and browsers.
 * Pure Vanilla JS / CSS3.
 */

'use strict';

/* ---------- UTF-8 ---------- */

function utf8Encode(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const d = str.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

function utf8Decode(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i];
    let cp, n;
    if (b < 0x80) { cp = b; n = 1; }
    else if (b >= 0xc2 && b < 0xe0) { cp = b & 31; n = 2; }
    else if (b >= 0xe0 && b < 0xf0) { cp = b & 15; n = 3; }
    else if (b >= 0xf0 && b < 0xf5) { cp = b & 7; n = 4; }
    else throw new Error('Invalid UTF-8 sequence');
    if (i + n > bytes.length) throw new Error('Truncated UTF-8 sequence');
    for (let k = 1; k < n; k++) {
      if ((bytes[i + k] & 0xc0) !== 0x80) throw new Error('Invalid UTF-8 continuation byte');
      cp = (cp << 6) | (bytes[i + k] & 63);
    }
    i += n;
    if (cp > 0xffff) {
      cp -= 0x10000;
      s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
    } else s += String.fromCharCode(cp);
  }
  return s;
}

/* ---------- Base64URL ---------- */

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_LOOKUP = (() => {
  const t = new Int16Array(128).fill(-1);
  for (let i = 0; i < 64; i++) t[B64_ALPHABET.charCodeAt(i)] = i;
  return t;
})();

function base64UrlEncode(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += B64_ALPHABET[(n >> 18) & 63] + B64_ALPHABET[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64_ALPHABET[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64_ALPHABET[n & 63];
  }
  return out;
}

/** Strict unpadded Base64URL decoder. Throws on illegal characters or length. */
function base64UrlDecode(text) {
  const s = String(text).replace(/=+$/, '');
  if (s.length % 4 === 1) throw new Error('Invalid Base64URL length');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let acc = 0, bits = 0, p = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    const v = code < 128 ? B64_LOOKUP[code] : -1;
    if (v < 0) throw new Error('Invalid Base64URL character "' + s[i] + '"');
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[p++] = (acc >> bits) & 0xff;
      acc &= (1 << bits) - 1;
    }
  }
  return out;
}

/* ---------- SHA-256 / HMAC ---------- */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

/** SHA-256 of a Uint8Array; returns a 32-byte Uint8Array. */
function sha256(data) {
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);
  const bitLen = data.length * 8;
  const padded = new Uint8Array(((data.length + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padded.length - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + SHA256_K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0;
      d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d;
    h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, h[i], false);
  return out;
}

/** HMAC-SHA256 (RFC 2104) over byte arrays; returns 32 bytes. */
function hmacSha256(key, message) {
  const BLOCK = 64;
  let k = key.length > BLOCK ? sha256(key) : key;
  const ipad = new Uint8Array(BLOCK + message.length);
  const opad = new Uint8Array(BLOCK + 32);
  for (let i = 0; i < BLOCK; i++) {
    const kb = i < k.length ? k[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  ipad.set(message, BLOCK);
  opad.set(sha256(ipad), BLOCK);
  return sha256(opad);
}

function toHex(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  return s;
}

/** Length-independent-time comparison of two strings. */
function constantTimeEqual(a, b) {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/* ---------- JWT ---------- */

/** Split and decode a compact JWS. Never throws; reports problems in `errors`. */
function decodeJwt(token) {
  const result = { header: null, payload: null, signature: '', signingInput: '', errors: [] };
  const parts = String(token).trim().split('.');
  if (parts.length !== 3) {
    result.errors.push('A compact JWT has 3 dot-separated parts, found ' + parts.length);
    return result;
  }
  result.signingInput = parts[0] + '.' + parts[1];
  result.signature = parts[2];
  ['header', 'payload'].forEach((name, i) => {
    try {
      const value = JSON.parse(utf8Decode(base64UrlDecode(parts[i])));
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('must be a JSON object');
      }
      result[name] = value;
    } catch (e) {
      result.errors.push('Cannot decode ' + name + ': ' + e.message);
    }
  });
  return result;
}

/** Sign header + payload objects with HS256. Returns the compact token. */
function signJwt(header, payload, secret) {
  const h = base64UrlEncode(utf8Encode(JSON.stringify(header)));
  const p = base64UrlEncode(utf8Encode(JSON.stringify(payload)));
  const sig = hmacSha256(utf8Encode(secret), utf8Encode(h + '.' + p));
  return h + '.' + p + '.' + base64UrlEncode(sig);
}

/**
 * Verify a compact token against a secret.
 * status: 'valid' | 'invalid' | 'unsupported' | 'malformed'
 */
function verifyJwt(token, secret) {
  const d = decodeJwt(token);
  if (d.errors.length || !d.header || !d.payload) {
    return { status: 'malformed', reason: d.errors.join('; ') || 'Token could not be decoded', decoded: d };
  }
  // The algorithm is pinned: whatever the token claims, only HS256 is accepted.
  if (d.header.alg !== 'HS256') {
    const alg = d.header.alg === undefined ? 'missing' : String(d.header.alg);
    const why = alg.toLowerCase() === 'none'
      ? 'alg "none" carries no signature and is never accepted'
      : 'alg "' + alg + '" is not HS256; this tool only verifies HS256';
    return { status: 'unsupported', reason: why, decoded: d };
  }
  const expected = base64UrlEncode(hmacSha256(utf8Encode(secret), utf8Encode(d.signingInput)));
  const ok = constantTimeEqual(expected, d.signature);
  return {
    status: ok ? 'valid' : 'invalid',
    reason: ok ? 'Signature matches HMAC-SHA256 of the header and payload' : 'Signature does not match this secret and content',
    expected,
    decoded: d
  };
}

/* ---------- Timestamps ---------- */

const TIME_CLAIMS = ['exp', 'nbf', 'iat'];

function relativeTime(deltaSec) {
  const abs = Math.abs(deltaSec);
  const units = [['d', 86400], ['h', 3600], ['m', 60], ['s', 1]];
  const parts = [];
  let rest = abs;
  for (const [label, size] of units) {
    const n = Math.floor(rest / size);
    if (n > 0 && parts.length < 2) parts.push(n + label);
    rest -= n * size;
  }
  const text = parts.length ? parts.join(' ') : '0s';
  return deltaSec >= 0 ? 'in ' + text : text + ' ago';
}

/** Format a NumericDate claim. `nowSec` is injectable for tests. */
function formatTimestamp(value, nowSec) {
  if (typeof value !== 'number' || !isFinite(value)) return { valid: false, text: 'not a NumericDate' };
  const date = new Date(value * 1000);
  if (isNaN(date.getTime())) return { valid: false, text: 'out of range' };
  const now = nowSec === undefined ? Math.floor(Date.now() / 1000) : nowSec;
  return { valid: true, iso: date.toISOString(), relative: relativeTime(value - now), text: date.toISOString() + ' (' + relativeTime(value - now) + ')' };
}

/** Evaluate exp / nbf / iat against a clock. Returns an array of {claim, ...}. */
function describeTimeClaims(payload, nowSec) {
  const rows = [];
  TIME_CLAIMS.forEach(claim => {
    if (!(claim in payload)) return;
    const f = formatTimestamp(payload[claim], nowSec);
    const now = nowSec === undefined ? Math.floor(Date.now() / 1000) : nowSec;
    let state = 'info';
    if (f.valid && claim === 'exp') state = payload.exp <= now ? 'expired' : 'active';
    if (f.valid && claim === 'nbf') state = payload.nbf > now ? 'not-yet' : 'active';
    rows.push({ claim, value: payload[claim], state, ...f });
  });
  return rows;
}

/* ---------- UI ---------- */

const SAMPLE_SECRET = 'your-256-bit-secret';
const SAMPLE_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

const STATUS_TEXT = { valid: 'Signature valid', invalid: 'Signature invalid', unsupported: 'Unsupported algorithm', malformed: 'Malformed token' };

class JwtHs256Inspector {
  constructor(containerId = 'jwt-hs256-inspector') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._build();
    this.setToken(SAMPLE_TOKEN);
    this._secretEl.value = SAMPLE_SECRET;
    this.refresh();
  }

  _el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  _field(labelText, control, id) {
    const wrap = this._el('div', 'jwt-field');
    const label = this._el('label', 'jwt-label', labelText);
    control.id = id;
    label.htmlFor = id;
    wrap.append(label, control);
    return wrap;
  }

  _build() {
    const root = this._container;
    root.classList.add('jwt-root');
    root.textContent = '';
    const id = n => root.id + '-' + n;

    root.append(this._el('h2', 'jwt-title', 'JWT HS256 Inspector'));

    this._tokenEl = this._el('textarea', 'jwt-input jwt-mono');
    this._tokenEl.rows = 5;
    this._tokenEl.spellcheck = false;
    this._tokenEl.setAttribute('autocomplete', 'off');
    this._secretEl = this._el('input', 'jwt-input jwt-mono');
    this._secretEl.type = 'text';
    this._secretEl.spellcheck = false;
    this._secretEl.setAttribute('autocomplete', 'off');
    this._headerEl = this._el('textarea', 'jwt-input jwt-mono');
    this._headerEl.rows = 5;
    this._headerEl.spellcheck = false;
    this._payloadEl = this._el('textarea', 'jwt-input jwt-mono');
    this._payloadEl.rows = 8;
    this._payloadEl.spellcheck = false;

    root.append(this._field('Encoded token', this._tokenEl, id('token')));
    root.append(this._field('Secret (UTF-8, never leaves this page)', this._secretEl, id('secret')));

    this._statusEl = this._el('div', 'jwt-status');
    this._statusEl.setAttribute('role', 'status');
    this._statusEl.setAttribute('aria-live', 'polite');
    this._statusTitle = this._el('strong', 'jwt-status-title');
    this._statusReason = this._el('span', 'jwt-status-reason');
    this._statusEl.append(this._statusTitle, this._statusReason);
    root.append(this._statusEl);

    const grid = this._el('div', 'jwt-grid');
    grid.append(this._field('Header (editable JSON)', this._headerEl, id('header')));
    grid.append(this._field('Payload (editable JSON)', this._payloadEl, id('payload')));
    root.append(grid);

    this._jsonErr = this._el('p', 'jwt-error');
    this._jsonErr.setAttribute('role', 'alert');
    root.append(this._jsonErr);

    const actions = this._el('div', 'jwt-actions');
    this._signBtn = this._el('button', 'jwt-btn', 'Re-sign with HS256');
    this._signBtn.type = 'button';
    this._sampleBtn = this._el('button', 'jwt-btn jwt-btn-quiet', 'Load sample');
    this._sampleBtn.type = 'button';
    actions.append(this._signBtn, this._sampleBtn);
    root.append(actions);

    root.append(this._el('h3', 'jwt-sub', 'Time claims'));
    this._timeEl = this._el('div', 'jwt-times');
    root.append(this._timeEl);

    root.append(this._el('h3', 'jwt-sub', 'Computed signature'));
    this._sigEl = this._el('code', 'jwt-sig jwt-mono');
    root.append(this._sigEl);

    this._tokenEl.addEventListener('input', () => {
      this._syncEditorsFromToken();
      this.refresh();
    });
    this._secretEl.addEventListener('input', () => this.refresh());
    const onEdit = () => this._applyEditors();
    this._headerEl.addEventListener('input', onEdit);
    this._payloadEl.addEventListener('input', onEdit);
    this._signBtn.addEventListener('click', () => this.resign());
    this._sampleBtn.addEventListener('click', () => {
      this.setToken(SAMPLE_TOKEN);
      this._secretEl.value = SAMPLE_SECRET;
      this.refresh();
    });
  }

  setToken(token) {
    this._tokenEl.value = token;
    this._syncEditorsFromToken();
  }

  _syncEditorsFromToken() {
    const d = decodeJwt(this._tokenEl.value);
    this._headerEl.value = d.header ? JSON.stringify(d.header, null, 2) : '';
    this._payloadEl.value = d.payload ? JSON.stringify(d.payload, null, 2) : '';
    this._jsonErr.textContent = '';
  }

  _parseEditors() {
    try {
      const header = JSON.parse(this._headerEl.value);
      const payload = JSON.parse(this._payloadEl.value);
      if (!header || typeof header !== 'object' || Array.isArray(header)) throw new Error('Header must be a JSON object');
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Payload must be a JSON object');
      this._jsonErr.textContent = '';
      return { header, payload };
    } catch (e) {
      this._jsonErr.textContent = 'Invalid JSON: ' + e.message;
      return null;
    }
  }

  /** Claim edit: re-encode header/payload, keep the old signature so tampering shows. */
  _applyEditors() {
    const parsed = this._parseEditors();
    if (!parsed) return;
    const old = decodeJwt(this._tokenEl.value);
    const h = base64UrlEncode(utf8Encode(JSON.stringify(parsed.header)));
    const p = base64UrlEncode(utf8Encode(JSON.stringify(parsed.payload)));
    this._tokenEl.value = h + '.' + p + '.' + (old.signature || '');
    this.refresh();
  }

  resign() {
    const parsed = this._parseEditors();
    if (!parsed) return;
    this._tokenEl.value = signJwt(parsed.header, parsed.payload, this._secretEl.value);
    this.refresh();
  }

  refresh() {
    const result = verifyJwt(this._tokenEl.value, this._secretEl.value);
    this._statusEl.className = 'jwt-status jwt-status-' + result.status;
    this._statusTitle.textContent = STATUS_TEXT[result.status];
    this._statusReason.textContent = result.reason;
    this._sigEl.textContent = result.expected || 'n/a';
    this._timeEl.textContent = '';
    const payload = result.decoded.payload;
    const rows = payload ? describeTimeClaims(payload) : [];
    if (!rows.length) {
      this._timeEl.append(this._el('p', 'jwt-muted', 'No exp, nbf or iat claims present.'));
    }
    rows.forEach(r => {
      const row = this._el('div', 'jwt-time jwt-time-' + r.state);
      row.append(this._el('span', 'jwt-time-name', r.claim), this._el('span', 'jwt-time-value', r.text));
      if (r.state === 'expired') row.append(this._el('span', 'jwt-chip', 'expired'));
      if (r.state === 'not-yet') row.append(this._el('span', 'jwt-chip', 'not yet valid'));
      this._timeEl.append(row);
    });
    return result;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    utf8Encode, utf8Decode, base64UrlEncode, base64UrlDecode, sha256, hmacSha256, toHex,
    constantTimeEqual, decodeJwt, signJwt, verifyJwt, formatTimestamp, describeTimeClaims, JwtHs256Inspector
  };
}
if (typeof window !== 'undefined') {
  window.JwtHs256Inspector = JwtHs256Inspector;
  window.JwtHs256 = { decodeJwt, signJwt, verifyJwt, hmacSha256, sha256, base64UrlDecode, base64UrlEncode, formatTimestamp };
}
