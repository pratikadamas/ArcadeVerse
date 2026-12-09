(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeX25519CurveLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var P = (1n << 255n) - 19n;
  var A24 = 121665n;

  function mod(a) {
    var r = a % P;
    return r >= 0n ? r : r + P;
  }

  function modPow(base, exp, modulus) {
    var result = 1n;
    var b = base % modulus;
    var e = exp;
    while (e > 0n) {
      if (e & 1n) result = (result * b) % modulus;
      b = (b * b) % modulus;
      e >>= 1n;
    }
    return result;
  }

  function hexToBytes(hex) {
    var clean = String(hex || "").replace(/[^0-9a-fA-F]/g, "").padStart(64, "0").slice(0, 64);
    var out = new Uint8Array(32);
    for (var i = 0; i < 32; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function bytesToHex(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) {
      s += bytes[i].toString(16).padStart(2, "0");
    }
    return s;
  }

  function clampScalar(bytes) {
    var k = new Uint8Array(bytes);
    k[0] &= 248;
    k[31] &= 127;
    k[31] |= 64;
    return k;
  }

  function decodeLittleEndian(bytes) {
    var res = 0n;
    for (var i = 31; i >= 0; i--) {
      res = (res << 8n) | BigInt(bytes[i]);
    }
    return res;
  }

  function decodeUCoordinate(bytes) {
    var copy = new Uint8Array(bytes);
    copy[31] &= 127;
    return decodeLittleEndian(copy);
  }

  function encodeLittleEndian(n) {
    var out = new Uint8Array(32);
    var v = mod(n);
    for (var i = 0; i < 32; i++) {
      out[i] = Number(v & 0xffn);
      v >>= 8n;
    }
    return out;
  }

  /**
   * RFC 7748 X25519 Montgomery Ladder scalar multiplication.
   */
  function x25519(scalarBytes, uBytes) {
    var k = decodeLittleEndian(clampScalar(scalarBytes));
    var u = decodeUCoordinate(uBytes);

    var x1 = u;
    var x2 = 1n;
    var z2 = 0n;
    var x3 = u;
    var z3 = 1n;
    var swap = 0n;

    for (var t = 254n; t >= 0n; t--) {
      var kt = (k >> t) & 1n;
      swap ^= kt;
      if (swap) {
        var tx = x2; x2 = x3; x3 = tx;
        var tz = z2; z2 = z3; z3 = tz;
      }
      swap = kt;

      var A = mod(x2 + z2);
      var AA = mod(A * A);
      var B = mod(x2 - z2);
      var BB = mod(B * B);
      var E = mod(AA - BB);
      var C = mod(x3 + z3);
      var D = mod(x3 - z3);
      var DA = mod(D * A);
      var CB = mod(C * B);

      var sum = mod(DA + CB);
      var diff = mod(DA - CB);
      x3 = mod(sum * sum);
      z3 = mod(x1 * mod(diff * diff));
      x2 = mod(AA * BB);
      z2 = mod(E * mod(AA + A24 * E));
    }

    if (swap) {
      var fx = x2; x2 = x3; x3 = fx;
      var fz = z2; z2 = z3; z3 = fz;
    }

    var res = mod(x2 * modPow(z2, P - 2n, P));
    return encodeLittleEndian(res);
  }

  var BASEPOINT = (function () {
    var b = new Uint8Array(32);
    b[0] = 9;
    return b;
  })();

  // --- Browser UI ---
  var state = {
    modalEl: null,
    alicePriv: "77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a",
    bobPriv: "5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb"
  };

  function randomHex32() {
    var bytes = new Uint8Array(32);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return bytesToHex(bytes);
  }

  function updateExchange() {
    if (typeof document === "undefined") return;
    var aPriv = hexToBytes(state.alicePriv);
    var bPriv = hexToBytes(state.bobPriv);
    var aPub = x25519(aPriv, BASEPOINT);
    var bPub = x25519(bPriv, BASEPOINT);
    var aShared = x25519(aPriv, bPub);
    var bShared = x25519(bPriv, aPub);

    var aPubHex = bytesToHex(aPub);
    var bPubHex = bytesToHex(bPub);
    var aShHex = bytesToHex(aShared);
    var bShHex = bytesToHex(bShared);

    var elAPub = document.getElementById("x25-a-pub");
    var elBPub = document.getElementById("x25-b-pub");
    var elASh = document.getElementById("x25-a-shared");
    var elBSh = document.getElementById("x25-b-shared");
    var elStatus = document.getElementById("x25-status");

    if (elAPub) elAPub.textContent = aPubHex;
    if (elBPub) elBPub.textContent = bPubHex;
    if (elASh) elASh.textContent = aShHex;
    if (elBSh) elBSh.textContent = bShHex;
    if (elStatus) {
      elStatus.textContent = aShHex === bShHex ? "Shared Secrets Match (256-bit)" : "Mismatch";
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "x25-modal";
    modal.innerHTML =
      '<div class="x25-panel">' +
      '  <div class="x25-header">' +
      '    <h2 class="x25-title">X25519 Curve25519 Montgomery Ladder Lab</h2>' +
      '    <button class="x25-close-btn" id="x25-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="x25-body">' +
      '    <div class="x25-col">' +
      '      <div class="x25-label">Alice Private Key (32B Hex)</div>' +
      '      <input class="x25-input" id="x25-a-priv" value="' + state.alicePriv + '">' +
      '      <div class="x25-label">Alice Public Key</div>' +
      '      <div class="x25-hex" id="x25-a-pub"></div>' +
      '      <div class="x25-label">Alice Derived Shared Secret</div>' +
      '      <div class="x25-hex x25-secret" id="x25-a-shared"></div>' +
      "    </div>" +
      '    <div class="x25-col">' +
      '      <div class="x25-label">Bob Private Key (32B Hex)</div>' +
      '      <input class="x25-input" id="x25-b-priv" value="' + state.bobPriv + '">' +
      '      <div class="x25-label">Bob Public Key</div>' +
      '      <div class="x25-hex" id="x25-b-pub"></div>' +
      '      <div class="x25-label">Bob Derived Shared Secret</div>' +
      '      <div class="x25-hex x25-secret" id="x25-b-shared"></div>' +
      "    </div>" +
      "  </div>" +
      '  <div class="x25-footer">' +
      '    <button class="x25-btn" id="x25-rand-btn">Generate Random Keys</button>' +
      '    <span class="x25-status" id="x25-status">Ready</span>' +
      "  </div>" +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("x25-a-priv").addEventListener("input", function (e) {
      state.alicePriv = e.target.value;
      updateExchange();
    });
    document.getElementById("x25-b-priv").addEventListener("input", function (e) {
      state.bobPriv = e.target.value;
      updateExchange();
    });
    document.getElementById("x25-rand-btn").addEventListener("click", function () {
      state.alicePriv = randomHex32();
      state.bobPriv = randomHex32();
      document.getElementById("x25-a-priv").value = state.alicePriv;
      document.getElementById("x25-b-priv").value = state.bobPriv;
      updateExchange();
    });
    document.getElementById("x25-close-btn").addEventListener("click", closeModal);
    updateExchange();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    P: P,
    BASEPOINT: BASEPOINT,
    hexToBytes: hexToBytes,
    bytesToHex: bytesToHex,
    clampScalar: clampScalar,
    x25519: x25519,
    openModal: openModal,
    closeModal: closeModal
  };
});
