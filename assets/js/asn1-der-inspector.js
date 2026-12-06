/**
 * Pure-JS ASN.1 DER / X.509 Certificate Field Tree & OID Inspector
 * Pure Vanilla JS + CSS3 DER Tag-Length-Value recursive parser & OID decoder.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ASN1DERInspector = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function decodeOID(bytes) {
    if (!bytes || bytes.length === 0) throw new Error('Empty OID');
    const first = bytes[0];
    const parts = [Math.floor(first / 40), first % 40];
    let val = 0;
    for (let i = 1; i < bytes.length; i++) {
      val = (val << 7) | (bytes[i] & 0x7f);
      if ((bytes[i] & 0x80) === 0) {
        parts.push(val);
        val = 0;
      }
    }
    return parts.join('.');
  }

  function parseDER(bytes, offset) {
    const start = offset || 0;
    if (start >= bytes.length) throw new Error('Truncated DER: missing tag');
    const tag = bytes[start];
    const isConstructed = (tag & 0x20) !== 0;

    if (start + 1 >= bytes.length) throw new Error('Truncated DER: missing length');
    let lenByte = bytes[start + 1];
    let headerLen = 2;
    let valueLen = lenByte;

    if ((lenByte & 0x80) !== 0) {
      const numOctets = lenByte & 0x7f;
      if (numOctets === 0 || start + 2 + numOctets > bytes.length) {
        throw new Error('Truncated DER: invalid multi-byte length');
      }
      valueLen = 0;
      for (let i = 0; i < numOctets; i++) {
        valueLen = (valueLen << 8) | bytes[start + 2 + i];
      }
      headerLen = 2 + numOctets;
    }

    const valueStart = start + headerLen;
    const valueEnd = valueStart + valueLen;
    if (valueEnd > bytes.length) {
      throw new Error('Truncated DER: value exceeds buffer');
    }

    const value = bytes.slice(valueStart, valueEnd);
    const children = [];
    if (isConstructed) {
      let cursor = valueStart;
      while (cursor < valueEnd) {
        const child = parseDER(bytes, cursor);
        children.push(child);
        cursor = child.end;
      }
    }

    return {
      tag: tag,
      start: start,
      end: valueEnd,
      length: valueLen,
      oid: tag === 0x06 ? decodeOID(value) : null,
      children: children
    };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'asn1-lab-shell';

    const header = document.createElement('div');
    header.className = 'asn1-lab-header';
    header.innerHTML = '<h2>ASN.1 DER &amp; OID Inspector</h2><p>Tag-Length-Value Recursive Parser</p>';

    const output = document.createElement('pre');
    output.className = 'asn1-lab-output';

    const sample = new Uint8Array([0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b]);
    const parsed = parseDER(sample, 0);
    output.textContent = 'Tag: 0x06 | Length: ' + parsed.length + ' | OID: ' + parsed.oid;

    root.appendChild(header);
    root.appendChild(output);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    decodeOID: decodeOID,
    parseDER: parseDER,
    initUI: initUI
  };
}));
