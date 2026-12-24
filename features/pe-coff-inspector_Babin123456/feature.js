(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePeCoffInspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DIRECTORY_NAMES = [
    'Export table', 'Import table', 'Resource table', 'Exception table',
    'Certificate table', 'Base relocation table', 'Debug directory',
    'Architecture data', 'Global pointer', 'TLS table', 'Load config table',
    'Bound import table', 'Import address table', 'Delay import descriptor',
    'CLR runtime header', 'Reserved'
  ];
  const MACHINE_NAMES = {
    0x014c: 'x86',
    0x01c0: 'ARM',
    0x01c4: 'ARMv7',
    0x8664: 'x64',
    0xaa64: 'ARM64'
  };
  const CHARACTERISTIC_FLAGS = [
    [0x0001, 'Relocations stripped'],
    [0x0002, 'Executable image'],
    [0x0004, 'Line numbers stripped'],
    [0x0008, 'Local symbols stripped'],
    [0x0020, 'Large address aware'],
    [0x0100, '32-bit machine'],
    [0x0200, 'Debug information stripped'],
    [0x2000, 'DLL'],
    [0x4000, 'Uniprocessor only']
  ];

  function asBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) {
      return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    throw new TypeError('Expected an ArrayBuffer or byte array');
  }

  function ensureRange(offset, length, limit, label) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
        offset < 0 || length < 0 || offset > limit || length > limit - offset) {
      throw new Error('Truncated ' + label);
    }
  }

  function readAscii(bytes, offset, length) {
    let value = '';
    for (let i = 0; i < length && bytes[offset + i] !== 0; i++) {
      value += String.fromCharCode(bytes[offset + i]);
    }
    return value;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function parsePE(input) {
    const bytes = asBytes(input);
    ensureRange(0, 64, bytes.length, 'DOS header');
    if (bytes[0] !== 0x4d || bytes[1] !== 0x5a) throw new Error('Invalid MZ magic');

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const peOffset = view.getUint32(0x3c, true);
    ensureRange(peOffset, 4 + 20, bytes.length, 'PE/COFF header');
    if (bytes[peOffset] !== 0x50 || bytes[peOffset + 1] !== 0x45 ||
        bytes[peOffset + 2] !== 0 || bytes[peOffset + 3] !== 0) {
      throw new Error('Invalid PE signature');
    }

    const coffOffset = peOffset + 4;
    const machine = view.getUint16(coffOffset, true);
    const sectionCount = view.getUint16(coffOffset + 2, true);
    const timestamp = view.getUint32(coffOffset + 4, true);
    const optionalSize = view.getUint16(coffOffset + 16, true);
    const characteristics = view.getUint16(coffOffset + 18, true);
    const optionalOffset = coffOffset + 20;
    ensureRange(optionalOffset, optionalSize, bytes.length, 'optional header');
    if (optionalSize < 2) throw new Error('Missing optional header magic');

    const magic = view.getUint16(optionalOffset, true);
    if (magic !== 0x10b && magic !== 0x20b) throw new Error('Unsupported optional header magic');
    const directoryCountOffset = magic === 0x10b ? 92 : 108;
    const directoryOffset = magic === 0x10b ? 96 : 112;
    ensureRange(0, directoryCountOffset + 4, optionalSize, 'optional header fields');
    const imageBase = magic === 0x10b
      ? BigInt(view.getUint32(optionalOffset + 28, true))
      : view.getBigUint64(optionalOffset + 24, true);
    const sectionAlignment = view.getUint32(optionalOffset + 32, true);
    const fileAlignment = view.getUint32(optionalOffset + 36, true);
    const sizeOfImage = view.getUint32(optionalOffset + 56, true);
    const sizeOfHeaders = view.getUint32(optionalOffset + 60, true);
    const declaredDirectoryCount = view.getUint32(optionalOffset + directoryCountOffset, true);
    const availableDirectoryCount = Math.floor((optionalSize - directoryOffset) / 8);
    const directoryCount = Math.min(declaredDirectoryCount, availableDirectoryCount, DIRECTORY_NAMES.length);
    const directories = [];

    for (let i = 0; i < directoryCount; i++) {
      const offset = optionalOffset + directoryOffset + i * 8;
      directories.push({
        index: i,
        name: DIRECTORY_NAMES[i],
        virtualAddress: view.getUint32(offset, true),
        size: view.getUint32(offset + 4, true)
      });
    }

    const sectionTableOffset = optionalOffset + optionalSize;
    ensureRange(sectionTableOffset, sectionCount * 40, bytes.length, 'section table');
    const sections = [];
    for (let i = 0; i < sectionCount; i++) {
      const offset = sectionTableOffset + i * 40;
      sections.push({
        name: readAscii(bytes, offset, 8),
        virtualSize: view.getUint32(offset + 8, true),
        virtualAddress: view.getUint32(offset + 12, true),
        sizeOfRawData: view.getUint32(offset + 16, true),
        pointerToRawData: view.getUint32(offset + 20, true),
        characteristics: view.getUint32(offset + 36, true)
      });
    }

    return {
      format: magic === 0x10b ? 'PE32' : 'PE32+',
      magic,
      peOffset,
      machine,
      machineName: MACHINE_NAMES[machine] || 'Unknown',
      sectionCount,
      timestamp,
      optionalSize,
      imageBase,
      sectionAlignment,
      fileAlignment,
      sizeOfImage,
      sizeOfHeaders,
      declaredDirectoryCount,
      directories,
      characteristics,
      characteristicFlags: CHARACTERISTIC_FLAGS
        .filter(([flag]) => (characteristics & flag) !== 0)
        .map(([, name]) => name),
      sections,
      fileSize: bytes.length
    };
  }

  function resolveRva(parsed, rva) {
    const address = Number(rva);
    if (!parsed || !Number.isSafeInteger(address) || address < 0 || address > 0xffffffff) return null;
    if (address < parsed.sizeOfHeaders) {
      return address < parsed.fileSize ? { offset: address, section: 'Headers' } : null;
    }

    for (const section of parsed.sections) {
      const extent = Math.max(section.virtualSize, section.sizeOfRawData);
      const delta = address - section.virtualAddress;
      if (delta < 0 || delta >= extent) continue;
      if (delta >= section.sizeOfRawData) return null;
      const offset = section.pointerToRawData + delta;
      return offset < parsed.fileSize ? { offset, section: section.name } : null;
    }
    return null;
  }

  function makeSamplePE() {
    const optionalSize = 224;
    const sectionTable = 0x98 + optionalSize;
    const rawOffset = 0x200;
    const bytes = new Uint8Array(rawOffset + 0x200);
    const view = new DataView(bytes.buffer);
    bytes[0] = 0x4d;
    bytes[1] = 0x5a;
    view.setUint32(0x3c, 0x80, true);
    bytes.set([0x50, 0x45, 0, 0], 0x80);
    view.setUint16(0x84, 0x14c, true);
    view.setUint16(0x86, 1, true);
    view.setUint16(0x94, optionalSize, true);
    view.setUint16(0x96, 0x0102, true);
    view.setUint16(0x98, 0x10b, true);
    view.setUint32(0x98 + 28, 0x400000, true);
    view.setUint32(0x98 + 32, 0x1000, true);
    view.setUint32(0x98 + 36, 0x200, true);
    view.setUint32(0x98 + 56, 0x2000, true);
    view.setUint32(0x98 + 60, rawOffset, true);
    view.setUint32(0x98 + 92, 16, true);
    view.setUint32(0x98 + 96, 0x1000, true);
    view.setUint32(0x98 + 100, 0x40, true);
    bytes.set([0x2e, 0x74, 0x65, 0x78, 0x74], sectionTable);
    view.setUint32(sectionTable + 8, 0x180, true);
    view.setUint32(sectionTable + 12, 0x1000, true);
    view.setUint32(sectionTable + 16, 0x200, true);
    view.setUint32(sectionTable + 20, rawOffset, true);
    view.setUint32(sectionTable + 36, 0x60000020, true);
    bytes.set([0xc3, 0x90, 0x90, 0x90], rawOffset);
    return bytes;
  }

  function initWorkbench(container) {
    if (!container || typeof document === 'undefined') return null;
    const shell = document.createElement('section');
    shell.className = 'pci-shell';
    shell.innerHTML = [
      '<header class="pci-header"><div><h2>PE / COFF Inspector</h2>',
      '<p>Inspect headers, sections, data directories, and RVA mappings locally.</p></div>',
      '<button type="button" class="pci-sample">Load sample</button></header>',
      '<label class="pci-upload">Choose a PE file<input class="pci-file" type="file" accept=".exe,.dll,.sys,.bin"></label>',
      '<label class="pci-hex-label">Or paste hexadecimal bytes<textarea class="pci-hex" rows="4" spellcheck="false" aria-label="Hexadecimal file bytes"></textarea></label>',
      '<button type="button" class="pci-parse">Inspect bytes</button>',
      '<p class="pci-status" role="status" aria-live="polite">Choose a file or load the sample.</p>',
      '<div class="pci-results" aria-live="polite"></div>'
    ].join('');
    container.replaceChildren(shell);
    const fileInput = shell.querySelector('.pci-file');
    const hexInput = shell.querySelector('.pci-hex');
    const status = shell.querySelector('.pci-status');
    const results = shell.querySelector('.pci-results');
    let parsed = null;

    function render() {
      if (!parsed) return;
      const flags = parsed.characteristicFlags.length
        ? parsed.characteristicFlags.map((flag) => '<li>' + flag + '</li>').join('')
        : '<li>None set</li>';
      const directories = parsed.directories.map((entry) =>
        '<tr><td>' + entry.name + '</td><td>0x' + entry.virtualAddress.toString(16).padStart(8, '0') +
        '</td><td>' + entry.size + '</td></tr>').join('');
      const sections = parsed.sections.map((section) =>
        '<tr><td>' + escapeHtml(section.name) + '</td><td>0x' + section.virtualAddress.toString(16) +
        '</td><td>' + section.virtualSize + '</td><td>0x' +
        section.pointerToRawData.toString(16) + '</td><td>' + section.sizeOfRawData + '</td></tr>').join('');
      results.innerHTML = [
        '<div class="pci-summary"><span>' + parsed.format + '</span><span>' +
        parsed.machineName + ' (0x' + parsed.machine.toString(16) + ')</span><span>' +
        parsed.sectionCount + ' sections</span><span>' + parsed.fileSize + ' bytes</span></div>',
        '<h3>COFF characteristics</h3><ul class="pci-flags">' + flags + '</ul>',
        '<h3>Optional header</h3><p>Image base: 0x' + parsed.imageBase.toString(16) +
        ' · Section alignment: ' + parsed.sectionAlignment + ' · File alignment: ' +
        parsed.fileAlignment + ' · Image size: ' + parsed.sizeOfImage + '</p>',
        '<h3>Data directories</h3><div class="pci-table-wrap"><table><thead><tr><th>Name</th><th>RVA</th><th>Size</th></tr></thead><tbody>' +
        directories + '</tbody></table></div>',
        '<h3>Sections</h3><div class="pci-table-wrap"><table><thead><tr><th>Name</th><th>Virtual address</th><th>Virtual size</th><th>Raw offset</th><th>Raw size</th></tr></thead><tbody>' +
        sections + '</tbody></table></div>',
        '<form class="pci-rva-form"><label>Resolve RVA <input class="pci-rva" inputmode="text" placeholder="0x1000" required></label><button type="submit">Resolve</button><output class="pci-rva-result"></output></form>'
      ].join('');
      results.querySelector('.pci-rva-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const raw = results.querySelector('.pci-rva').value.trim();
        if (!/^(?:0x)?[0-9a-f]+$/i.test(raw)) {
          results.querySelector('.pci-rva-result').textContent = 'Enter a hexadecimal RVA.';
          return;
        }
        const value = Number(/^0x/i.test(raw) ? raw : '0x' + raw);
        const resolved = resolveRva(parsed, value);
        results.querySelector('.pci-rva-result').textContent = resolved
          ? 'File offset 0x' + resolved.offset.toString(16) + ' (' + resolved.section + ')'
          : 'RVA is not backed by file data.';
      });
    }

    function inspect(bytes) {
      try {
        parsed = parsePE(bytes);
        status.textContent = 'PE headers parsed successfully.';
        render();
      } catch (error) {
        parsed = null;
        results.replaceChildren();
        status.textContent = error.message;
      }
    }

    shell.querySelector('.pci-sample').addEventListener('click', () => {
      hexInput.value = '';
      inspect(makeSamplePE());
    });
    shell.querySelector('.pci-parse').addEventListener('click', () => {
      const values = hexInput.value.match(/[0-9a-f]{2}/gi) || [];
      if (!values.length || hexInput.value.replace(/(?:0x)?[0-9a-f]{2}[\s,;:]*/gi, '').trim()) {
        status.textContent = 'Enter a valid sequence of hexadecimal byte pairs.';
        return;
      }
      inspect(Uint8Array.from(values, (value) => parseInt(value, 16)));
    });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      file.arrayBuffer().then((buffer) => inspect(buffer), (error) => {
        status.textContent = 'Could not read the selected file: ' + error.message;
      });
    });

    return {
      inspect,
      getParsed: () => parsed,
      destroy() {
        container.replaceChildren();
        parsed = null;
      }
    };
  }

  return { parsePE, resolveRva, makeSamplePE, initWorkbench };
});
