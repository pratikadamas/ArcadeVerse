'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const crypto = require('node:crypto');
const {
  parseIPv4Value, parseIPv6Value, parseAddress, formatIPv4, formatIPv6, formatAddress,
  parseCidr, maskFor, describeSubnet, subnetContains, subnetHasAddress, toBinary,
  parseRoutingTable, lookupRoute
} = require('../assets/js/cidr-lpm-calculator.js');

const rnd = n => crypto.randomInt(0, n);
const randBig = bits => {
  let v = 0n;
  for (let i = 0; i < bits; i += 32) v = (v << 32n) | BigInt(crypto.randomInt(0, 2 ** 32));
  return v & ((1n << BigInt(bits)) - 1n);
};
const sub = (text) => {
  const c = parseCidr(text);
  assert.ok(c.ok, text + ': ' + c.error);
  return describeSubnet(c.version, c.address, c.prefix);
};

describe('IPv4 parsing', () => {
  it('accepts valid addresses and rejects ambiguous or out of range ones', () => {
    assert.strictEqual(parseIPv4Value('0.0.0.0'), 0n);
    assert.strictEqual(parseIPv4Value('255.255.255.255'), 0xffffffffn);
    assert.strictEqual(parseIPv4Value('192.168.1.1'), 0xc0a80101n);
    for (const bad of ['', '1.2.3', '1.2.3.4.5', '256.1.1.1', '1.2.3.256', '01.2.3.4', '1.2.3.04', '00.0.0.0',
      '1..2.3', ' 1.2.3.4', '1.2.3.4 ', '+1.2.3.4', '1.2.3.-4', '0x1.2.3.4', '1.2.3.4/24', '1.2.3.1e1', 'a.b.c.d', '1.2.3.0004']) {
      assert.strictEqual(parseIPv4Value(bad), null, JSON.stringify(bad));
    }
  });
  it('agrees with node:net.isIPv4 on random and mutated strings', () => {
    const pool = ['0', '1', '9', '10', '99', '100', '199', '200', '255', '256', '300', '01', '001', '00', '', 'x', '-1', '1e1'];
    for (let i = 0; i < 4000; i++) {
      const n = 3 + rnd(3);
      const text = Array.from({ length: n }, () => pool[rnd(pool.length)]).join('.');
      assert.strictEqual(parseIPv4Value(text) !== null, net.isIPv4(text), JSON.stringify(text));
    }
  });
  it('round-trips parse and format for random addresses', () => {
    for (let i = 0; i < 2000; i++) {
      const v = randBig(32);
      assert.strictEqual(parseIPv4Value(formatIPv4(v)), v);
    }
  });
});

