/**
 * Pure-JS MIDI Standard File (SMF) Track Chunk & Delta-Time VLQ Inspector (#2705)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MidiSmfInspector = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function decodeVLQ(bytes, offset = 0) {
    let value = 0;
    let i = offset;
    while (i < bytes.length) {
      const b = bytes[i++];
      value = (value << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return { value, nextOffset: i };
  }

  function parseTrackEvents(trackBytes) {
    const events = [];
    let pos = 0;
    let runningStatus = 0;
    while (pos < trackBytes.length) {
      const { value: delta, nextOffset } = decodeVLQ(trackBytes, pos);
      pos = nextOffset;
      if (pos >= trackBytes.length) break;
      let status = trackBytes[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }
      if (status === 0xff) {
        const metaType = trackBytes[pos++];
        const lenRes = decodeVLQ(trackBytes, pos);
        pos = lenRes.nextOffset + lenRes.value;
        events.push({ delta, status, metaType });
      } else {
        const type = status & 0xf0;
        const dataLen = type === 0xc0 || type === 0xd0 ? 1 : 2;
        const data = Array.from(trackBytes.slice(pos, pos + dataLen));
        pos += dataLen;
        events.push({ delta, status, data });
      }
    }
    return events;
  }

  function mountMidiInspector(container) {
    if (typeof document === 'undefined' || !container) return null;
    const sample = new Uint8Array([0x00, 0x90, 0x3c, 0x64, 0x81, 0x00, 0x80, 0x3c, 0x00]);
    const events = parseTrackEvents(sample);
    container.innerHTML = `<div class="msi-lab"><h2>MIDI SMF VLQ Inspector</h2><p>Decoded ${events.length} track events.</p></div>`;
    return { events };
  }

  return { decodeVLQ, parseTrackEvents, mountMidiInspector };
}));
