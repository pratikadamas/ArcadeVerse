/* ============================================================================
 * ArcadeVerse — Pure-JS Mach-O 64-bit Header, Load Commands & Segment Dissector
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMachoLoadInspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function parseMachO(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 32) {
      throw new Error('Buffer too small for Mach-O 64-bit header');
    }
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magicLE = dv.getUint32(0, true);
    const magicBE = dv.getUint32(0, false);

    let littleEndian = true;
    let is64 = false;
    if (magicLE === 0xfeedfacf) {
      littleEndian = true;
      is64 = true;
    } else if (magicBE === 0xfeedfacf) {
      littleEndian = false;
      is64 = true;
    } else if (magicBE === 0xcafebabe) {
      return { format: 'FAT_UNIVERSAL', nfatArch: dv.getUint32(4, false), commands: [] };
    } else {
      throw new Error('Invalid Mach-O magic');
    }

    const cputype = dv.getInt32(4, littleEndian);
    const filetype = dv.getUint32(12, littleEndian);
    const ncmds = dv.getUint32(16, littleEndian);
    const sizeofcmds = dv.getUint32(20, littleEndian);

    let off = is64 ? 32 : 28;
    const endCmds = Math.min(bytes.length, off + sizeofcmds);
    const commands = [];

    for (let i = 0; i < ncmds && off + 8 <= endCmds; i++) {
      const cmd = dv.getUint32(off, littleEndian);
      const cmdsize = dv.getUint32(off + 4, littleEndian);
      if (cmdsize < 8 || off + cmdsize > endCmds) {
        throw new Error('Truncated or invalid Mach-O load command size');
      }
      let segname = '';
      if (cmd === 0x19 && cmdsize >= 24) { // LC_SEGMENT_64
        for (let k = 0; k < 16; k++) {
          const ch = bytes[off + 8 + k];
          if (ch === 0) break;
          segname += String.fromCharCode(ch);
        }
      }
      commands.push({ cmd, cmdsize, segname: segname || null });
      off += cmdsize;
    }

    return { format: 'MACH_O_64', littleEndian, cputype, filetype, ncmds, commands };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeMachoLoadInspector: container not found');
    el.classList.add('av-macho-lab');
    el.innerHTML = `<pre class="av-macho-output">Mach-O 64-bit Header &amp; Load Commands Dissector Ready</pre>`;
    return { parseMachO };
  }

  return { parseMachO, mount };
});
