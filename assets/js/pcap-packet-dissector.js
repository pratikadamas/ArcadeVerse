(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePcapPacketDissector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parsePcapGlobalHeader(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length < 24) {
      return { ok: false, error: 'Truncated PCAP global header (< 24 bytes)' };
    }
    var view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var magicBE = view.getUint32(0, false);
    var magicLE = view.getUint32(0, true);
    var littleEndian = false;
    var nanosecond = false;

    if (magicLE === 0xa1b2c3d4) {
      littleEndian = true;
    } else if (magicBE === 0xa1b2c3d4) {
      littleEndian = false;
    } else if (magicLE === 0xa1b23c4d) {
      littleEndian = true;
      nanosecond = true;
    } else if (magicBE === 0xa1b23c4d) {
      littleEndian = false;
      nanosecond = true;
    } else {
      return { ok: false, error: 'Invalid PCAP magic number' };
    }

    return {
      ok: true,
      littleEndian: littleEndian,
      nanosecond: nanosecond,
      versionMajor: view.getUint16(4, littleEndian),
      versionMinor: view.getUint16(6, littleEndian),
      snaplen: view.getUint32(16, littleEndian),
      linkType: view.getUint32(20, littleEndian)
    };
  }

  function computeIpv4Checksum(headerBytes) {
    var sum = 0;
    for (var i = 0; i + 1 < headerBytes.length; i += 2) {
      if (i === 10) continue; // skip checksum field
      sum += (headerBytes[i] << 8) | headerBytes[i + 1];
    }
    if (headerBytes.length % 2 === 1) {
      sum += headerBytes[headerBytes.length - 1] << 8;
    }
    while (sum > 0xffff) {
      sum = (sum & 0xffff) + (sum >>> 16);
    }
    return (~sum) & 0xffff;
  }

  function formatMac(bytes, offset) {
    var parts = [];
    for (var i = 0; i < 6; i++) {
      parts.push(bytes[offset + i].toString(16).padStart(2, '0'));
    }
    return parts.join(':');
  }

  function formatIp(bytes, offset) {
    return bytes[offset] + '.' + bytes[offset + 1] + '.' + bytes[offset + 2] + '.' + bytes[offset + 3];
  }

  function unpackTcpFlags(flagByte) {
    return {
      FIN: Boolean(flagByte & 0x01),
      SYN: Boolean(flagByte & 0x02),
      RST: Boolean(flagByte & 0x04),
      PSH: Boolean(flagByte & 0x08),
      ACK: Boolean(flagByte & 0x10),
      URG: Boolean(flagByte & 0x20)
    };
  }

  function dissectEthernetIpv4Tcp(packetBytes) {
    var b = packetBytes instanceof Uint8Array ? packetBytes : new Uint8Array(packetBytes);
    if (b.length < 14) {
      return { ok: false, error: 'Truncated Ethernet II header (< 14 bytes)' };
    }
    var view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var etherType = view.getUint16(12, false);
    var eth = {
      dstMac: formatMac(b, 0),
      srcMac: formatMac(b, 6),
      etherType: etherType
    };

    if (etherType !== 0x0800) {
      return { ok: true, ethernet: eth, ipv4: null, transport: null };
    }

    if (b.length < 34) {
      return { ok: false, error: 'Truncated IPv4 header (< 20 bytes)' };
    }

    var ihl = (b[14] & 0x0f) * 4;
    if (ihl < 20 || 14 + ihl > b.length) {
      return { ok: false, error: 'Invalid or truncated IPv4 IHL' };
    }

    var ipHeader = b.subarray(14, 14 + ihl);
    var expectedChecksum = computeIpv4Checksum(ipHeader);
    var actualChecksum = view.getUint16(14 + 10, false);
    var protocol = b[14 + 9];

    var ipv4 = {
      version: b[14] >> 4,
      ihl: ihl,
      totalLength: view.getUint16(14 + 2, false),
      ttl: b[14 + 8],
      protocol: protocol,
      checksum: actualChecksum,
      expectedChecksum: expectedChecksum,
      checksumValid: actualChecksum === expectedChecksum,
      srcIp: formatIp(b, 14 + 12),
      dstIp: formatIp(b, 14 + 16)
    };

    var tOff = 14 + ihl;
    var transport = null;

    if (protocol === 6) {
      if (tOff + 20 > b.length) {
        return { ok: false, error: 'Truncated TCP header (< 20 bytes)' };
      }
      transport = {
        type: 'TCP',
        srcPort: view.getUint16(tOff, false),
        dstPort: view.getUint16(tOff + 2, false),
        seq: view.getUint32(tOff + 4, false),
        ack: view.getUint32(tOff + 8, false),
        flags: unpackTcpFlags(b[tOff + 13])
      };
    } else if (protocol === 17) {
      if (tOff + 8 > b.length) {
        return { ok: false, error: 'Truncated UDP header (< 8 bytes)' };
      }
      transport = {
        type: 'UDP',
        srcPort: view.getUint16(tOff, false),
        dstPort: view.getUint16(tOff + 2, false),
        length: view.getUint16(tOff + 4, false)
      };
    }

    return {
      ok: true,
      ethernet: eth,
      ipv4: ipv4,
      transport: transport
    };
  }

  function createSamplePacket() {
    var pkt = new Uint8Array(54);
    // Ethernet
    pkt.set([0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x08, 0x00], 0);
    // IPv4 (20 bytes)
    pkt.set([0x45, 0x00, 0x00, 0x28, 0x12, 0x34, 0x40, 0x00, 0x40, 0x06, 0x00, 0x00, 192, 168, 1, 10, 93, 184, 216, 34], 14);
    var csum = computeIpv4Checksum(pkt.subarray(14, 34));
    pkt[24] = (csum >> 8) & 0xff;
    pkt[25] = csum & 0xff;
    // TCP SYN+ACK
    pkt.set([0x01, 0xbb, 0xc0, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x02, 0x50, 0x12, 0xfa, 0xf0, 0x00, 0x00, 0x00, 0x00], 34);
    return pkt;
  }

  var modalEl = null;

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'pcap-modal is-open';
    modalEl.innerHTML =
      '<div class="pcap-dialog" role="dialog" aria-modal="true" aria-label="PCAP Packet Dissector">' +
      '  <div class="pcap-header">' +
      '    <h2>PCAP Ethernet / IPv4 / TCP Flag Dissector</h2>' +
      '    <button type="button" class="pcap-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="pcap-body">' +
      '    <pre id="pcap-tree"></pre>' +
      '    <pre id="pcap-hex"></pre>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(modalEl);

    var sample = createSamplePacket();
    var parsed = dissectEthernetIpv4Tcp(sample);
    modalEl.querySelector('#pcap-tree').textContent = JSON.stringify(parsed, null, 2);
    modalEl.querySelector('#pcap-hex').textContent = Array.from(sample)
      .map(function (b) { return b.toString(16).padStart(2, '0'); })
      .join(' ');
    modalEl.querySelector('.pcap-close').addEventListener('click', closeModal);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    parsePcapGlobalHeader: parsePcapGlobalHeader,
    computeIpv4Checksum: computeIpv4Checksum,
    unpackTcpFlags: unpackTcpFlags,
    dissectEthernetIpv4Tcp: dissectEthernetIpv4Tcp,
    createSamplePacket: createSamplePacket,
    openModal: openModal,
    closeModal: closeModal
  };
});