describe('IPv6 parsing and canonical output', () => {
  it('parses compression, embedded IPv4 and mixed case', () => {
    assert.strictEqual(parseIPv6Value('::'), 0n);
    assert.strictEqual(parseIPv6Value('::1'), 1n);
    assert.strictEqual(parseIPv6Value('2001:DB8::1'), parseIPv6Value('2001:0db8:0:0:0:0:0:1'));
    assert.strictEqual(parseIPv6Value('::ffff:192.0.2.128'), 0xffffc0000280n);
    assert.strictEqual(parseIPv6Value('64:ff9b::192.0.2.33'), parseIPv6Value('64:ff9b::c000:221'));
    assert.strictEqual(parseIPv6Value('1:2:3:4:5:6:1.2.3.4'), parseIPv6Value('1:2:3:4:5:6:102:304'));
    assert.strictEqual(parseIPv6Value('1::'), 1n << 112n);
    assert.strictEqual(parseIPv6Value('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'), (1n << 128n) - 1n);
  });
  it('rejects malformed IPv6', () => {
    for (const bad of ['', ':', ':::', '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', '1::2::3', '12345::', 'g::1', '1:2:3:4:5:6:7:',
      ':1:2:3:4:5:6:7', '::1.2.3', '::1.2.3.256', '::01.2.3.4', '1.2.3.4::', '1:1.2.3.4:5::', 'fe80::1%eth0', '1:2:3:4:5:6:7::8',
      '1:2:3:4:5:6:7:8::', '::1:2:3:4:5:6:7:8', '2001:db8::/32', ' ::1']) {
      assert.strictEqual(parseIPv6Value(bad), null, JSON.stringify(bad));
    }
  });
  it('formats to RFC 5952 canonical text', () => {
    const cases = {
      '2001:0db8:0000:0000:0000:0000:0000:0001': '2001:db8::1',
      '2001:db8:0:0:1:0:0:1': '2001:db8::1:0:0:1',
      '2001:db8:0:1:1:1:1:1': '2001:db8:0:1:1:1:1:1',
      '2001:0:0:1:0:0:0:1': '2001:0:0:1::1',
      '0:0:0:0:0:0:0:0': '::',
      '0:0:0:0:0:0:0:1': '::1',
      '1:0:0:0:0:0:0:0': '1::',
      'FE80:0:0:0:0:0:0:ABCD': 'fe80::abcd',
      '::ffff:192.0.2.128': '::ffff:c000:280'
    };
    for (const [input, expected] of Object.entries(cases)) {
      assert.strictEqual(formatIPv6(parseIPv6Value(input)), expected, input);
    }
  });
  it('agrees with node:net.isIPv6 on generated valid and corrupted strings', () => {
    for (let i = 0; i < 3000; i++) {
      const v = randBig(128);
      const full = formatIPv6(v);
      const forms = [full, full.toUpperCase()];
      const groups = [];
      for (let g = 7; g >= 0; g--) groups.push(Number((v >> BigInt(g * 16)) & 0xffffn).toString(16));
      forms.push(groups.join(':'));
      groups.forEach((x, k) => { groups[k] = x.padStart(4, '0'); });
      forms.push(groups.join(':'));
      // Corruptions
      forms.push(full + ':1', full.slice(1), full.replace(':', '::'), full + '::', full.replace(/[0-9a-f]/, 'g'));
      for (const f of forms) {
        assert.strictEqual(parseIPv6Value(f) !== null, net.isIPv6(f) && !f.includes('%'), JSON.stringify(f));
      }
    }
  });
  it('round-trips parse and format and is idempotent', () => {
    for (let i = 0; i < 3000; i++) {
      let v = randBig(128);
      // Zero out random group runs so compression paths are exercised.
      const a = rnd(8);
      const b = a + rnd(8 - a);
      for (let g = a; g <= b; g++) v &= ~(0xffffn << BigInt(g * 16));
      const text = formatIPv6(v);
      assert.strictEqual(parseIPv6Value(text), v);
      assert.strictEqual(formatIPv6(parseIPv6Value(text)), text);
    }
  });
});

describe('CIDR parsing', () => {
  it('validates prefix lengths for both families', () => {
    assert.ok(parseCidr('10.0.0.0/0').ok);
    assert.ok(parseCidr('10.0.0.0/32').ok);
    assert.ok(parseCidr('::/0').ok);
    assert.ok(parseCidr('::1/128').ok);
    for (const bad of ['10.0.0.0/33', '10.0.0.0/-1', '10.0.0.0/08', '10.0.0.0/', '10.0.0.0/ 8', '10.0.0.0/8/8', '10.0.0.0/8.0',
      '::/129', '::/', '256.0.0.0/8', 'hello/8', '', '10.0.0.0', '/8', '10.0.0.0/0x8', '10.0.0.0/1e1']) {
      assert.strictEqual(parseCidr(bad).ok, false, JSON.stringify(bad));
    }
  });
  it('treats a bare address as a host only when allowed', () => {
    assert.strictEqual(parseCidr('10.1.2.3').ok, false);
    assert.strictEqual(parseCidr('10.1.2.3', { allowBare: true }).prefix, 32);
    assert.strictEqual(parseCidr('::1', { allowBare: true }).prefix, 128);
  });
});

