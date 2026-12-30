/**
 * ===================================================================
 * ALPHABET RECEIPT SWAP - Connected Receipt Cipher & Quantity Puzzle
 * ArcadeVerse Contribution
 * 100% Pure Vanilla JS (ES6+), Zero External Dependencies, Zero Emojis
 * ===================================================================
 */

(function () {
  'use strict';

  /* ===================================================================
     1. ALPHABET SUBSTITUTION ENGINE & PUZZLE CONFIGURATION (5 LEVELS)
     =================================================================== */

  function buildShiftMapping(shift) {
    const plainToCipher = {};
    const cipherToPlain = {};
    for (let i = 0; i < 26; i++) {
      const p = String.fromCharCode(65 + i);
      const c = String.fromCharCode(65 + ((i + shift) % 26));
      plainToCipher[p] = c;
      cipherToPlain[c] = p;
    }
    return { plainToCipher, cipherToPlain };
  }

  function buildKeywordMapping(keyword) {
    const seen = new Set();
    const order = [];
    for (const ch of keyword.toUpperCase()) {
      if (ch >= 'A' && ch <= 'Z' && !seen.has(ch)) {
        seen.add(ch);
        order.push(ch);
      }
    }
    for (let i = 0; i < 26; i++) {
      const ch = String.fromCharCode(65 + i);
      if (!seen.has(ch)) {
        seen.add(ch);
        order.push(ch);
      }
    }
    const plainToCipher = {};
    const cipherToPlain = {};
    for (let i = 0; i < 26; i++) {
      const p = String.fromCharCode(65 + i);
      const c = order[i];
      plainToCipher[p] = c;
      cipherToPlain[c] = p;
    }
    return { plainToCipher, cipherToPlain };
  }

  function encryptText(text, plainToCipher) {
    return text.toUpperCase().split('').map((ch) => plainToCipher[ch] || ch).join('');
  }

  // Handcrafted connected receipt levels:
  // sharedPlainLetters = letters explicitly unlocked on Receipt B when Receipt A is solved.
  // Letters NOT in sharedPlainLetters remain hidden on Receipt B so solving A never solves B!
  const LEVELS = [
    {
      num: 1,
      name: 'First Purchase',
      store: 'SUNRISE GROCERS',
      mapping: buildShiftMapping(3),
      sharedPlainLetters: ['T', 'E', 'A'],
      receiptA: {
        txn: 'TXN #1042',
        date: '2026-12-27',
        targetItemIndex: 0,
        items: [
          { name: 'TEA', qty: 2, qtyWord: 'TWO', unitPrice: 3.00 },
          { name: 'OAT', qty: 1, qtyWord: 'ONE', unitPrice: 4.50 }
        ]
      },
      receiptB: {
        txn: 'TXN #1048',
        date: '2026-12-27',
        targetItemIndex: 0,
        items: [
          { name: 'BEAN', qty: 3, qtyWord: 'THREE', unitPrice: 2.00 },
          { name: 'MILK', qty: 1, qtyWord: 'ONE', unitPrice: 3.50 }
        ]
      }
    },
    {
      num: 2,
      name: 'Connected Receipts',
      store: 'OAKWOOD MARKET',
      mapping: buildShiftMapping(5),
      sharedPlainLetters: ['B', 'E', 'A'],
      receiptA: {
        txn: 'TXN #2104',
        date: '2026-12-27',
        targetItemIndex: 0,
        items: [
          { name: 'BREAD', qty: 2, qtyWord: 'TWO', unitPrice: 2.50 },
          { name: 'JAM', qty: 1, qtyWord: 'ONE', unitPrice: 4.00 }
        ]
      },
      receiptB: {
        txn: 'TXN #2119',
        date: '2026-12-27',
        targetItemIndex: 1,
        items: [
          { name: 'PEAR', qty: 4, qtyWord: 'FOUR', unitPrice: 1.50 },
          { name: 'BEAN', qty: 5, qtyWord: 'FIVE', unitPrice: 2.00 }
        ]
      }
    },
    {
      num: 3,
      name: 'Hidden Inventory',
      store: 'HARBOR PANTRY',
      mapping: buildShiftMapping(7),
      sharedPlainLetters: ['S', 'A', 'I'],
      receiptA: {
        txn: 'TXN #3301',
        date: '2026-12-27',
        targetItemIndex: 1,
        items: [
          { name: 'SALT', qty: 2, qtyWord: 'TWO', unitPrice: 1.50 },
          { name: 'RICE', qty: 4, qtyWord: 'FOUR', unitPrice: 2.25 }
        ]
      },
      receiptB: {
        txn: 'TXN #3318',
        date: '2026-12-27',
        targetItemIndex: 0,
        items: [
          { name: 'LIME', qty: 5, qtyWord: 'FIVE', unitPrice: 1.20 },
          { name: 'CAKE', qty: 2, qtyWord: 'TWO', unitPrice: 5.00 }
        ]
      }
    },
    {
      num: 4,
      name: 'The Missing Quantity',
      store: 'COPPER KETTLE MART',
      mapping: buildKeywordMapping('KETTLEMART'),
      sharedPlainLetters: ['P', 'U', 'F'],
      receiptA: {
        txn: 'TXN #4410',
        date: '2026-12-27',
        targetItemIndex: 0,
        items: [
          { name: 'PLUM', qty: 6, qtyWord: 'SIX', unitPrice: 1.25 },
          { name: 'FIG', qty: 3, qtyWord: 'THREE', unitPrice: 2.00 }
        ]
      },
      receiptB: {
        txn: 'TXN #4425',
        date: '2026-12-27',
        targetItemIndex: 1,
        items: [
          { name: 'CORN', qty: 4, qtyWord: 'FOUR', unitPrice: 1.50 },
          { name: 'SOUP', qty: 5, qtyWord: 'FIVE', unitPrice: 3.00 }
        ]
      }
    },
    {
      num: 5,
      name: 'Final Checkout',
      store: 'GRAND ARCADE EMPORIUM',
      mapping: buildKeywordMapping('ARCADEVAULT'),
      sharedPlainLetters: ['O', 'N', 'E', 'T'],
      receiptA: {
        txn: 'TXN #5502',
        date: '2026-12-27',
        targetItemIndex: 0,
        items: [
          { name: 'HONEY', qty: 2, qtyWord: 'TWO', unitPrice: 6.00 },
          { name: 'OATS', qty: 3, qtyWord: 'THREE', unitPrice: 3.00 }
        ]
      },
      receiptB: {
        txn: 'TXN #5549',
        date: '2026-12-27',
        targetItemIndex: 1,
        items: [
          { name: 'BERRY', qty: 4, qtyWord: 'FOUR', unitPrice: 2.50 },
          { name: 'MINT', qty: 5, qtyWord: 'FIVE', unitPrice: 1.80 }
        ]
      }
    }
  ];

  /* ===================================================================
     2. MAIN GAME CONTROLLER
     =================================================================== */

  class AlphabetReceiptSwapGame {
    constructor() {
      // DOM Elements
      this.hudLevelName = document.getElementById('hud-level-name');
      this.hudLevel = document.getElementById('hud-level');
      this.hudReceipts = document.getElementById('hud-receipts');
      this.hudUnknown = document.getElementById('hud-unknown');
      this.hudScore = document.getElementById('hud-score');

      this.mainDesk = document.getElementById('main-desk');
      this.bottomBar = document.getElementById('bottom-bar');

      this.recCardA = document.getElementById('receipt-card-a');
      this.recCardB = document.getElementById('receipt-card-b');
      this.recAItems = document.getElementById('rec-a-items');
      this.recBItems = document.getElementById('rec-b-items');
      this.qtyInputA = document.getElementById('qty-input-a');
      this.qtyInputB = document.getElementById('qty-input-b');

      this.objectiveText = document.getElementById('objective-text');
      this.sharedBadge = document.getElementById('shared-badge');
      this.feedbackBox = document.getElementById('feedback-box');
      this.selectedCipherBadge = document.getElementById('selected-cipher-badge');
      this.tentativeBadge = document.getElementById('tentative-badge');
      this.cipherLettersGrid = document.getElementById('cipher-letters-grid');
      this.plainAlphaGrid = document.getElementById('plain-alpha-grid');
      this.btnNext = document.getElementById('btn-next');

      this.screenWelcome = document.getElementById('screen-welcome');
      this.screenHow = document.getElementById('screen-how');
      this.screenPause = document.getElementById('screen-pause');
      this.screenComplete = document.getElementById('screen-complete');

      // Game State
      this.levelIdx = 0;
      this.score = 0;
      this.totalAttempts = 0;
      this.correctAttempts = 0;
      this.paused = false;
      this.activeReceipt = 'A';

      this.cipherLettersA = [];
      this.cipherLettersB = [];
      this.allCipherLetters = [];
      this.confirmedMap = {}; // cipher -> plain
      this.incorrectCipher = null;
      this.selectedCipher = null;
      this.tentativePlain = null;
      this.receiptASolved = false;
      this.receiptBSolved = false;
      this.sharedUnlockedCount = 0;

      this.buildPlainAlphaGrid();
      this.bindEvents();
    }

    buildPlainAlphaGrid() {
      this.plainAlphaGrid.innerHTML = '';
      for (let c = 65; c <= 90; c++) {
        const ch = String.fromCharCode(c);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'plain-btn';
        btn.dataset.plain = ch;
        btn.textContent = ch;
        btn.addEventListener('click', () => this.selectPlainGuess(ch));
        this.plainAlphaGrid.appendChild(btn);
      }
    }

    bindEvents() {
      document.getElementById('btn-start-game').addEventListener('click', () => {
        this.screenWelcome.classList.add('hidden');
        this.mainDesk.classList.remove('hidden');
        this.bottomBar.classList.remove('hidden');
        this.loadLevel(0);
      });

      document.getElementById('btn-how-welcome').addEventListener('click', () => {
        this.screenHow.classList.remove('hidden');
      });

      document.getElementById('btn-how-hud').addEventListener('click', () => {
        this.paused = true;
        this.screenHow.classList.remove('hidden');
      });

      const closeHow = () => {
        this.screenHow.classList.add('hidden');
        if (this.screenPause.classList.contains('hidden')) {
          this.paused = false;
        }
      };
      document.getElementById('btn-close-how').addEventListener('click', closeHow);
      document.getElementById('btn-back-how').addEventListener('click', closeHow);

      document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-resume').addEventListener('click', () => this.togglePause(false));
      document.getElementById('btn-restart-pause').addEventListener('click', () => {
        this.screenPause.classList.add('hidden');
        this.paused = false;
        this.loadLevel(this.levelIdx);
      });

      this.recCardA.addEventListener('click', () => this.setActiveReceipt('A'));
      this.recCardB.addEventListener('click', () => this.setActiveReceipt('B'));

      document.getElementById('btn-confirm-map').addEventListener('click', () => this.confirmMapping());
      document.getElementById('btn-clear-map').addEventListener('click', () => this.clearSelectedMapping());
      document.getElementById('btn-check').addEventListener('click', () => this.checkActiveReceipt());
      document.getElementById('btn-hint').addEventListener('click', () => this.useHint());
      document.getElementById('btn-restart').addEventListener('click', () => this.loadLevel(this.levelIdx));
      document.getElementById('btn-next').addEventListener('click', () => this.advanceLevel());
      document.getElementById('btn-next-modal').addEventListener('click', () => this.advanceLevel());
      document.getElementById('btn-restart-all').addEventListener('click', () => {
        this.score = 0;
        this.totalAttempts = 0;
        this.correctAttempts = 0;
        this.screenComplete.classList.add('hidden');
        this.loadLevel(0);
      });

      // Keyboard Controls
      window.addEventListener('keydown', (e) => {
        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
          if (e.code === 'Enter') {
            e.preventDefault();
            this.checkActiveReceipt();
          }
          return;
        }

        if (e.code === 'Escape') {
          if (!this.screenHow.classList.contains('hidden')) closeHow();
          else if (!this.screenWelcome.classList.contains('hidden')) return;
          else if (this.screenComplete.classList.contains('hidden')) this.togglePause();
          return;
        }

        if (!this.screenWelcome.classList.contains('hidden') || !this.screenHow.classList.contains('hidden')) return;

        if (e.code === 'KeyP') {
          e.preventDefault();
          this.togglePause();
          return;
        }

        if (this.paused || !this.screenComplete.classList.contains('hidden')) return;

        if (e.code === 'Digit1') {
          this.setActiveReceipt('A');
        } else if (e.code === 'Digit2') {
          this.setActiveReceipt('B');
        } else if (e.code === 'KeyH') {
          e.preventDefault();
          this.useHint();
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          this.loadLevel(this.levelIdx);
        } else if (e.code === 'ArrowRight') {
          e.preventDefault();
          this.stepCipherSelection(1);
        } else if (e.code === 'ArrowLeft') {
          e.preventDefault();
          this.stepCipherSelection(-1);
        } else if (e.code === 'Backspace') {
          e.preventDefault();
          this.clearSelectedMapping();
        } else if (e.code === 'Enter') {
          e.preventDefault();
          if (this.selectedCipher && this.tentativePlain) {
            this.confirmMapping();
          } else {
            this.checkActiveReceipt();
          }
        } else if (/^Key[A-Z]$/.test(e.code)) {
          this.selectPlainGuess(e.code.slice(3));
        }
      });

      // ArcadeVerse Hub Bridge
      window.addEventListener('message', (e) => {
        if (!e.data || typeof e.data !== 'object') return;
        if (e.data.type === 'ARCADEVERSE_PAUSE') this.togglePause(true);
        else if (e.data.type === 'ARCADEVERSE_RESUME') this.togglePause(false);
        else if (e.data.type === 'ARCADEVERSE_TEARDOWN') this.togglePause(true);
      });
    }

    togglePause(force) {
      this.paused = typeof force === 'boolean' ? force : !this.paused;
      this.screenPause.classList.toggle('hidden', !this.paused);
    }

    extractCipherLetters(receipt, plainToCipher) {
      const set = new Set();
      receipt.items.forEach((item) => {
        const encName = encryptText(item.name, plainToCipher);
        const encQty = encryptText(item.qtyWord, plainToCipher);
        for (const ch of encName + encQty) {
          if (ch >= 'A' && ch <= 'Z') set.add(ch);
        }
      });
      return Array.from(set).sort();
    }

    loadLevel(idx) {
      this.levelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
      const lv = LEVELS[this.levelIdx];

      this.confirmedMap = {};
      this.incorrectCipher = null;
      this.tentativePlain = null;
      this.receiptASolved = false;
      this.receiptBSolved = false;
      this.sharedUnlockedCount = 0;
      this.activeReceipt = 'A';

      this.cipherLettersA = this.extractCipherLetters(lv.receiptA, lv.mapping.plainToCipher);
      this.cipherLettersB = this.extractCipherLetters(lv.receiptB, lv.mapping.plainToCipher);
      this.allCipherLetters = Array.from(new Set([...this.cipherLettersA, ...this.cipherLettersB])).sort();
      this.selectedCipher = this.cipherLettersA[0] || null;

      this.qtyInputA.value = '';
      this.qtyInputA.disabled = false;
      this.qtyInputB.value = '';
      this.qtyInputB.disabled = false;
      this.btnNext.classList.add('hidden');
      this.screenComplete.classList.add('hidden');

      this.setFeedback(`Level ${lv.num}: Decode Receipt A and recover its target quantity first.`, 'normal');
      this.renderAll();
    }

    setActiveReceipt(which) {
      this.activeReceipt = which;
      this.recCardA.classList.toggle('active-receipt', which === 'A');
      this.recCardB.classList.toggle('active-receipt', which === 'B');
    }

    stepCipherSelection(dir) {
      if (this.allCipherLetters.length === 0) return;
      const cur = this.allCipherLetters.indexOf(this.selectedCipher);
      const next = cur < 0 ? 0 : (cur + dir + this.allCipherLetters.length) % this.allCipherLetters.length;
      this.selectedCipher = this.allCipherLetters[next];
      this.tentativePlain = null;
      this.incorrectCipher = null;
      this.renderMappingPanel();
    }

    selectCipherLetter(ch) {
      this.selectedCipher = ch;
      this.tentativePlain = null;
      this.incorrectCipher = null;
      this.renderMappingPanel();
    }

    selectPlainGuess(ch) {
      if (!this.selectedCipher) return;
      this.tentativePlain = ch;
      this.incorrectCipher = null;
      this.renderMappingPanel();
    }

    clearSelectedMapping() {
      if (!this.selectedCipher) return;
      if (this.confirmedMap[this.selectedCipher]) {
        delete this.confirmedMap[this.selectedCipher];
      }
      this.tentativePlain = null;
      this.incorrectCipher = null;
      this.setFeedback(`Cleared mapping for cipher letter "${this.selectedCipher}".`, 'normal');
      this.renderAll();
    }

    confirmMapping() {
      if (!this.selectedCipher || !this.tentativePlain) {
        this.setFeedback('Select both an encrypted letter and a guessed original letter.', 'error');
        return;
      }

      const lv = LEVELS[this.levelIdx];
      const expectedPlain = lv.mapping.cipherToPlain[this.selectedCipher];
      this.totalAttempts++;

      if (this.tentativePlain === expectedPlain) {
        this.correctAttempts++;
        this.confirmedMap[this.selectedCipher] = expectedPlain;
        this.incorrectCipher = null;
        this.score += 10;
        this.setFeedback(`Confirmed: ${this.selectedCipher} -> ${expectedPlain} (+10 pts)`, 'success');
        this.tentativePlain = null;

        // Auto-advance to next unknown cipher letter
        const nextUnknown = this.allCipherLetters.find((c) => !this.confirmedMap[c]);
        if (nextUnknown) this.selectedCipher = nextUnknown;
      } else {
        this.incorrectCipher = this.selectedCipher;
        this.score = Math.max(0, this.score - 5);
        this.setFeedback(`Incorrect guess: ${this.selectedCipher} does not decode to ${this.tentativePlain}. Try again.`, 'error');
      }

      this.renderAll();
    }

    isReceiptFullyDecoded(receipt) {
      const lv = LEVELS[this.levelIdx];
      const letters = this.extractCipherLetters(receipt, lv.mapping.plainToCipher);
      return letters.every((c) => this.confirmedMap[c] === lv.mapping.cipherToPlain[c]);
    }

    checkActiveReceipt() {
      const lv = LEVELS[this.levelIdx];

      if (this.activeReceipt === 'A' && !this.receiptASolved) {
        if (!this.isReceiptFullyDecoded(lv.receiptA)) {
          this.setFeedback('Decode all encrypted letters on Receipt A before submitting.', 'error');
          return;
        }
        const targetItem = lv.receiptA.items[lv.receiptA.targetItemIndex];
        const enteredQty = parseInt(this.qtyInputA.value, 10);
        if (enteredQty !== targetItem.qty) {
          this.totalAttempts++;
          this.setFeedback(`Incorrect quantity for ${targetItem.name} on Receipt A. Check the decoded quantity word and total!`, 'error');
          return;
        }

        // Receipt A Solved! Reveal ONLY the designated sharedPlainLetters onto Receipt B!
        this.totalAttempts++;
        this.correctAttempts++;
        this.receiptASolved = true;
        this.qtyInputA.disabled = true;
        this.score += 150; // 100 receipt + 50 quantity recovery

        let newlyShared = 0;
        lv.sharedPlainLetters.forEach((pChar) => {
          const cChar = lv.mapping.plainToCipher[pChar];
          if (cChar && !this.confirmedMap[cChar]) {
            this.confirmedMap[cChar] = pChar;
            newlyShared++;
          }
        });
        this.sharedUnlockedCount = lv.sharedPlainLetters.length;

        this.setActiveReceipt('B');
        const nextB = this.cipherLettersB.find((c) => !this.confirmedMap[c]);
        if (nextB) this.selectedCipher = nextB;

        this.setFeedback(
          `Receipt A solved (+150 pts)! Unlocked ${this.sharedUnlockedCount} shared substitutions (${lv.sharedPlainLetters.join(', ')}). Now deduce Receipt B!`,
          'success'
        );
        this.renderAll();
        return;
      }

      if (this.activeReceipt === 'B' && !this.receiptBSolved) {
        if (!this.isReceiptFullyDecoded(lv.receiptB)) {
          this.setFeedback('Receipt B still has unknown letters! Deduce the remaining mappings first.', 'error');
          return;
        }
        const targetItem = lv.receiptB.items[lv.receiptB.targetItemIndex];
        const enteredQty = parseInt(this.qtyInputB.value, 10);
        if (enteredQty !== targetItem.qty) {
          this.totalAttempts++;
          this.setFeedback(`Incorrect quantity for ${targetItem.name} on Receipt B. Check the decoded text and subtotal!`, 'error');
          return;
        }

        this.totalAttempts++;
        this.correctAttempts++;
        this.receiptBSolved = true;
        this.qtyInputB.disabled = true;
        this.score += 300; // 100 receipt + 50 qty + 150 both receipts bonus

        this.completeLevel();
      }
    }

    useHint() {
      const lv = LEVELS[this.levelIdx];
      const pool = this.activeReceipt === 'A' && !this.receiptASolved ? this.cipherLettersA : this.cipherLettersB;
      const unknown = pool.find((c) => !this.confirmedMap[c]) || this.allCipherLetters.find((c) => !this.confirmedMap[c]);
      if (!unknown) return;

      const plain = lv.mapping.cipherToPlain[unknown];
      this.confirmedMap[unknown] = plain;
      this.selectedCipher = unknown;
      this.tentativePlain = null;
      this.score = Math.max(0, this.score - 15);
      this.setFeedback(`Hint (-15 pts): Cipher "${unknown}" maps to "${plain}".`, 'normal');
      this.renderAll();
    }

    completeLevel() {
      this.btnNext.classList.remove('hidden');
      const isFinal = this.levelIdx === LEVELS.length - 1;
      const accuracy = this.totalAttempts > 0 ? Math.round((this.correctAttempts / this.totalAttempts) * 100) : 100;

      document.getElementById('comp-tag').textContent = isFinal ? 'ALL 5 AUDITS COMPLETE' : `LEVEL ${this.levelIdx + 1} CLEARED`;
      document.getElementById('comp-title').textContent = isFinal ? 'MASTER AUDITOR!' : 'RECEIPTS BALANCED!';
      document.getElementById('comp-sub').textContent = isFinal
        ? 'You decoded every connected receipt and recovered all hidden quantities.'
        : 'Both connected receipts decoded and verified.';
      document.getElementById('comp-score').textContent = this.score.toLocaleString();
      document.getElementById('comp-accuracy').textContent = `${accuracy}%`;
      document.getElementById('comp-mappings').textContent = String(Object.keys(this.confirmedMap).length);
      document.getElementById('comp-qtys').textContent = '2 / 2';

      document.getElementById('btn-next-modal').classList.toggle('hidden', isFinal);
      document.getElementById('btn-restart-all').classList.toggle('hidden', !isFinal);
      this.screenComplete.classList.remove('hidden');

      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'ARCADEVERSE_SCORE_SUBMIT',
          game: 'alphabet-receipt-swap',
          score: this.score
        }, '*');
      }
    }

    advanceLevel() {
      this.screenComplete.classList.add('hidden');
      if (this.levelIdx < LEVELS.length - 1) {
        this.loadLevel(this.levelIdx + 1);
      }
    }

    setFeedback(msg, type = 'normal') {
      this.feedbackBox.textContent = msg;
      this.feedbackBox.className = `feedback-box ${type === 'normal' ? '' : type}`;
    }

    decodeDisplay(plainText, plainToCipher) {
      const enc = encryptText(plainText, plainToCipher);
      return enc.split('').map((c) => this.confirmedMap[c] || '_').join(' ');
    }

    /* ===================================================================
       3. RENDERING
       =================================================================== */

    renderAll() {
      const lv = LEVELS[this.levelIdx];
      const unknownCount = this.allCipherLetters.filter((c) => !this.confirmedMap[c]).length;
      const solvedCount = (this.receiptASolved ? 1 : 0) + (this.receiptBSolved ? 1 : 0);

      this.hudLevelName.textContent = `Level ${lv.num}: ${lv.name}`;
      this.hudLevel.textContent = `${lv.num} / ${LEVELS.length}`;
      this.hudReceipts.textContent = `${solvedCount} / 2`;
      this.hudUnknown.textContent = String(unknownCount);
      this.hudScore.textContent = this.score.toLocaleString();
      this.sharedBadge.textContent = `SHARED: ${this.sharedUnlockedCount}`;

      if (!this.receiptASolved) {
        this.objectiveText.textContent = 'Step 1: Decode Receipt A and recover its target quantity to unlock shared substitutions.';
      } else if (!this.receiptBSolved) {
        this.objectiveText.textContent = 'Step 2: Use the unlocked shared clues + deduce remaining letters to solve Receipt B.';
      } else {
        this.objectiveText.textContent = 'Both receipts solved! Proceed to the next level.';
      }

      this.renderReceipt('A', lv.receiptA, lv, this.receiptASolved);
      this.renderReceipt('B', lv.receiptB, lv, this.receiptBSolved);
      this.renderMappingPanel();
    }

    renderReceipt(which, rec, lv, isSolved) {
      const card = which === 'A' ? this.recCardA : this.recCardB;
      const storeEl = document.getElementById(`rec-${which.toLowerCase()}-store`);
      const statusEl = document.getElementById(`rec-${which.toLowerCase()}-status`);
      const metaEl = document.getElementById(`rec-${which.toLowerCase()}-meta`);
      const itemsEl = which === 'A' ? this.recAItems : this.recBItems;
      const qtyLblEl = document.getElementById(`qty-item-${which.toLowerCase()}`);
      const totalEl = document.getElementById(`rec-${which.toLowerCase()}-total`);

      card.classList.toggle('solved-receipt', isSolved);
      storeEl.textContent = lv.store;
      statusEl.textContent = isSolved ? 'SOLVED' : which === 'A' ? 'DECODING' : 'CONNECTED';
      metaEl.textContent = `${rec.txn} | ${rec.date}`;

      let total = 0;
      itemsEl.innerHTML = '';
      rec.items.forEach((item, idx) => {
        const sub = item.qty * item.unitPrice;
        total += sub;
        const encName = encryptText(item.name, lv.mapping.plainToCipher);
        const encQty = encryptText(item.qtyWord, lv.mapping.plainToCipher);
        const decName = this.decodeDisplay(item.name, lv.mapping.plainToCipher);
        const decQty = this.decodeDisplay(item.qtyWord, lv.mapping.plainToCipher);

        const row = document.createElement('div');
        row.className = 'rec-item-row';
        const isTarget = idx === rec.targetItemIndex;
        row.innerHTML = `
          <div class="cipher-line">ENC: ${encName} (${encQty})</div>
          <div class="decoded-line">DEC: ${decName} (${decQty})</div>
          <div class="price-line">
            <span>Unit: $${item.unitPrice.toFixed(2)} x ${isTarget && !isSolved ? '?' : item.qty}</span>
            <strong>$${sub.toFixed(2)}</strong>
          </div>
        `;
        itemsEl.appendChild(row);
      });

      const targetItem = rec.items[rec.targetItemIndex];
      const targetEnc = encryptText(targetItem.name, lv.mapping.plainToCipher);
      qtyLblEl.textContent = this.isReceiptFullyDecoded(rec) ? targetItem.name : targetEnc;
      totalEl.textContent = `$${total.toFixed(2)}`;
    }

    renderMappingPanel() {
      this.selectedCipherBadge.textContent = this.selectedCipher ? `CIPHER: ${this.selectedCipher}` : 'NONE SELECTED';
      this.tentativeBadge.textContent = this.tentativePlain ? `GUESS: ${this.tentativePlain}` : 'GUESS: --';

      this.cipherLettersGrid.innerHTML = '';
      this.allCipherLetters.forEach((ch) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cipher-btn';

        const confirmed = this.confirmedMap[ch];
        if (confirmed) {
          btn.classList.add('confirmed');
        } else if (this.incorrectCipher === ch) {
          btn.classList.add('incorrect');
        } else if (this.selectedCipher === ch && this.tentativePlain) {
          btn.classList.add('tentative');
        }
        if (this.selectedCipher === ch) {
          btn.classList.add('selected');
        }

        const subTxt = confirmed ? confirmed : (this.selectedCipher === ch && this.tentativePlain ? this.tentativePlain : '?');
        btn.innerHTML = `<span>${ch}</span><span class="sub-map">${subTxt}</span>`;
        btn.addEventListener('click', () => this.selectCipherLetter(ch));
        this.cipherLettersGrid.appendChild(btn);
      });

      const plainBtns = this.plainAlphaGrid.querySelectorAll('.plain-btn');
      plainBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.plain === this.tentativePlain);
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new AlphabetReceiptSwapGame();
  });
})();

