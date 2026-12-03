/**
 * NIST FIPS-197 AES-128 Block Cipher & Round Debugger
 * GF(2^8) Galois Field Arithmetic, SubBytes, ShiftRows, MixColumns, AddRoundKey
 * Pure Vanilla JavaScript (Educational & Debugging Simulator)
 * ArcadeVerse
 */

(function (global) {
  'use strict';

  // --- GALOIS FIELD GF(2^8) ARITHMETIC ---
  // Modulo irreducible polynomial m(x) = x^8 + x^4 + x^3 + x + 1 (0x11b)
  function gfMultiply(a, b) {
    let p = 0;
    let hiBitSet;
    for (let i = 0; i < 8; i++) {
      if ((b & 1) !== 0) {
        p ^= a;
      }
      hiBitSet = (a & 0x80) !== 0;
      a = (a << 1) & 0xff;
      if (hiBitSet) {
        a ^= 0x1b; // x^4 + x^3 + x + 1
      }
      b >>= 1;
    }
    return p;
  }

  function gfInverse(a) {
    if (a === 0) return 0;
    for (let i = 1; i < 256; i++) {
      if (gfMultiply(a, i) === 1) return i;
    }
    return 0;
  }

  // Generate canonical Rijndael S-Box and Inverse S-Box programmatically
  const SBOX = new Uint8Array(256);
  const INV_SBOX = new Uint8Array(256);

  (function initSBoxes() {
    for (let i = 0; i < 256; i++) {
      const inv = gfInverse(i);
      let s = inv;
      let trans = 0;
      for (let b = 0; b < 8; b++) {
        const bit = ((s >> b) ^
                     (s >> ((b + 4) % 8)) ^
                     (s >> ((b + 5) % 8)) ^
                     (s >> ((b + 6) % 8)) ^
                     (s >> ((b + 7) % 8)) ^
                     (0x63 >> b)) & 1;
        trans |= (bit << b);
      }
      SBOX[i] = trans;
      INV_SBOX[trans] = i;
    }
  })();

  // Rcon (Round Constant) powers of x in GF(2^8)
  const RCON = [
    0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36
  ];

  // --- AES-128 CIPHER ENGINE ---
  class AES128 {
    constructor() {
      this.keySchedule = []; // 11 round keys (each 16 bytes)
    }

    // Expand 16-byte key into 176 bytes (11 round keys of 16 bytes)
    expandKey(keyBytes) {
      if (keyBytes.length !== 16) {
        throw new Error('Key must be exactly 16 bytes (128 bits)');
      }

      const w = new Uint8Array(176);
      for (let i = 0; i < 16; i++) {
        w[i] = keyBytes[i];
      }

      let rconIteration = 1;
      for (let i = 16; i < 176; i += 4) {
        let t0 = w[i - 4];
        let t1 = w[i - 3];
        let t2 = w[i - 2];
        let t3 = w[i - 1];

        if (i % 16 === 0) {
          // RotWord: cyclic left shift
          const temp = t0;
          t0 = t1;
          t1 = t2;
          t2 = t3;
          t3 = temp;

          // SubWord: apply S-box
          t0 = SBOX[t0];
          t1 = SBOX[t1];
          t2 = SBOX[t2];
          t3 = SBOX[t3];

          // XOR with Rcon
          t0 ^= RCON[rconIteration++];
        }

        w[i]     = w[i - 16] ^ t0;
        w[i + 1] = w[i - 15] ^ t1;
        w[i + 2] = w[i - 14] ^ t2;
        w[i + 3] = w[i - 13] ^ t3;
      }

      this.keySchedule = [];
      for (let r = 0; r < 11; r++) {
        this.keySchedule.push(w.slice(r * 16, (r + 1) * 16));
      }
      return this.keySchedule;
    }

    // Convert 16-byte array to 4x4 column-major matrix
    static bytesToState(bytes) {
      const state = [
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0]
      ];
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          state[r][c] = bytes[c * 4 + r];
        }
      }
      return state;
    }

    // Convert 4x4 column-major matrix to 16-byte array
    static stateToBytes(state) {
      const bytes = new Uint8Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          bytes[c * 4 + r] = state[r][c];
        }
      }
      return bytes;
    }

    static cloneState(state) {
      return state.map(row => [...row]);
    }

    // --- TRANSFORMATIONS ---
    static subBytes(state) {
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          state[r][c] = SBOX[state[r][c]];
        }
      }
      return state;
    }

    static invSubBytes(state) {
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          state[r][c] = INV_SBOX[state[r][c]];
        }
      }
      return state;
    }

    static shiftRows(state) {
      // Row 1: left shift by 1
      const t1 = state[1][0];
      state[1][0] = state[1][1];
      state[1][1] = state[1][2];
      state[1][2] = state[1][3];
      state[1][3] = t1;

      // Row 2: left shift by 2
      const t2_0 = state[2][0];
      const t2_1 = state[2][1];
      state[2][0] = state[2][2];
      state[2][1] = state[2][3];
      state[2][2] = t2_0;
      state[2][3] = t2_1;

      // Row 3: left shift by 3 (right shift by 1)
      const t3 = state[3][3];
      state[3][3] = state[3][2];
      state[3][2] = state[3][1];
      state[3][1] = state[3][0];
      state[3][0] = t3;

      return state;
    }

    static invShiftRows(state) {
      // Row 1: right shift by 1
      const t1 = state[1][3];
      state[1][3] = state[1][2];
      state[1][2] = state[1][1];
      state[1][1] = state[1][0];
      state[1][0] = t1;

      // Row 2: right shift by 2
      const t2_0 = state[2][2];
      const t2_1 = state[2][3];
      state[2][2] = state[2][0];
      state[2][3] = state[2][1];
      state[2][0] = t2_0;
      state[2][1] = t2_1;

      // Row 3: right shift by 3 (left shift by 1)
      const t3 = state[3][0];
      state[3][0] = state[3][1];
      state[3][1] = state[3][2];
      state[3][2] = state[3][3];
      state[3][3] = t3;

      return state;
    }

    static mixColumns(state) {
      for (let c = 0; c < 4; c++) {
        const s0 = state[0][c];
        const s1 = state[1][c];
        const s2 = state[2][c];
        const s3 = state[3][c];

        state[0][c] = gfMultiply(0x02, s0) ^ gfMultiply(0x03, s1) ^ s2 ^ s3;
        state[1][c] = s0 ^ gfMultiply(0x02, s1) ^ gfMultiply(0x03, s2) ^ s3;
        state[2][c] = s0 ^ s1 ^ gfMultiply(0x02, s2) ^ gfMultiply(0x03, s3);
        state[3][c] = gfMultiply(0x03, s0) ^ s1 ^ s2 ^ gfMultiply(0x02, s3);
      }
      return state;
    }

    static invMixColumns(state) {
      for (let c = 0; c < 4; c++) {
        const s0 = state[0][c];
        const s1 = state[1][c];
        const s2 = state[2][c];
        const s3 = state[3][c];

        state[0][c] = gfMultiply(0x0e, s0) ^ gfMultiply(0x0b, s1) ^ gfMultiply(0x0d, s2) ^ gfMultiply(0x09, s3);
        state[1][c] = gfMultiply(0x09, s0) ^ gfMultiply(0x0e, s1) ^ gfMultiply(0x0b, s2) ^ gfMultiply(0x0d, s3);
        state[2][c] = gfMultiply(0x0d, s0) ^ gfMultiply(0x09, s1) ^ gfMultiply(0x0e, s2) ^ gfMultiply(0x0b, s3);
        state[3][c] = gfMultiply(0x0b, s0) ^ gfMultiply(0x0d, s1) ^ gfMultiply(0x09, s2) ^ gfMultiply(0x0e, s3);
      }
      return state;
    }

    static addRoundKey(state, roundKeyBytes) {
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          state[r][c] ^= roundKeyBytes[c * 4 + r];
        }
      }
      return state;
    }

    // Step-by-step debug trace across all 10 rounds
    encryptWithTrace(plaintextBytes, keyBytes) {
      this.expandKey(keyBytes);
      let state = AES128.bytesToState(plaintextBytes);
      const trace = [];

      // Round 0: Initial AddRoundKey
      state = AES128.addRoundKey(state, this.keySchedule[0]);
      trace.push({
        round: 0,
        stage: 'AddRoundKey',
        state: AES128.cloneState(state)
      });

      // Rounds 1 through 9: SubBytes, ShiftRows, MixColumns, AddRoundKey
      for (let r = 1; r <= 9; r++) {
        state = AES128.subBytes(state);
        trace.push({ round: r, stage: 'SubBytes', state: AES128.cloneState(state) });

        state = AES128.shiftRows(state);
        trace.push({ round: r, stage: 'ShiftRows', state: AES128.cloneState(state) });

        state = AES128.mixColumns(state);
        trace.push({ round: r, stage: 'MixColumns', state: AES128.cloneState(state) });

        state = AES128.addRoundKey(state, this.keySchedule[r]);
        trace.push({ round: r, stage: 'AddRoundKey', state: AES128.cloneState(state) });
      }

      // Round 10: SubBytes, ShiftRows, AddRoundKey (No MixColumns)
      state = AES128.subBytes(state);
      trace.push({ round: 10, stage: 'SubBytes', state: AES128.cloneState(state) });

      state = AES128.shiftRows(state);
      trace.push({ round: 10, stage: 'ShiftRows', state: AES128.cloneState(state) });

      state = AES128.addRoundKey(state, this.keySchedule[10]);
      trace.push({ round: 10, stage: 'AddRoundKey', state: AES128.cloneState(state) });

      return {
        ciphertext: AES128.stateToBytes(state),
        trace: trace
      };
    }

    // Full Decrypt
    decrypt(ciphertextBytes, keyBytes) {
      this.expandKey(keyBytes);
      let state = AES128.bytesToState(ciphertextBytes);

      // Initial AddRoundKey with Key 10
      state = AES128.addRoundKey(state, this.keySchedule[10]);

      // Round 9 down to 1
      for (let r = 9; r >= 1; r--) {
        state = AES128.invShiftRows(state);
        state = AES128.invSubBytes(state);
        state = AES128.addRoundKey(state, this.keySchedule[r]);
        state = AES128.invMixColumns(state);
      }

      // Final Round 0
      state = AES128.invShiftRows(state);
      state = AES128.invSubBytes(state);
      state = AES128.addRoundKey(state, this.keySchedule[0]);

      return AES128.stateToBytes(state);
    }

    // Compute Hamming distance (bit differences) between two 4x4 state matrices
    static hammingDistance(stateA, stateB) {
      let diffBits = 0;
      let totalBits = 128;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          let xor = stateA[r][c] ^ stateB[r][c];
          while (xor > 0) {
            diffBits += (xor & 1);
            xor >>= 1;
          }
        }
      }
      return {
        diffBits,
        percentage: (diffBits / totalBits) * 100
      };
    }
  }

  // --- HEX CONVERSION UTILITIES ---
  const HexUtils = {
    hexToBytes(hex) {
      const clean = hex.replace(/[^0-9a-fA-F]/g, '');
      const bytes = new Uint8Array(clean.length / 2);
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(clean.substr(i * 2, 2), 16);
      }
      return bytes;
    },
    bytesToHex(bytes) {
      return Array.from(bytes)
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    }
  };

  const API = {
    SBOX,
    INV_SBOX,
    RCON,
    gfMultiply,
    gfInverse,
    AES128,
    HexUtils
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.AES128RoundDebugger = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
