/**
 * cidr-lpm-calculator.js
 * Interactive CIDR subnet calculator (IPv4 and IPv6) with a binary bit grid
 * and a longest-prefix-match (LPM) routing-table simulator.
 * Addresses are held as BigInt so IPv6 (128 bit) needs no external library.
 * Pure Vanilla JS / CSS3, runs in node and in browsers.
 */

'use strict';

const BITS = { 4: 32, 6: 128 };

/* ---------- Parsing ---------- */

/** Strict dotted-quad IPv4. Returns a BigInt, or null. No leading zeros, octets 0-255. */
function parseIPv4Value(text) {
  const parts = String(text).split('.');
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const p of parts) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    value = (value << 8n) | BigInt(n);
  }
  return value;
}

/** IPv6 text (RFC 4291): `::` compression, embedded IPv4 tail, any case. No zone ids. */
function parseIPv6Value(text) {
  let s = String(text);
  if (s.length < 2 || s.length > 45 || !/^[0-9a-fA-F:.]+$/.test(s)) return null;
  const dc = s.indexOf('::');
  if (dc !== -1 && s.indexOf('::', dc + 1) !== -1) return null;
  if (s.indexOf(':::') !== -1) return null;

  // Convert a trailing embedded IPv4 into two hex groups.
  const lastColon = s.lastIndexOf(':');
  const tail = s.slice(lastColon + 1);
  if (tail.indexOf('.') !== -1) {
    const v4 = parseIPv4Value(tail);
    if (v4 === null) return null;
    s = s.slice(0, lastColon + 1) + (v4 >> 16n).toString(16) + ':' + (v4 & 0xffffn).toString(16);
  } else if (s.indexOf('.') !== -1) {
    return null;
  }

  let head;
  let rest;
  if (dc !== -1) {
    const idx = s.indexOf('::');
    head = s.slice(0, idx);
    rest = s.slice(idx + 2);
  } else {
    head = s;
    rest = null;
  }
  const split = str => (str === '' ? [] : str.split(':'));
  const left = split(head);
  const right = rest === null ? [] : split(rest);
  const groups = left.concat(right);
  if (groups.some(g => !/^[0-9a-fA-F]{1,4}$/.test(g))) return null;
  if (rest === null) {
    if (groups.length !== 8) return null;
  } else if (groups.length > 7) {
    return null;
  }
  const fill = 8 - groups.length;
  const all = left.concat(rest === null ? [] : new Array(fill).fill('0'), right);
  let value = 0n;
  for (const g of all) value = (value << 16n) | BigInt(parseInt(g, 16));
  return value;
}

/** Parse an address. Returns { version, value } or null. */
function parseAddress(text) {
  const t = String(text).trim();
  if (t.indexOf(':') !== -1) {
    const v = parseIPv6Value(t);
    return v === null ? null : { version: 6, value: v };
  }
  const v = parseIPv4Value(t);
  return v === null ? null : { version: 4, value: v };
}

/* ---------- Formatting ---------- */

function formatIPv4(value) {
  const o = [];
  for (let shift = 24n; shift >= 0n; shift -= 8n) o.push(Number((value >> shift) & 0xffn));
  return o.join('.');
}

/** Canonical RFC 5952 form: lowercase, leading zeros dropped, longest zero run (>= 2) as `::`. */
function formatIPv6(value) {
  const g = [];
  for (let i = 7; i >= 0; i--) g.push(Number((value >> BigInt(i * 16)) & 0xffffn));
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) { i++; continue; }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > bestLen) { bestStart = i; bestLen = j - i; }
    i = j;
  }
  const hex = g.map(n => n.toString(16));
  if (bestLen < 2) return hex.join(':');
  const left = hex.slice(0, bestStart).join(':');
  const right = hex.slice(bestStart + bestLen).join(':');
  return left + '::' + right;
}

function formatAddress(version, value) {
  return version === 4 ? formatIPv4(value) : formatIPv6(value);
}

/* ---------- CIDR ---------- */

function allOnes(bits) { return (1n << BigInt(bits)) - 1n; }

/** Netmask for a prefix length as BigInt. */
function maskFor(version, prefix) {
  const bits = BITS[version];
  return (allOnes(bits) >> BigInt(bits - prefix)) << BigInt(bits - prefix);
}