describe('IPv4 subnet maths', () => {
  it('computes a classic /24', () => {
    const s = sub('192.168.1.77/24');
    assert.strictEqual(s.network, '192.168.1.0');
    assert.strictEqual(s.broadcast, '192.168.1.255');
    assert.strictEqual(s.netmask, '255.255.255.0');
    assert.strictEqual(s.wildcard, '0.0.0.255');
    assert.strictEqual(s.firstHost, '192.168.1.1');
    assert.strictEqual(s.lastHost, '192.168.1.254');
    assert.strictEqual(s.total, 256n);
    assert.strictEqual(s.usable, 254n);
    assert.strictEqual(s.cidr, '192.168.1.0/24');
  });
  it('computes a /26 that does not fall on an octet boundary', () => {
    const s = sub('192.168.10.77/26');
    assert.strictEqual(s.network, '192.168.10.64');
    assert.strictEqual(s.broadcast, '192.168.10.127');
    assert.strictEqual(s.firstHost, '192.168.10.65');
    assert.strictEqual(s.lastHost, '192.168.10.126');
    assert.strictEqual(s.usable, 62n);
  });
  it('handles /30 with two usable hosts and a broadcast', () => {
    const s = sub('10.0.0.5/30');
    assert.strictEqual(s.network, '10.0.0.4');
    assert.strictEqual(s.broadcast, '10.0.0.7');
    assert.strictEqual(s.firstHost, '10.0.0.5');
    assert.strictEqual(s.lastHost, '10.0.0.6');
    assert.strictEqual(s.usable, 2n);
  });
  it('treats /31 as RFC 3021: both addresses usable, no broadcast', () => {
    const s = sub('10.0.0.5/31');
    assert.strictEqual(s.network, '10.0.0.4');
    assert.strictEqual(s.firstHost, '10.0.0.4');
    assert.strictEqual(s.lastHost, '10.0.0.5');
    assert.strictEqual(s.lastAddress, '10.0.0.5');
    assert.strictEqual(s.broadcast, null);
    assert.strictEqual(s.hasBroadcast, false);
    assert.strictEqual(s.rfc3021, true);
    assert.strictEqual(s.total, 2n);
    assert.strictEqual(s.usable, 2n);
    assert.strictEqual(s.netmask, '255.255.255.254');
  });
  it('treats /32 as one host with no broadcast', () => {
    const s = sub('203.0.113.9/32');
    assert.strictEqual(s.network, '203.0.113.9');
    assert.strictEqual(s.firstHost, '203.0.113.9');
    assert.strictEqual(s.lastHost, '203.0.113.9');
    assert.strictEqual(s.broadcast, null);
    assert.strictEqual(s.singleHost, true);
    assert.strictEqual(s.total, 1n);
    assert.strictEqual(s.usable, 1n);
    assert.strictEqual(s.wildcard, '0.0.0.0');
  });
  it('handles /0 and /1 extremes', () => {
    const z = sub('1.2.3.4/0');
    assert.strictEqual(z.network, '0.0.0.0');
    assert.strictEqual(z.broadcast, '255.255.255.255');
    assert.strictEqual(z.netmask, '0.0.0.0');
    assert.strictEqual(z.total, 4294967296n);
    assert.strictEqual(z.usable, 4294967294n);
    const one = sub('200.0.0.1/1');
    assert.strictEqual(one.network, '128.0.0.0');
    assert.strictEqual(one.broadcast, '255.255.255.255');
  });
  it('matches node:net BlockList membership for random subnets and addresses', () => {
    for (let i = 0; i < 300; i++) {
      const prefix = rnd(33);
      const base = formatIPv4(randBig(32));
      const list = new net.BlockList();
      list.addSubnet(base, prefix, 'ipv4');
      const s = sub(base + '/' + prefix);
      for (let k = 0; k < 40; k++) {
        // Half of the probes are near the subnet so both outcomes are covered.
        const probe = k % 2 ? randBig(32) : (s.networkValue + (randBig(32) % (s.total + 3n))) & 0xffffffffn;
        assert.strictEqual(subnetHasAddress(parseCidr(base + '/' + prefix), 4, probe), list.check(formatIPv4(probe), 'ipv4'),
          base + '/' + prefix + ' vs ' + formatIPv4(probe));
      }
    }
  });
  it('keeps network, last address, size and mask consistent for every prefix', () => {
    for (let prefix = 0; prefix <= 32; prefix++) {
      for (let i = 0; i < 20; i++) {
        const addr = randBig(32);
        const s = describeSubnet(4, addr, prefix);
        assert.strictEqual(s.networkValue & maskFor(4, prefix), s.networkValue);
        assert.strictEqual(s.lastValue - s.networkValue + 1n, s.total);
        assert.strictEqual(s.total, 1n << BigInt(32 - prefix));
        assert.ok(addr >= s.networkValue && addr <= s.lastValue);
        assert.strictEqual(toBinary(s.maskValue, 32).indexOf('01'), -1, 'mask must be contiguous ones');
        assert.strictEqual(toBinary(s.maskValue, 32).split('1').length - 1, prefix);
        assert.strictEqual(s.usable, prefix >= 31 ? s.total : s.total - 2n);
      }
    }
  });
});

