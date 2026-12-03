/**
 * assets/js/regex-automaton-compiler.js
 * Regex to Thompson NFA & Subset Construction DFA Compiler and Stepper
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RegexCompiler = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Insert explicit concatenation operator '.' into regex string
  function insertExplicitConcat(regex) {
    let out = '';
    const isOperand = (c) => /[a-zA-Z0-9]/.test(c) || c === ')' || c === '*' || c === '+' || c === '?';
    const isNextOperand = (c) => /[a-zA-Z0-9]/.test(c) || c === '(';

    for (let i = 0; i < regex.length; i++) {
      const c = regex[i];
      out += c;
      if (i + 1 < regex.length) {
        const next = regex[i + 1];
        if (isOperand(c) && isNextOperand(next) && c !== '(' && next !== ')' && next !== '*' && next !== '+' && next !== '?' && next !== '|') {
          out += '.';
        }
      }
    }
    return out;
  }

  // Shunting-Yard parser to produce postfix notation
  function regexToPostfix(regex) {
    const formatted = insertExplicitConcat(regex);
    let postfix = '';
    const stack = [];
    const precedence = { '*': 3, '+': 3, '?': 3, '.': 2, '|': 1 };

    for (let i = 0; i < formatted.length; i++) {
      const c = formatted[i];
      if (/[a-zA-Z0-9]/.test(c)) {
        postfix += c;
      } else if (c === '(') {
        stack.push(c);
      } else if (c === ')') {
        while (stack.length > 0 && stack[stack.length - 1] !== '(') {
          postfix += stack.pop();
        }
        if (stack.length === 0) throw new Error('Unbalanced parentheses in regex');
        stack.pop(); // discard '('
      } else if (precedence[c] !== undefined) {
        while (
          stack.length > 0 &&
          stack[stack.length - 1] !== '(' &&
          precedence[stack[stack.length - 1]] >= precedence[c]
        ) {
          postfix += stack.pop();
        }
        stack.push(c);
      } else {
        throw new Error(`Unexpected character '${c}' in regex`);
      }
    }

    while (stack.length > 0) {
      const op = stack.pop();
      if (op === '(') throw new Error('Unbalanced parentheses in regex');
      postfix += op;
    }
    return postfix;
  }

  // Thompson NFA State
  let stateIdCounter = 0;
  class NfaState {
    constructor() {
      this.id = stateIdCounter++;
      this.transitions = []; // [ { symbol: 'a'|'epsilon', target: NfaState } ]
      this.isAccept = false;
    }

    addTransition(symbol, target) {
      this.transitions.push({ symbol, target });
    }
  }

  // Build Thompson NFA from postfix regex
  function buildThompsonNFA(postfix) {
    stateIdCounter = 0;
    const stack = [];

    for (let i = 0; i < postfix.length; i++) {
      const token = postfix[i];

      if (/[a-zA-Z0-9]/.test(token)) {
        const start = new NfaState();
        const end = new NfaState();
        start.addTransition(token, end);
        stack.push({ start, end });
      } else if (token === '.') {
        if (stack.length < 2) throw new Error('Malformed regex concatenation');
        const frag2 = stack.pop();
        const frag1 = stack.pop();
        frag1.end.addTransition('epsilon', frag2.start);
        stack.push({ start: frag1.start, end: frag2.end });
      } else if (token === '|') {
        if (stack.length < 2) throw new Error('Malformed regex alternation');
        const frag2 = stack.pop();
        const frag1 = stack.pop();
        const start = new NfaState();
        const end = new NfaState();
        start.addTransition('epsilon', frag1.start);
        start.addTransition('epsilon', frag2.start);
        frag1.end.addTransition('epsilon', end);
        frag2.end.addTransition('epsilon', end);
        stack.push({ start, end });
      } else if (token === '*') {
        if (stack.length < 1) throw new Error('Malformed regex Kleene star');
        const frag = stack.pop();
        const start = new NfaState();
        const end = new NfaState();
        start.addTransition('epsilon', frag.start);
        start.addTransition('epsilon', end);
        frag.end.addTransition('epsilon', frag.start);
        frag.end.addTransition('epsilon', end);
        stack.push({ start, end });
      } else if (token === '+') {
        if (stack.length < 1) throw new Error('Malformed regex plus');
        const frag = stack.pop();
        const start = new NfaState();
        const end = new NfaState();
        start.addTransition('epsilon', frag.start);
        frag.end.addTransition('epsilon', frag.start);
        frag.end.addTransition('epsilon', end);
        stack.push({ start, end });
      } else if (token === '?') {
        if (stack.length < 1) throw new Error('Malformed regex question mark');
        const frag = stack.pop();
        const start = new NfaState();
        const end = new NfaState();
        start.addTransition('epsilon', frag.start);
        start.addTransition('epsilon', end);
        frag.end.addTransition('epsilon', end);
        stack.push({ start, end });
      }
    }

    if (stack.length !== 1) throw new Error('Malformed regular expression');
    const finalNfa = stack.pop();
    finalNfa.end.isAccept = true;
    return finalNfa;
  }

  // Compute Epsilon Closure for a set of NFA states
  function getEpsilonClosure(stateSet) {
    const closure = new Set(stateSet);
    const worklist = Array.from(stateSet);

    while (worklist.length > 0) {
      const state = worklist.pop();
      for (const t of state.transitions) {
        if (t.symbol === 'epsilon' && !closure.has(t.target)) {
          closure.add(t.target);
          worklist.push(t.target);
        }
      }
    }
    return closure;
  }

  // Subset Construction: NFA -> DFA
  function nfaToDfa(nfa) {
    const initialClosure = getEpsilonClosure(new Set([nfa.start]));
    const dfaStates = [];
    const stateMap = new Map();

    function getKey(set) {
      return Array.from(set).map(s => s.id).sort((a, b) => a - b).join(',');
    }

    const startKey = getKey(initialClosure);
    const startDfa = {
      id: 0,
      nfaStates: initialClosure,
      isAccept: Array.from(initialClosure).some(s => s.isAccept),
      transitions: {} // symbol -> dfaStateId
    };

    dfaStates.push(startDfa);
    stateMap.set(startKey, startDfa);

    const queue = [startDfa];

    while (queue.length > 0) {
      const current = queue.shift();

      // Find all non-epsilon symbols from current NFA states
      const symbols = new Set();
      for (const s of current.nfaStates) {
        for (const t of s.transitions) {
          if (t.symbol !== 'epsilon') symbols.add(t.symbol);
        }
      }

      for (const sym of symbols) {
        const moveTargets = new Set();
        for (const s of current.nfaStates) {
          for (const t of s.transitions) {
            if (t.symbol === sym) moveTargets.add(t.target);
          }
        }

        const closure = getEpsilonClosure(moveTargets);
        if (closure.size === 0) continue;

        const key = getKey(closure);
        let targetDfa = stateMap.get(key);

        if (!targetDfa) {
          targetDfa = {
            id: dfaStates.length,
            nfaStates: closure,
            isAccept: Array.from(closure).some(s => s.isAccept),
            transitions: {}
          };
          dfaStates.push(targetDfa);
          stateMap.set(key, targetDfa);
          queue.push(targetDfa);
        }

        current.transitions[sym] = targetDfa.id;
      }
    }

    return dfaStates;
  }

  // Step-by-step DFA simulation for an input string
  function simulateDFA(dfaStates, inputString) {
    const history = [];
    let currentId = 0; // DFA start state is 0

    history.push({
      step: 0,
      char: '',
      currentState: currentId,
      accepted: dfaStates[currentId].isAccept,
      valid: true
    });

    for (let i = 0; i < inputString.length; i++) {
      const char = inputString[i];
      const curState = dfaStates[currentId];

      if (curState && curState.transitions[char] !== undefined) {
        currentId = curState.transitions[char];
        history.push({
          step: i + 1,
          char: char,
          currentState: currentId,
          accepted: dfaStates[currentId].isAccept,
          valid: true
        });
      } else {
        // Trap state
        history.push({
          step: i + 1,
          char: char,
          currentState: -1,
          accepted: false,
          valid: false
        });
        return {
          accepted: false,
          history
        };
      }
    }

    return {
      accepted: dfaStates[currentId] ? dfaStates[currentId].isAccept : false,
      history
    };
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="regex-compiler-workbench">
        <div class="rac-header">
          <div class="rac-title">Regex to Thompson NFA & DFA Automaton Compiler</div>
        </div>
        <div class="rac-input-card">
          <div class="rac-input-group">
            <label>Regular Expression Pattern</label>
            <input type="text" id="rac-regex-input" value="a(b|c)*d">
          </div>
          <div class="rac-input-group">
            <label>Test Input String</label>
            <input type="text" id="rac-string-input" value="abcbcd">
          </div>
        </div>
        <div class="rac-canvas-frame">
          <canvas id="rac-canvas" width="800" height="340" class="rac-canvas"></canvas>
        </div>
        <div class="rac-trace-bar">
          <div style="display:flex; gap:0.5rem;">
            <button class="rac-btn rac-btn-primary" id="rac-btn-step">Step Forward</button>
            <button class="rac-btn" id="rac-btn-reset">Reset Trace</button>
          </div>
          <div id="rac-status-pill" class="rac-status-pill rac-status-stepping">Step 0 / 6</div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#rac-canvas');
    const ctx = canvas.getContext('2d');
    const regexInput = container.querySelector('#rac-regex-input');
    const stringInput = container.querySelector('#rac-string-input');
    const stepBtn = container.querySelector('#rac-btn-step');
    const resetBtn = container.querySelector('#rac-btn-reset');
    const statusPill = container.querySelector('#rac-status-pill');

    let dfa = [];
    let simResult = { history: [], accepted: false };
    let currentStep = 0;

    function compile() {
      try {
        const postfix = regexToPostfix(regexInput.value.trim());
        const nfa = buildThompsonNFA(postfix);
        dfa = nfaToDfa(nfa);
        simResult = simulateDFA(dfa, stringInput.value.trim());
        currentStep = 0;
        updateUI();
      } catch (e) {
        statusPill.className = 'rac-status-pill rac-status-rejected';
        statusPill.textContent = e.message;
      }
    }

    function renderGraph() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!dfa || dfa.length === 0) return;

      const n = dfa.length;
      const radius = 24;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const ringRadius = Math.min(canvas.width, canvas.height) / 2 - 60;

      // Layout nodes on circle or line
      const positions = [];
      for (let i = 0; i < n; i++) {
        if (n === 1) {
          positions.push({ x: cx, y: cy });
        } else {
          const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
          positions.push({
            x: cx + ringRadius * Math.cos(angle),
            y: cy + ringRadius * Math.sin(angle)
          });
        }
      }

      // Draw transitions
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';

      for (let i = 0; i < n; i++) {
        const state = dfa[i];
        const p1 = positions[i];

        for (const [sym, targetId] of Object.entries(state.transitions)) {
          if (targetId >= 0 && targetId < n) {
            const p2 = positions[targetId];

            if (i === targetId) {
              // Self loop
              ctx.beginPath();
              ctx.arc(p1.x, p1.y - 25, 14, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillText(sym, p1.x, p1.y - 42);
            } else {
              // Arrow line
              ctx.beginPath();
              ctx.moveTo(p1.x, p1.y);
              ctx.lineTo(p2.x, p2.y);
              ctx.stroke();

              const midX = (p1.x + p2.x) / 2;
              const midY = (p1.y + p2.y) / 2;
              ctx.fillText(sym, midX + 6, midY - 6);
            }
          }
        }
      }

      // Active state from simulation
      const currentActiveId = (simResult.history[currentStep] && simResult.history[currentStep].valid)
        ? simResult.history[currentStep].currentState
        : -1;

      // Draw state nodes
      for (let i = 0; i < n; i++) {
        const p = positions[i];
        const state = dfa[i];
        const isActive = i === currentActiveId;

        ctx.fillStyle = isActive ? '#f59e0b' : '#1e293b';
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = state.isAccept ? '#22c55e' : '#64748b';
        ctx.lineWidth = state.isAccept ? 3 : 1.5;
        ctx.stroke();

        // Double circle for accept state
        if (state.isAccept) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius - 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Label
        ctx.fillStyle = isActive ? '#000000' : '#f8fafc';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`q${state.id}`, p.x, p.y + 4);
      }
    }

    function updateUI() {
      renderGraph();

      const totalSteps = simResult.history.length - 1;
      const stepData = simResult.history[currentStep];

      if (!stepData || !stepData.valid) {
        statusPill.className = 'rac-status-pill rac-status-rejected';
        statusPill.textContent = `Rejected (Trapped at step ${currentStep})`;
      } else if (currentStep === totalSteps) {
        if (stepData.accepted) {
          statusPill.className = 'rac-status-pill rac-status-accepted';
          statusPill.textContent = 'String Accepted (Final State q' + stepData.currentState + ')';
        } else {
          statusPill.className = 'rac-status-pill rac-status-rejected';
          statusPill.textContent = 'String Rejected (Non-accepting q' + stepData.currentState + ')';
        }
      } else {
        statusPill.className = 'rac-status-pill rac-status-stepping';
        statusPill.textContent = `Step ${currentStep} / ${totalSteps} (Consuming '${stringInput.value[currentStep] || ''}')`;
      }
    }

    regexInput.addEventListener('input', compile);
    stringInput.addEventListener('input', compile);

    stepBtn.addEventListener('click', () => {
      if (currentStep < simResult.history.length - 1) {
        currentStep++;
        updateUI();
      }
    });

    resetBtn.addEventListener('click', () => {
      currentStep = 0;
      updateUI();
    });

    compile();

    return {
      compile,
      getDfa: () => dfa
    };
  }

  return {
    insertExplicitConcat,
    regexToPostfix,
    buildThompsonNFA,
    getEpsilonClosure,
    nfaToDfa,
    simulateDFA,
    initWorkbench
  };
});