/**
 * Parse "address/prefix". The prefix must be plain decimal without leading zeros
 * and within 0-32 (IPv4) or 0-128 (IPv6). With allowBare, a missing prefix means
 * a single host (/32 or /128). Returns { ok, ... } and never throws.
 */
function parseCidr(text, options) {
  const allowBare = !!(options && options.allowBare);
  const t = String(text).trim();
  if (t === '') return { ok: false, error: 'Enter an address and prefix, for example 192.168.1.0/24' };
  const slash = t.indexOf('/');
  const addrText = slash === -1 ? t : t.slice(0, slash);
  const addr = parseAddress(addrText);
  if (!addr) {
    return { ok: false, error: 'Not a valid IPv4 or IPv6 address: "' + addrText + '"' };
  }
  const max = BITS[addr.version];
  let prefix;
  if (slash === -1) {
    if (!allowBare) return { ok: false, error: 'Missing prefix length, expected /0 to /' + max };
    prefix = max;
  } else {
    const pText = t.slice(slash + 1);
    if (!/^(0|[1-9][0-9]{0,2})$/.test(pText)) return { ok: false, error: 'Prefix length must be a plain decimal number, got "' + pText + '"' };
    prefix = Number(pText);
    if (prefix > max) return { ok: false, error: 'Prefix /' + prefix + ' is out of range, IPv' + addr.version + ' allows /0 to /' + max };
  }
  return { ok: true, version: addr.version, address: addr.value, prefix };
}

/**
 * Describe a subnet. IPv4 follows RFC 3021 (/31 has two usable addresses, no
 * broadcast role) and /32 is one host. IPv6 follows RFC 6164 for /127 and /128;
 * for shorter prefixes the all-zero host address is the Subnet-Router anycast
 * address and is excluded from the usable range.
 */
function describeSubnet(version, address, prefix) {
  const bits = BITS[version];
  const hostBits = bits - prefix;
  const mask = maskFor(version, prefix);
  const network = address & mask;
  const last = network | (allOnes(bits) ^ mask);
  const total = 1n << BigInt(hostBits);
  let first;
  let lastHost;
  let usable;
  if (prefix >= bits - 1) {
    first = network;
    lastHost = last;
    usable = total;
  } else {
    first = network + 1n;
    lastHost = version === 4 ? last - 1n : last;
    usable = version === 4 ? total - 2n : total - 1n;
  }
  const fmt = v => formatAddress(version, v);
  const info = {
    version,
    prefix,
    bits,
    address: fmt(address),
    network: fmt(network),
    netmask: fmt(mask),
    wildcard: fmt(allOnes(bits) ^ mask),
    lastAddress: fmt(last),
    firstHost: fmt(first),
    lastHost: fmt(lastHost),
    total,
    usable,
    hasBroadcast: version === 4 && prefix <= 30,
    rfc3021: version === 4 && prefix === 31,
    singleHost: prefix === bits,
    cidr: fmt(network) + '/' + prefix,
    networkValue: network,
    lastValue: last,
    maskValue: mask,
    addressValue: address
  };
  info.broadcast = info.hasBroadcast ? fmt(last) : null;
  return info;
}

/** True when subnet B lies completely inside subnet A (same version). */
function subnetContains(a, b) {
  if (a.version !== b.version || a.prefix > b.prefix) return false;
  const m = maskFor(a.version, a.prefix);
  return (a.address & m) === (b.address & m);
}

/** True when an address lies inside a subnet. */
function subnetHasAddress(net, version, value) {
  if (net.version !== version) return false;
  const m = maskFor(net.version, net.prefix);
  return (net.address & m) === (value & m);
}

/** Number as a zero padded binary string of `bits` characters. */
function toBinary(value, bits) {
  return value.toString(2).padStart(bits, '0');
}

/* ---------- Routing table with longest-prefix match ---------- */

/**
 * Parse routing-table text. One route per line: `cidr [next-hop] [metric]`.
 * Lines starting with # or empty lines are skipped. Host bits are cleared.
 * Returns { routes, errors } where errors hold the 1-based line number.
 */