describe('IPv6 subnet maths', () => {
  it('computes a /64 and a /48', () => {
    const s = sub('2001:db8:abcd:12:3456:789a:bcde:f012/64');
    assert.strictEqual(s.network, '2001:db8:abcd:12::');
    assert.strictEqual(s.lastAddress, '2001:db8:abcd:12:ffff:ffff:ffff:ffff');
    assert.strictEqual(s.firstHost, '2001:db8:abcd:12::1');
    assert.strictEqual(s.total, 1n << 64n);
    assert.strictEqual(s.usable, (1n << 64n) - 1n);
    assert.strictEqual(s.hasBroadcast, false);
    assert.strictEqual(s.netmask, 'ffff:ffff:ffff:ffff::');
    const t = sub('2001:db8:1::5/48');
    assert.strictEqual(t.network, '2001:db8:1::');
    assert.strictEqual(t.lastAddress, '2001:db8:1:ffff:ffff:ffff:ffff:ffff');
  });
  it('handles prefix lengths 0, 127 and 128', () => {
    const z = sub('2001:db8::1/0');
    assert.strictEqual(z.network, '::');
    assert.strictEqual(z.lastAddress, 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff');
    assert.strictEqual(z.total, 1n << 128n);
    const p2p = sub('2001:db8::7/127');
    assert.strictEqual(p2p.network, '2001:db8::6');
    assert.strictEqual(p2p.firstHost, '2001:db8::6');
    assert.strictEqual(p2p.lastHost, '2001:db8::7');
    assert.strictEqual(p2p.usable, 2n);
    const host = sub('::1/128');
    assert.strictEqual(host.network, '::1');
    assert.strictEqual(host.usable, 1n);
    assert.strictEqual(host.singleHost, true);
  });
  it('matches node:net BlockList for random IPv6 subnets across all prefix lengths', () => {
    for (let i = 0; i < 300; i++) {
      const prefix = rnd(129);
      const base = formatIPv6(randBig(128));
      const list = new net.BlockList();
      list.addSubnet(base, prefix, 'ipv6');
      const parsed = parseCidr(base + '/' + prefix);
      const s = describeSubnet(6, parsed.address, prefix);
      for (let k = 0; k < 30; k++) {
        const probe = k % 2 ? randBig(128) : (s.networkValue + (randBig(128) % (s.total + 3n))) & ((1n << 128n) - 1n);
        assert.strictEqual(subnetHasAddress(parsed, 6, probe), list.check(formatIPv6(probe), 'ipv6'), base + '/' + prefix);
      }
    }
  });
});

describe('Containment', () => {
  it('detects nesting, equality and disjointness', () => {
    const a = parseCidr('10.0.0.0/8');
    assert.strictEqual(subnetContains(a, parseCidr('10.1.2.0/24')), true);
    assert.strictEqual(subnetContains(a, parseCidr('10.0.0.0/8')), true);
    assert.strictEqual(subnetContains(parseCidr('10.1.2.0/24'), a), false);
    assert.strictEqual(subnetContains(a, parseCidr('11.0.0.0/16')), false);
    assert.strictEqual(subnetContains(parseCidr('0.0.0.0/0'), parseCidr('203.0.113.1/32')), true);
    assert.strictEqual(subnetContains(parseCidr('::/0'), parseCidr('10.0.0.0/8')), false, 'families never mix');
    assert.strictEqual(subnetContains(parseCidr('2001:db8::/32'), parseCidr('2001:db8:1::/48')), true);
  });
});

/** Independent reference: scan every route, no sorting tricks. */
function referenceLookup(routes, version, value) {
  let best = null;
  for (const r of routes) {
    if (r.version !== version) continue;
    const shift = BigInt((version === 4 ? 32 : 128) - r.prefix);
    if ((value >> shift) !== (r.network >> shift)) continue;
    if (!best) { best = r; continue; }
    if (r.prefix > best.prefix) best = r;
    else if (r.prefix === best.prefix) {
      if (r.metric < best.metric) best = r;
      // equal metric: the earlier entry (already best) stays
    }
  }
  return best;
}

describe('Routing table parsing', () => {
  it('skips comments and blanks, normalises host bits and reports bad lines', () => {
    const { routes, errors } = parseRoutingTable('# header\n\n10.1.2.3/8 gw1 7\n2001:DB8::1/32 gw2\nbogus/8 x\n10.0.0.0/8 gw3 -1\n');
    assert.strictEqual(routes.length, 2);
    assert.strictEqual(routes[0].cidr, '10.0.0.0/8');
    assert.strictEqual(routes[0].metric, 7);
    assert.strictEqual(routes[1].cidr, '2001:db8::/32');
    assert.strictEqual(routes[1].metric, 0);
    assert.deepStrictEqual(errors.map(e => e.line), [5, 6]);
  });
});

describe('Longest-prefix match', () => {
  const table = parseRoutingTable([
    '0.0.0.0/0 default 100',
    '10.0.0.0/8 a',
    '10.1.0.0/16 b',
    '10.1.2.0/24 c1 10',
    '10.1.2.0/24 c2 5',
    '10.1.2.0/24 c3 5',
    '10.1.2.77/32 host',
    '192.168.0.0/16 lan',
    '::/0 v6default',
    '2001:db8::/32 d',
    '2001:db8:1::/48 e'
  ].join('\n')).routes;
  const pick = text => {
    const a = parseAddress(text);
    const r = lookupRoute(table, a.version, a.value).route;
    return r ? r.nextHop : null;
  };
  it('prefers the longest prefix', () => {
    assert.strictEqual(pick('10.200.1.1'), 'a');
    assert.strictEqual(pick('10.1.9.9'), 'b');
    assert.strictEqual(pick('10.1.2.77'), 'host');
    assert.strictEqual(pick('192.168.5.5'), 'lan');
  });
  it('falls back to the default route 0.0.0.0/0', () => {
    assert.strictEqual(pick('8.8.8.8'), 'default');
    assert.strictEqual(pick('0.0.0.0'), 'default');
    assert.strictEqual(pick('255.255.255.255'), 'default');
  });
  it('breaks equal prefix length ties by lower metric, then by insertion order', () => {
    // c2 and c3 share metric 5, c1 has 10: c2 (earlier) wins.
    assert.strictEqual(pick('10.1.2.200'), 'c2');
    const flipped = parseRoutingTable('10.0.0.0/8 first\n10.0.0.0/8 second\n10.9.9.9/8 third').routes;
    assert.strictEqual(lookupRoute(flipped, 4, 0x0a010101n).route.nextHop, 'first');
    const metric = parseRoutingTable('10.0.0.0/8 slow 9\n10.0.0.0/8 fast 1').routes;
    assert.strictEqual(lookupRoute(metric, 4, 0x0a010101n).route.nextHop, 'fast');
  });
  it('a lower metric never beats a longer prefix', () => {
    const t = parseRoutingTable('10.0.0.0/8 cheap 0\n10.1.0.0/16 dear 999').routes;
    assert.strictEqual(lookupRoute(t, 4, 0x0a010203n).route.nextHop, 'dear');
  });
  it('keeps IPv4 and IPv6 tables separate and reports no match without a default', () => {
    assert.strictEqual(pick('2001:db8:1::99'), 'e');
    assert.strictEqual(pick('2001:db8:2::99'), 'd');
    assert.strictEqual(pick('fe80::1'), 'v6default');
    const only4 = parseRoutingTable('0.0.0.0/0 x').routes;
    assert.strictEqual(lookupRoute(only4, 6, 1n).route, null);
    assert.strictEqual(lookupRoute([], 4, 1n).route, null);
  });
  it('lists every matching route best first', () => {
    const a = parseAddress('10.1.2.77');
    const names = lookupRoute(table, 4, a.value).candidates.map(r => r.nextHop);
    assert.deepStrictEqual(names, ['host', 'c2', 'c3', 'c1', 'b', 'a', 'default']);
  });
  it('agrees with a brute-force reference over random tables and addresses', () => {
    for (let round = 0; round < 200; round++) {
      const lines = [];
      const count = 1 + rnd(30);
      for (let i = 0; i < count; i++) {
        const v6 = rnd(3) === 0;
        // Few distinct prefixes so ties and nesting are frequent.
        const prefix = v6 ? [0, 16, 32, 48, 64, 128][rnd(6)] : [0, 8, 8, 16, 24, 24, 31, 32][rnd(8)];
        const seed = v6 ? (BigInt(0x2001 + rnd(2)) << 112n) | (BigInt(rnd(3)) << 96n) : (BigInt(10 + rnd(2)) << 24n) | (BigInt(rnd(3)) << 16n) | (BigInt(rnd(3)) << 8n) | BigInt(rnd(4));
        lines.push((v6 ? formatIPv6(seed) : formatIPv4(seed)) + '/' + prefix + ' hop' + i + ' ' + rnd(4));
      }
      const { routes } = parseRoutingTable(lines.join('\n'));
      assert.strictEqual(routes.length, count);
      for (let k = 0; k < 40; k++) {
        const v6 = rnd(3) === 0;
        const probe = v6
          ? (BigInt(0x2001 + rnd(2)) << 112n) | (BigInt(rnd(4)) << 96n) | randBig(32)
          : (BigInt(10 + rnd(3)) << 24n) | (BigInt(rnd(4)) << 16n) | (BigInt(rnd(4)) << 8n) | BigInt(rnd(5));
        const version = v6 ? 6 : 4;
        const got = lookupRoute(routes, version, probe).route;
        const want = referenceLookup(routes, version, probe);
        assert.strictEqual(got && got.order, want && want.order, lines.join(' | ') + ' @ ' + formatAddress(version, probe));
      }
    }
  });
});

describe('Binary view helper', () => {
  it('pads to the full width', () => {
    assert.strictEqual(toBinary(0n, 32), '0'.repeat(32));
    assert.strictEqual(toBinary(0xc0a80101n, 32), '11000000101010000000000100000001');
    assert.strictEqual(toBinary(1n, 128).length, 128);
    assert.strictEqual(formatAddress(4, 0x7f000001n), '127.0.0.1');
  });
});
