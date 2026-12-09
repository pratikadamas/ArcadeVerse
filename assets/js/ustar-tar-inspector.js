/**
 * Pure-JS TAR Archive Header & Octal Checksum Builder/Inspector (#2709)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UstarTarInspector = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function writeStr(buf, offset, str, len) {
    for (let i = 0; i < Math.min(str.length, len); i++) {
      buf[offset + i] = str.charCodeAt(i) & 0x7f;
    }
  }

  function writeOctal(buf, offset, num, width) {
    const oct = num.toString(8).padStart(width - 1, '0');
    writeStr(buf, offset, oct, width - 1);
    buf[offset + width - 1] = 0;
  }

  function buildUstarHeader(name, sizeBytes) {
    const hdr = new Uint8Array(512);
    writeStr(hdr, 0, name, 100);
    writeOctal(hdr, 100, 0o644, 8);
    writeOctal(hdr, 108, 0, 8);
    writeOctal(hdr, 116, 0, 8);
    writeOctal(hdr, 124, sizeBytes, 12);
    writeOctal(hdr, 136, Math.floor(Date.now() / 1000), 12);
    for (let i = 148; i < 156; i++) hdr[i] = 32; // spaces for checksum calc
    hdr[156] = '0'.charCodeAt(0);
    writeStr(hdr, 257, 'ustar', 6);
    writeStr(hdr, 263, '00', 2);

    let sum = 0;
    for (let i = 0; i < 512; i++) sum += hdr[i];
    writeOctal(hdr, 148, sum, 7);
    hdr[155] = 32;
    return hdr;
  }

  function buildTarArchive(files) {
    const blocks = [];
    for (const f of files) {
      const data = typeof f.content === 'string' ? new TextEncoder().encode(f.content) : f.content;
      blocks.push(buildUstarHeader(f.name, data.length));
      const paddedLen = Math.ceil(data.length / 512) * 512;
      const padded = new Uint8Array(paddedLen);
      padded.set(data);
      blocks.push(padded);
    }
    blocks.push(new Uint8Array(1024)); // 2 zero blocks EOF
    const total = blocks.reduce((acc, b) => acc + b.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    for (const b of blocks) { out.set(b, pos); pos += b.length; }
    return out;
  }

  function verifyHeaderChecksum(hdr) {
    const stored = parseInt(String.fromCharCode(...hdr.slice(148, 155)).replace(/\0/g, '').trim(), 8);
    let calc = 0;
    for (let i = 0; i < 512; i++) calc += (i >= 148 && i < 156) ? 32 : hdr[i];
    return stored === calc;
  }

  function mountTarInspector(container) {
    if (typeof document === 'undefined' || !container) return null;
    const tar = buildTarArchive([{ name: 'hello.txt', content: 'ArcadeVerse' }]);
    container.innerHTML = `<div class="uti-lab"><h2>USTAR .tar Header Inspector</h2><p>Archive size: ${tar.length} bytes | Checksum valid: ${verifyHeaderChecksum(tar.slice(0, 512))}</p></div>`;
    return { tar };
  }

  return { buildUstarHeader, buildTarArchive, verifyHeaderChecksum, mountTarInspector };
}));