function parseRoutingTable(text) {
  const routes = [];
  const errors = [];
  String(text).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (line === '' || line[0] === '#') return;
    const fields = line.split(/\s+/);
    const c = parseCidr(fields[0]);
    if (!c.ok) { errors.push({ line: i + 1, message: c.error }); return; }
    let metric = 0;
    if (fields.length > 2) {
      if (!/^(0|[1-9][0-9]{0,8})$/.test(fields[2])) {
        errors.push({ line: i + 1, message: 'Metric must be a non-negative integer, got "' + fields[2] + '"' });
        return;
      }
      metric = Number(fields[2]);
    }
    const net = describeSubnet(c.version, c.address, c.prefix);
    routes.push({
      version: c.version,
      prefix: c.prefix,
      network: net.networkValue,
      cidr: net.cidr,
      nextHop: fields.length > 1 ? fields[1] : '-',
      metric,
      order: routes.length
    });
  });
  return { routes, errors };
}

/**
 * Pick the best route for an address: the longest matching prefix wins. Routes
 * with an equal prefix length are ordered by lower metric, then by insertion
 * order (earlier entry wins). The default routes 0.0.0.0/0 and ::/0 match every
 * address of their own family. Returns { route, candidates } with candidates
 * sorted best first; route is null when nothing matches.
 */
function lookupRoute(routes, version, value) {
  const candidates = routes.filter(r => {
    if (r.version !== version) return false;
    const m = maskFor(version, r.prefix);
    return (value & m) === r.network;
  });
  candidates.sort((a, b) => b.prefix - a.prefix || a.metric - b.metric || a.order - b.order);
  return { route: candidates.length ? candidates[0] : null, candidates };
}

/* ---------- UI ---------- */

const SAMPLE_CIDR = '192.168.10.77/26';
const SAMPLE_ROUTES = [
  '# cidr  next-hop  metric',
  '0.0.0.0/0        203.0.113.1   100',
  '10.0.0.0/8       10.255.0.1    10',
  '10.1.0.0/16      10.1.255.1    10',
  '10.1.2.0/24      10.1.2.254    10',
  '10.1.2.0/24      10.1.2.253    5',
  '192.168.10.64/26 192.168.10.65 1',
  '192.168.0.0/16   192.168.255.1 20',
  '2001:db8::/32    fe80::1       10',
  '2001:db8:1::/48  fe80::2       10',
  '::/0             fe80::ffff    100'
].join('\n');
const SAMPLE_LOOKUP = '10.1.2.50';

