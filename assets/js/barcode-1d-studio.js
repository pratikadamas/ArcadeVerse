(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBarcode1DStudio = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var EAN_L = [
    "0001101", "0011001", "0010011", "0111101", "0100011",
    "0110001", "0101111", "0111011", "0110111", "0001011"
  ];
  var EAN_G = [
    "0100111", "0110011", "0011011", "0100001", "0011101",
    "0111001", "0000101", "0010001", "0001001", "0010111"
  ];
  var EAN_R = [
    "1110010", "1100110", "1101100", "1000010", "1011100",
    "1001110", "1010000", "1000100", "1001000", "1110100"
  ];
  var EAN_PARITY = [
    "LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
    "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"
  ];

  function ean13CheckDigit(digits12) {
    var sum = 0;
    for (var i = 0; i < 12; i++) {
      var d = parseInt(digits12[i], 10) || 0;
      sum += i % 2 === 0 ? d : d * 3;
    }
    return (10 - (sum % 10)) % 10;
  }

  function encodeEAN13(input) {
    var clean = String(input || "").replace(/\D/g, "").padStart(12, "0").slice(0, 12);
    var chk = ean13CheckDigit(clean);
    var full = clean + String(chk);
    var first = parseInt(full[0], 10);
    var parity = EAN_PARITY[first];

    var bits = "101";
    for (var i = 1; i <= 6; i++) {
      var d = parseInt(full[i], 10);
      bits += parity[i - 1] === "L" ? EAN_L[d] : EAN_G[d];
    }
    bits += "01010";
    for (var j = 7; j <= 12; j++) {
      var dr = parseInt(full[j], 10);
      bits += EAN_R[dr];
    }
    bits += "101";
    return { digits: full, checkDigit: chk, bits: bits };
  }

  function decodeEAN13Scanline(bits) {
    if (!bits || bits.length !== 95) return null;
    if (bits.slice(0, 3) !== "101" || bits.slice(45, 50) !== "01010" || bits.slice(92, 95) !== "101") {
      return null;
    }
    var leftDigits = [];
    var parityStr = "";
    for (var i = 0; i < 6; i++) {
      var seg = bits.slice(3 + i * 7, 3 + (i + 1) * 7);
      var lIdx = EAN_L.indexOf(seg);
      if (lIdx !== -1) {
        leftDigits.push(lIdx);
        parityStr += "L";
      } else {
        var gIdx = EAN_G.indexOf(seg);
        if (gIdx === -1) return null;
        leftDigits.push(gIdx);
        parityStr += "G";
      }
    }
    var firstDigit = EAN_PARITY.indexOf(parityStr);
    if (firstDigit === -1) return null;

    var rightDigits = [];
    for (var j = 0; j < 6; j++) {
      var rSeg = bits.slice(50 + j * 7, 50 + (j + 1) * 7);
      var rIdx = EAN_R.indexOf(rSeg);
      if (rIdx === -1) return null;
      rightDigits.push(rIdx);
    }

    var all = String(firstDigit) + leftDigits.join("") + rightDigits.join("");
    if (ean13CheckDigit(all.slice(0, 12)) !== parseInt(all[12], 10)) return null;
    return all;
  }

  // Code-128B patterns (subset of 107 patterns)
  var CODE128_PATTERNS = [
    "11011001100", "11001101100", "11001100110", "10010011000", "10010001100",
    "10001001100", "10011001000", "10011000100", "10001100100", "11001001000",
    "11001000100", "11000100100", "10110011100", "10011011100", "10011001110",
    "10111001100", "10011101100", "10011100110", "11001110010", "11001011100",
    "11001001110", "11011100100", "11001110100", "11101101110", "11101001100",
    "11100101100", "11100100110", "11101100100", "11100110100", "11100110010",
    "11011011000", "11011000110", "11000110110", "10100011000", "10001011000",
    "10001000110", "10110001000", "10001101000", "10001100010", "11010001000",
    "11000101000", "11000100010", "10110111000", "10110001110", "10001101110",
    "10111011000", "10111000110", "10001110110", "11101110110", "11010001110",
    "11000101110", "11011101000", "11011100010", "11011101110", "11101011000",
    "11101000110", "11100010110", "11101101000", "11101100010", "11100011010",
    "11101111010", "11001000010", "11110001010", "10100110000", "10100001100",
    "10010110000", "10010000110", "10000101100", "10000100110", "10110010000",
    "10110000100", "10011010000", "10011000010", "10000110100", "10000110010",
    "11000010010", "11001010000", "11110111010", "11000010100", "10001111010",
    "10100111100", "10010111100", "10010011110", "10111100100", "10011110100",
    "10011110010", "11110100100", "11110010100", "11110010010", "11011011110",
    "11011110110", "11110110110", "10101111000", "10100011110", "10001011110",
    "10111101000", "10111100010", "11110101000", "11110100010", "10111011110",
    "10111101110", "11101011110", "11110101110", "11010000100", "11010010000",
    "11010011100", "1100011101011"
  ];

  function encodeCode128(text) {
    var str = String(text || "");
    var startB = 104;
    var sum = startB;
    var bits = CODE128_PATTERNS[startB];
    var values = [startB];

    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      var val = Math.max(0, Math.min(94, code - 32));
      values.push(val);
      sum += val * (i + 1);
      bits += CODE128_PATTERNS[val];
    }
    var checksum = sum % 103;
    values.push(checksum);
    bits += CODE128_PATTERNS[checksum];
    bits += CODE128_PATTERNS[106]; // Stop
    return { bits: bits, checksum: checksum, values: values };
  }

  function decodeCode128Scanline(bits) {
    if (!bits || bits.length < 35) return null;
    if (bits.slice(bits.length - 13) !== CODE128_PATTERNS[106]) return null;
    var body = bits.slice(0, bits.length - 13);
    if (body.length % 11 !== 0) return null;
    var count = body.length / 11;
    var vals = [];
    for (var i = 0; i < count; i++) {
      var pat = body.slice(i * 11, (i + 1) * 11);
      var idx = CODE128_PATTERNS.indexOf(pat);
      if (idx === -1) return null;
      vals.push(idx);
    }
    if (vals[0] !== 104 || vals.length < 2) return null;
    var sum = vals[0];
    var out = "";
    for (var j = 1; j < vals.length - 1; j++) {
      sum += vals[j] * j;
      out += String.fromCharCode(vals[j] + 32);
    }
    if (sum % 103 !== vals[vals.length - 1]) return null;
    return out;
  }

  function renderBarcodeSvg(bits, width, height) {
    var w = width || 360;
    var h = height || 110;
    var modW = w / Math.max(1, bits.length);
    var rects = "";
    for (var i = 0; i < bits.length; i++) {
      if (bits[i] === "1") {
        rects +=
          '<rect x="' +
          (i * modW).toFixed(2) +
          '" y="8" width="' +
          (modW + 0.2).toFixed(2) +
          '" height="' +
          (h - 16) +
          '" fill="#0f172a"/>';
      }
    }
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
      w +
      " " +
      h +
      '" width="' +
      w +
      '" height="' +
      h +
      '"><rect width="100%" height="100%" fill="#ffffff"/>' +
      rects +
      "</svg>"
    );
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    symbology: "code128",
    text: "ARCADE-2618"
  };

  function updatePreview() {
    if (typeof document === "undefined") return;
    var container = document.getElementById("b1d-svg-wrap");
    var stats = document.getElementById("b1d-stats-text");
    if (!container) return;

    var res;
    var decoded;
    if (state.symbology === "ean13") {
      res = encodeEAN13(state.text);
      decoded = decodeEAN13Scanline(res.bits);
      if (stats) stats.textContent = "EAN-13: " + res.digits + " | Decoded: " + decoded;
    } else {
      res = encodeCode128(state.text);
      decoded = decodeCode128Scanline(res.bits);
      if (stats) stats.textContent = "Code-128 Mod-103: " + res.checksum + " | Decoded: " + decoded;
    }
    container.innerHTML = renderBarcodeSvg(res.bits, 380, 110);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "b1d-modal";
    modal.innerHTML =
      '<div class="b1d-panel">' +
      '  <div class="b1d-header">' +
      '    <h2 class="b1d-title">1D Barcode Encoder & Scanline Studio</h2>' +
      '    <button class="b1d-close-btn" id="b1d-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="b1d-body">' +
      '    <div class="b1d-svg-wrap" id="b1d-svg-wrap"></div>' +
      '    <div class="b1d-controls">' +
      '      <input class="b1d-input" id="b1d-input" type="text" value="ARCADE-2618" placeholder="Enter SKU or text">' +
      '      <div class="b1d-btn-row">' +
      '        <button class="b1d-btn b1d-active" data-sym="code128">Code-128</button>' +
      '        <button class="b1d-btn" data-sym="ean13">EAN-13</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="b1d-stats"><span id="b1d-stats-text">Ready</span><span>SVG + Scanline Round-Trip</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("b1d-input").addEventListener("input", function (e) {
      state.text = e.target.value;
      updatePreview();
    });
    modal.querySelectorAll(".b1d-btn[data-sym]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".b1d-btn[data-sym]").forEach(function (b) {
          b.classList.remove("b1d-active");
        });
        btn.classList.add("b1d-active");
        state.symbology = btn.getAttribute("data-sym");
        updatePreview();
      });
    });
    document.getElementById("b1d-close-btn").addEventListener("click", closeModal);
    updatePreview();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    ean13CheckDigit: ean13CheckDigit,
    encodeEAN13: encodeEAN13,
    decodeEAN13Scanline: decodeEAN13Scanline,
    encodeCode128: encodeCode128,
    decodeCode128Scanline: decodeCode128Scanline,
    renderBarcodeSvg: renderBarcodeSvg,
    openModal: openModal,
    closeModal: closeModal
  };
});
