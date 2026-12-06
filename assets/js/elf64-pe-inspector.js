/**
 * Pure-JS ELF64 / PE Header Binary Section & Symbol Table Inspector
 * Pure Vanilla JS + CSS3 DataView parser for ELF64 & PE32+ headers.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ELF64PEInspector = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseELF64Header(bytes) {
    if (bytes.length < 64) throw new Error('Truncated ELF64 header');
    if (bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46) {
      throw new Error('Invalid ELF magic');
    }
    const le = bytes[5] === 1;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      format: 'ELF64',
      endian: le ? 'little' : 'big',
      type: view.getUint16(16, le),
      machine: view.getUint16(18, le),
      entryPoint: Number(view.getBigUint64(24, le)),
      shoff: Number(view.getBigUint64(40, le)),
      shnum: view.getUint16(60, le)
    };
  }

  function parsePEHeader(bytes) {
    if (bytes.length < 64) throw new Error('Truncated DOS header');
    if (bytes[0] !== 0x4d || bytes[1] !== 0x5a) throw new Error('Invalid MZ magic');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const peOff = view.getUint32(60, true);
    if (peOff + 24 > bytes.length) throw new Error('Truncated PE header');
    if (bytes[peOff] !== 0x50 || bytes[peOff + 1] !== 0x45 || bytes[peOff + 2] !== 0 || bytes[peOff + 3] !== 0) {
      throw new Error('Invalid PE signature');
    }
    return {
      format: 'PE',
      machine: view.getUint16(peOff + 4, true),
      numSections: view.getUint16(peOff + 6, true),
      optHeaderSize: view.getUint16(peOff + 20, true)
    };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'elf-lab-shell';
    root.innerHTML = '<h2>ELF64 &amp; PE Header Inspector</h2><p>Binary Section &amp; Entry-Point Parser</p>';
    const pre = document.createElement('pre');
    pre.className = 'elf-lab-output';
    pre.textContent = 'Ready to inspect ELF64 or PE32+ binary headers.';
    root.appendChild(pre);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    parseELF64Header: parseELF64Header,
    parsePEHeader: parsePEHeader,
    initUI: initUI
  };
}));