class CidrLpmCalculator {
  constructor(containerId = 'cidr-lpm-calculator') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._build();
    this._cidrEl.value = SAMPLE_CIDR;
    this._routesEl.value = SAMPLE_ROUTES;
    this._lookupEl.value = SAMPLE_LOOKUP;
    this.refresh();
  }

  _el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  _field(labelText, control, id, hintText) {
    const wrap = this._el('div', 'cidr-field');
    const label = this._el('label', 'cidr-label', labelText);
    control.id = id;
    label.htmlFor = id;
    wrap.append(label, control);
    if (hintText) {
      const hint = this._el('p', 'cidr-hint', hintText);
      hint.id = id + '-hint';
      control.setAttribute('aria-describedby', hint.id);
      wrap.append(hint);
    }
    return wrap;
  }

  _input(tag, rows) {
    const e = this._el(tag, 'cidr-input cidr-mono');
    if (tag === 'input') e.type = 'text';
    if (rows) e.rows = rows;
    e.spellcheck = false;
    e.setAttribute('autocomplete', 'off');
    return e;
  }

  _build() {
    const root = this._container;
    root.classList.add('cidr-root');
    root.textContent = '';
    const id = n => root.id + '-' + n;

    root.append(this._el('h2', 'cidr-title', 'CIDR Subnet Calculator and LPM Router'));

    this._cidrEl = this._input('input');
    this._cidrEl.setAttribute('inputmode', 'text');
    root.append(this._field('Address and prefix', this._cidrEl, id('cidr'), 'IPv4 or IPv6, for example 10.0.0.0/8 or 2001:db8::/32'));

    this._statusEl = this._el('p', 'cidr-status');
    this._statusEl.setAttribute('role', 'status');
    this._statusEl.setAttribute('aria-live', 'polite');
    root.append(this._statusEl);

    this._resultEl = this._el('dl', 'cidr-results');
    root.append(this._resultEl);

    root.append(this._el('h3', 'cidr-sub', 'Binary view'));
    this._bitsEl = this._el('div', 'cidr-bits');
    this._bitsEl.setAttribute('role', 'img');
    root.append(this._bitsEl);
    const legend = this._el('p', 'cidr-legend');
    legend.append(this._el('span', 'cidr-key cidr-key-net', 'network bits'), this._el('span', 'cidr-key cidr-key-host', 'host bits'));
    root.append(legend);

    root.append(this._el('h3', 'cidr-sub', 'Longest-prefix-match router'));
    this._routesEl = this._input('textarea', 10);
    root.append(this._field('Routing table', this._routesEl, id('routes'),
      'One route per line: CIDR, next hop, optional metric. Equal prefix lengths are ordered by lower metric, then by line order.'));
    this._routeErr = this._el('p', 'cidr-error');
    this._routeErr.setAttribute('role', 'alert');
    root.append(this._routeErr);

    this._lookupEl = this._input('input');
    root.append(this._field('Destination address', this._lookupEl, id('lookup'), 'The route with the longest matching prefix is chosen.'));

    this._lookupOut = this._el('div', 'cidr-lookup');
    this._lookupOut.setAttribute('role', 'status');
    this._lookupOut.setAttribute('aria-live', 'polite');
    root.append(this._lookupOut);

    this._tableEl = this._el('ol', 'cidr-table');
    root.append(this._tableEl);

    const actions = this._el('div', 'cidr-actions');
    this._sampleBtn = this._el('button', 'cidr-btn cidr-btn-quiet', 'Load sample');
    this._sampleBtn.type = 'button';
    this._useBtn = this._el('button', 'cidr-btn', 'Use subnet address for lookup');
    this._useBtn.type = 'button';
    actions.append(this._useBtn, this._sampleBtn);
    root.append(actions);

    [this._cidrEl, this._routesEl, this._lookupEl].forEach(el => el.addEventListener('input', () => this.refresh()));
    this._sampleBtn.addEventListener('click', () => {
      this._cidrEl.value = SAMPLE_CIDR;
      this._routesEl.value = SAMPLE_ROUTES;
      this._lookupEl.value = SAMPLE_LOOKUP;
      this.refresh();
    });
    this._useBtn.addEventListener('click', () => {
      const c = parseCidr(this._cidrEl.value, { allowBare: true });
      if (!c.ok) return;
      this._lookupEl.value = formatAddress(c.version, c.address);
      this.refresh();
      this._lookupEl.focus();
    });
  }

  _row(term, value) {
    const wrap = this._el('div', 'cidr-row');
    wrap.append(this._el('dt', 'cidr-term', term), this._el('dd', 'cidr-value cidr-mono', value));
    return wrap;
  }

  _renderBits(info) {
    this._bitsEl.textContent = '';
    const bin = toBinary(info.addressValue, info.bits);
    const groupSize = info.version === 4 ? 8 : 16;
    this._bitsEl.setAttribute('aria-label', 'Address in binary: ' + info.prefix + ' network bits then ' + (info.bits - info.prefix) + ' host bits');
    for (let g = 0; g < info.bits; g += groupSize) {
      const group = this._el('span', 'cidr-group');
      for (let i = g; i < g + groupSize; i++) {
        const bit = this._el('span', 'cidr-bit ' + (i < info.prefix ? 'cidr-bit-net' : 'cidr-bit-host'), bin[i]);
        if (i > g && (i - g) % 4 === 0) bit.classList.add('cidr-bit-gap');
        if (i === info.prefix && i > 0) bit.classList.add('cidr-bit-edge');
        group.append(bit);
      }
      this._bitsEl.append(group);
    }
  }

  _renderSubnet() {
    const c = parseCidr(this._cidrEl.value, { allowBare: true });
    this._resultEl.textContent = '';
    this._bitsEl.textContent = '';
    this._cidrEl.removeAttribute('aria-invalid');
    this._useBtn.disabled = !c.ok;
    if (!c.ok) {
      this._statusEl.className = 'cidr-status cidr-status-bad';
      this._statusEl.textContent = c.error;
      if (this._cidrEl.value.trim() !== '') this._cidrEl.setAttribute('aria-invalid', 'true');
      return null;
    }
    const info = describeSubnet(c.version, c.address, c.prefix);
    this._statusEl.className = 'cidr-status cidr-status-ok';
    let note = 'IPv' + info.version + ' subnet ' + info.cidr;
    if (info.rfc3021) note += ', point-to-point link (RFC 3021): both addresses usable';
    else if (info.singleHost) note += ', single host';
    else if (info.version === 6 && info.prefix === 127) note += ', point-to-point link (RFC 6164)';
    this._statusEl.textContent = note;
    const rows = [
      ['Network', info.network + '/' + info.prefix],
      ['Netmask', info.netmask],
      ['Wildcard', info.wildcard],
      [info.hasBroadcast ? 'Broadcast' : 'Last address', info.lastAddress],
      ['First usable host', info.firstHost],
      ['Last usable host', info.lastHost],
      ['Total addresses', info.total.toString()],
      ['Usable hosts', info.usable.toString()]
    ];
    rows.forEach(r => this._resultEl.append(this._row(r[0], r[1])));
    this._renderBits(info);
    return info;
  }

  _renderRouting() {
    const parsed = parseRoutingTable(this._routesEl.value);
    this._routeErr.textContent = parsed.errors.map(e => 'Line ' + e.line + ': ' + e.message).join(' | ');
    this._routesEl.setAttribute('aria-invalid', parsed.errors.length ? 'true' : 'false');
    this._tableEl.textContent = '';
    this._lookupOut.textContent = '';
    this._lookupOut.className = 'cidr-lookup';

    const dest = parseAddress(this._lookupEl.value);
    this._lookupEl.setAttribute('aria-invalid', !dest && this._lookupEl.value.trim() !== '' ? 'true' : 'false');
    let result = null;
    if (!dest) {
      this._lookupOut.classList.add('cidr-lookup-bad');
      this._lookupOut.textContent = this._lookupEl.value.trim() === ''
        ? 'Enter a destination address to find its route.'
        : 'Not a valid IPv4 or IPv6 address: "' + this._lookupEl.value.trim() + '"';
    } else {
      result = lookupRoute(parsed.routes, dest.version, dest.value);
      if (result.route) {
        const r = result.route;
        this._lookupOut.classList.add('cidr-lookup-ok');
        this._lookupOut.textContent = formatAddress(dest.version, dest.value) + ' matches ' + r.cidr + ' via ' + r.nextHop +
          ' (metric ' + r.metric + ', ' + result.candidates.length + ' of ' + parsed.routes.length + ' routes match)';
      } else {
        this._lookupOut.classList.add('cidr-lookup-bad');
        this._lookupOut.textContent = formatAddress(dest.version, dest.value) + ' has no matching route (no default route for IPv' + dest.version + ')';
      }
    }
    parsed.routes.forEach(r => {
      const li = this._el('li', 'cidr-route');
      const isBest = result && result.route === r;
      const isMatch = result && result.candidates.indexOf(r) !== -1;
      if (isBest) li.classList.add('cidr-route-best');
      else if (isMatch) li.classList.add('cidr-route-match');
      li.append(this._el('span', 'cidr-route-net cidr-mono', r.cidr),
        this._el('span', 'cidr-route-hop cidr-mono', r.nextHop),
        this._el('span', 'cidr-route-metric', 'metric ' + r.metric));
      if (isBest) li.append(this._el('span', 'cidr-chip', 'selected'));
      else if (isMatch) li.append(this._el('span', 'cidr-chip cidr-chip-quiet', 'shadowed'));
      this._tableEl.append(li);
    });
    return result;
  }

  refresh() {
    const subnet = this._renderSubnet();
    const route = this._renderRouting();
    return { subnet, route };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    parseIPv4Value, parseIPv6Value, parseAddress, formatIPv4, formatIPv6, formatAddress,
    parseCidr, maskFor, describeSubnet, subnetContains, subnetHasAddress, toBinary,
    parseRoutingTable, lookupRoute, CidrLpmCalculator
  };
}
if (typeof window !== 'undefined') {
  window.CidrLpmCalculator = CidrLpmCalculator;
  window.CidrLpm = { parseCidr, describeSubnet, parseRoutingTable, lookupRoute, parseAddress, formatAddress, subnetContains };
}
