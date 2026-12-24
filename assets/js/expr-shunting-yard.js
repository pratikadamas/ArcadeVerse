(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeExprShuntingYard = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FUNCTIONS = {
    sin: { arity: 1, fn: Math.sin },
    cos: { arity: 1, fn: Math.cos },
    sqrt: { arity: 1, fn: function (x) { if (x < 0) throw new RangeError('sqrt domain error'); return Math.sqrt(x); } },
    abs: { arity: 1, fn: Math.abs },
    min: { arity: 2, fn: Math.min },
    max: { arity: 2, fn: Math.max }
  };

  var OPS = {
    '+': { prec: 1, assoc: 'L' },
    '-': { prec: 1, assoc: 'L' },
    '*': { prec: 2, assoc: 'L' },
    '/': { prec: 2, assoc: 'L' },
    '^': { prec: 3, assoc: 'R' },
    'u-': { prec: 4, assoc: 'R' }
  };

  function tokenize(expr) {
    if (typeof expr !== 'string' || !expr.trim()) {
      throw new SyntaxError('Expression must be a non-empty string');
    }
    var tokens = [];
    var i = 0;
    var prevType = 'START';

    while (i < expr.length) {
      var ch = expr[i];
      if (/\s/.test(ch)) { i++; continue; }

      if (/[0-9.]/.test(ch)) {
        var numStr = '';
        while (i < expr.length && /[0-9.]/.test(expr[i])) numStr += expr[i++];
        var val = Number(numStr);
        if (!Number.isFinite(val)) throw new SyntaxError('Invalid number: ' + numStr);
        tokens.push({ type: 'NUM', value: val });
        prevType = 'VAL';
        continue;
      }

      if (/[a-zA-Z_]/.test(ch)) {
        var id = '';
        while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) id += expr[i++];
        if (Object.prototype.hasOwnProperty.call(FUNCTIONS, id)) {
          tokens.push({ type: 'FUNC', value: id });
          prevType = 'FUNC';
        } else {
          tokens.push({ type: 'VAR', value: id });
          prevType = 'VAL';
        }
        continue;
      }

      if (ch === '(' || ch === ')' || ch === ',') {
        tokens.push({ type: ch === '(' ? 'LP' : (ch === ')' ? 'RP' : 'COMMA'), value: ch });
        prevType = ch === ')' ? 'VAL' : 'LP';
        i++;
        continue;
      }

      if ('+-*/^'.indexOf(ch) !== -1) {
        if (ch === '-' && (prevType === 'START' || prevType === 'OP' || prevType === 'LP')) {
          tokens.push({ type: 'OP', value: 'u-' });
        } else {
          tokens.push({ type: 'OP', value: ch });
        }
        prevType = 'OP';
        i++;
        continue;
      }

      throw new SyntaxError('Unexpected character: ' + ch);
    }

    return tokens;
  }

  function toRpn(tokens) {
    var out = [];
    var stack = [];

    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (t.type === 'NUM' || t.type === 'VAR') {
        out.push(t);
      } else if (t.type === 'FUNC') {
        stack.push(t);
      } else if (t.type === 'COMMA') {
        while (stack.length > 0 && stack[stack.length - 1].type !== 'LP') {
          out.push(stack.pop());
        }
        if (stack.length === 0) throw new SyntaxError('Misplaced comma or mismatched parentheses');
      } else if (t.type === 'OP') {
        var o1 = OPS[t.value];
        while (stack.length > 0) {
          var top = stack[stack.length - 1];
          if (top.type === 'OP') {
            var o2 = OPS[top.value];
            if ((o1.assoc === 'L' && o1.prec <= o2.prec) || (o1.assoc === 'R' && o1.prec < o2.prec)) {
              out.push(stack.pop());
              continue;
            }
          }
          break;
        }
        stack.push(t);
      } else if (t.type === 'LP') {
        stack.push(t);
      } else if (t.type === 'RP') {
        while (stack.length > 0 && stack[stack.length - 1].type !== 'LP') {
          out.push(stack.pop());
        }
        if (stack.length === 0) throw new SyntaxError('Mismatched parentheses');
        stack.pop();
        if (stack.length > 0 && stack[stack.length - 1].type === 'FUNC') {
          out.push(stack.pop());
        }
      }
    }

    while (stack.length > 0) {
      var rem = stack.pop();
      if (rem.type === 'LP' || rem.type === 'RP') throw new SyntaxError('Mismatched parentheses');
      out.push(rem);
    }
    return out;
  }

  function evaluate(expr, vars) {
    var env = vars || {};
    var rpn = toRpn(tokenize(expr));
    var stack = [];

    for (var i = 0; i < rpn.length; i++) {
      var t = rpn[i];
      if (t.type === 'NUM') {
        stack.push(t.value);
      } else if (t.type === 'VAR') {
        if (!Object.prototype.hasOwnProperty.call(env, t.value) || !Number.isFinite(env[t.value])) {
          throw new ReferenceError('Undefined or non-finite variable: ' + t.value);
        }
        stack.push(env[t.value]);
      } else if (t.type === 'FUNC') {
        var fSpec = FUNCTIONS[t.value];
        if (stack.length < fSpec.arity) throw new SyntaxError('Insufficient arguments for ' + t.value);
        var args = stack.splice(stack.length - fSpec.arity, fSpec.arity);
        stack.push(fSpec.fn.apply(null, args));
      } else if (t.type === 'OP') {
        if (t.value === 'u-') {
          if (stack.length < 1) throw new SyntaxError('Invalid unary negation');
          stack.push(-stack.pop());
        } else {
          if (stack.length < 2) throw new SyntaxError('Invalid binary operator ' + t.value);
          var b = stack.pop();
          var a = stack.pop();
          if (t.value === '+') stack.push(a + b);
          else if (t.value === '-') stack.push(a - b);
          else if (t.value === '*') stack.push(a * b);
          else if (t.value === '/') {
            if (b === 0) throw new RangeError('Division by zero');
            stack.push(a / b);
          } else if (t.value === '^') {
            stack.push(Math.pow(a, b));
          }
        }
      }
    }

    if (stack.length !== 1 || !Number.isFinite(stack[0])) {
      throw new SyntaxError('Malformed expression');
    }
    return stack[0];
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML =
      '<div class="esy-panel" role="region" aria-label="Shunting-Yard Expression Evaluator">' +
      '  <h3>Safe Shunting-Yard Expression Evaluator</h3>' +
      '  <input type="text" class="esy-input" value="2^3^2 + sqrt(16)" aria-label="Math expression">' +
      '  <div class="esy-result"></div>' +
      '</div>';
    var inputEl = container.querySelector('.esy-input');
    var resEl = container.querySelector('.esy-result');

    function update() {
      try {
        resEl.textContent = 'Result: ' + evaluate(inputEl.value, { x: 2, y: 3 });
      } catch (err) {
        resEl.textContent = 'Error: ' + err.message;
      }
    }

    inputEl.addEventListener('input', update);
    update();
    return { evaluate: evaluate };
  }

  return {
    tokenize: tokenize,
    toRpn: toRpn,
    evaluate: evaluate,
    mount: mount
  };
});
