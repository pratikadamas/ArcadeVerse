/* ============================================================================
 * ArcadeVerse — MP3 MPEG-1/2 Sync-Word Frame & ID3v2 Synchsafe Inspector
 * Pure Vanilla JS/DOM/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Mp3Id3v2FrameInspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const BITRATES_MPEG1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
  const SAMPLERATES_MPEG1 = [44100, 48000, 32000, 0];
  const CHANNEL_MODES = ['Stereo', 'Joint Stereo', 'Dual Channel', 'Mono'];

  function unpackSynchsafe(b0, b1, b2, b3) {
    return ((b0 & 0x7f) << 21) | ((b1 & 0x7f) << 14) | ((b2 & 0x7f) << 7) | (b3 & 0x7f);
  }

  function parseId3v2Header(bytes) {
    if (bytes.length < 10) return null;
    if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return null;
    return {
      version: `2.${bytes[3]}.${bytes[4]}`,
      flags: bytes[5],
      size: unpackSynchsafe(bytes[6], bytes[7], bytes[8], bytes[9])
    };
  }

  function parseMpegFrameHeader(bytes, offset = 0) {
    if (offset + 4 > bytes.length) return null;
    const b0 = bytes[offset];
    const b1 = bytes[offset + 1];
    const b2 = bytes[offset + 2];
    const b3 = bytes[offset + 3];

    if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return null;
    const versionBits = (b1 >> 3) & 0x03;
    const layerBits = (b1 >> 1) & 0x03;
    const crcProtected = (b1 & 0x01) === 0;
    const bitrateIdx = (b2 >> 4) & 0x0f;
    const srIdx = (b2 >> 2) & 0x03;
    const padding = (b2 >> 1) & 0x01;
    const channelMode = (b3 >> 6) & 0x03;

    const bitrateKbps = BITRATES_MPEG1_L3[bitrateIdx] || 0;
    const sampleRate = SAMPLERATES_MPEG1[srIdx] || 0;
    const frameLength = sampleRate > 0 ? Math.floor((144 * bitrateKbps * 1000) / sampleRate) + padding : 0;

    return {
      mpegVersion: versionBits === 3 ? 'MPEG-1' : 'MPEG-2/2.5',
      layer: layerBits === 1 ? 'Layer III' : `Layer(${layerBits})`,
      crcProtected,
      bitrateKbps,
      sampleRate,
      padding,
      channelMode: CHANNEL_MODES[channelMode],
      frameLength
    };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('Mp3Id3v2FrameInspector: container not found');

    el.classList.add('av-mp3-lab');
    el.innerHTML = `
      <div class="av-mp3-toolbar">
        <button type="button" class="av-mp3-btn">Inspect Sample MPEG-1 L3 Frame</button>
      </div>
      <pre class="av-mp3-output"></pre>
    `;

    const out = el.querySelector('.av-mp3-output');
    function renderSample() {
      const hdr = parseMpegFrameHeader(new Uint8Array([0xff, 0xfb, 0x90, 0x00]), 0);
      out.textContent = JSON.stringify(hdr, null, 2);
    }

    el.querySelector('.av-mp3-btn').addEventListener('click', renderSample);
    renderSample();
    return { renderSample };
  }

  return { unpackSynchsafe, parseId3v2Header, parseMpegFrameHeader, mount };
});
