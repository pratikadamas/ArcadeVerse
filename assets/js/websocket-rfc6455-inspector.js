/* ============================================================================
 * ArcadeVerse — RFC 6455 WebSocket Binary Frame Opcode & Mask-Key Inspector
 * Pure Vanilla JS/DOM/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WebsocketRfc6455Inspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const OPCODES = {
    0x0: 'CONTINUATION',
    0x1: 'TEXT',
    0x2: 'BINARY',
    0x8: 'CLOSE',
    0x9: 'PING',
    0xA: 'PONG'
  };

  function xorMask(payloadBytes, maskKey) {
    const out = new Uint8Array(payloadBytes.length);
    for (let i = 0; i < payloadBytes.length; i++) {
      out[i] = payloadBytes[i] ^ maskKey[i & 3];
    }
    return out;
  }

  function encodeFrame(options) {
    const fin = options.fin !== false ? 1 : 0;
    const opcode = options.opcode ?? 0x1;
    const payload = options.payload instanceof Uint8Array
      ? options.payload
      : new TextEncoder().encode(String(options.payload || ''));
    const maskKey = options.maskKey || null;
    const len = payload.length;

    if (opcode >= 0x8 && len > 125) {
      throw new Error('RFC 6455 control frames must not exceed 125 bytes');
    }

    let extLenBytes = 0;
    if (len >= 126 && len <= 65535) extLenBytes = 2;
    else if (len > 65535) extLenBytes = 8;

    const maskBit = maskKey ? 0x80 : 0x00;
    const headerLen = 2 + extLenBytes + (maskKey ? 4 : 0);
    const frame = new Uint8Array(headerLen + len);

    frame[0] = (fin << 7) | (opcode & 0x0f);
    if (extLenBytes === 0) {
      frame[1] = maskBit | len;
    } else if (extLenBytes === 2) {
      frame[1] = maskBit | 126;
      frame[2] = (len >> 8) & 0xff;
      frame[3] = len & 0xff;
    } else {
      frame[1] = maskBit | 127;
      const big = BigInt(len);
      for (let i = 0; i < 8; i++) {
        frame[2 + i] = Number((big >> BigInt((7 - i) * 8)) & 0xffn);
      }
    }

    let offset = 2 + extLenBytes;
    if (maskKey) {
      frame.set(maskKey.slice(0, 4), offset);
      offset += 4;
      frame.set(xorMask(payload, maskKey), offset);
    } else {
      frame.set(payload, offset);
    }
    return frame;
  }

  function decodeFrame(bytes) {
    if (bytes.length < 2) throw new Error('Frame too short');
    const b0 = bytes[0];
    const b1 = bytes[1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      payloadLen = (bytes[2] << 8) | bytes[3];
      offset = 4;
    } else if (payloadLen === 127) {
      let len = 0n;
      for (let i = 0; i < 8; i++) len = (len << 8n) | BigInt(bytes[2 + i]);
      payloadLen = Number(len);
      offset = 10;
    }

    let maskKey = null;
    if (masked) {
      maskKey = bytes.slice(offset, offset + 4);
      offset += 4;
    }

    const rawPayload = bytes.slice(offset, offset + payloadLen);
    const payload = masked ? xorMask(rawPayload, maskKey) : rawPayload;

    return {
      fin,
      opcode,
      opcodeName: OPCODES[opcode] || `UNKNOWN(0x${opcode.toString(16)})`,
      masked,
      maskKey,
      payloadLen,
      payload
    };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('WebsocketRfc6455Inspector: container not found');

    el.classList.add('av-ws-lab');
    el.innerHTML = `
      <div class="av-ws-toolbar">
        <input type="text" class="av-ws-input" value="ArcadeVerse" placeholder="Payload text..." />
        <label class="av-ws-check"><input type="checkbox" class="av-ws-mask" checked /> Mask</label>
        <button type="button" class="av-ws-btn">Encode &amp; Dissect</button>
      </div>
      <pre class="av-ws-output"></pre>
    `;

    const input = el.querySelector('.av-ws-input');
    const maskCb = el.querySelector('.av-ws-mask');
    const out = el.querySelector('.av-ws-output');

    function render() {
      const frame = encodeFrame({
        fin: true,
        opcode: 0x1,
        payload: input.value,
        maskKey: maskCb.checked ? new Uint8Array([0x37, 0xfa, 0x21, 0x3d]) : null
      });
      const decoded = decodeFrame(frame);
      const hex = Array.from(frame).map((b) => b.toString(16).padStart(2, '0')).join(' ');
      out.textContent = `HEX: ${hex}\nFIN: ${decoded.fin} | OPCODE: ${decoded.opcodeName} | MASKED: ${decoded.masked} | LEN: ${decoded.payloadLen}`;
    }

    el.querySelector('.av-ws-btn').addEventListener('click', render);
    render();
    return { render };
  }

  return { OPCODES, xorMask, encodeFrame, decodeFrame, mount };
});
