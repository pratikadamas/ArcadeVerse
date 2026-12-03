/**
 * Minimax Alpha-Beta and Zobrist Tree Search Visualizer
 * Searches Tic-Tac-Toe and 4x4 Connect boards with plain minimax, alpha-beta
 * pruning, or alpha-beta backed by a Zobrist transposition table, and shows the
 * expandable search tree with windows and cut-offs.
 * Pure Vanilla JS, no dependencies.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AlphaBetaTreeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const WIN = 1000;
  const MODES = ['minimax', 'alphabeta', 'zobrist'];
  const GAMES = {
    tictactoe: { label: 'Tic-Tac-Toe 3x3', size: 3, need: 3, gravity: false, maxDepth: 9 },
    four: { label: 'Tic-Tac-Toe 4x4', size: 4, need: 4, gravity: false, maxDepth: 6 },
    connect: { label: 'Connect-4 on 4x4', size: 4, need: 4, gravity: true, maxDepth: 8 }
  };
  const MARKS = ['', 'X', 'O'];

  function buildLines(size, need) {
    const lines = [];
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) {
        for (const [dr, dc] of directions) {
          const endRow = row + dr * (need - 1);
          const endColumn = column + dc * (need - 1);
          if (endRow >= size || endColumn < 0 || endColumn >= size) continue;
          lines.push(Array.from({ length: need }, (_, i) => (row + dr * i) * size + column + dc * i));
        }
      }
    }
    return lines;
  }

  /** Seeded generator so hashes are repeatable between runs and tests. */
  function createZobristKeys(cells, seed) {
    let state = seed >>> 0 || 1;
    const next = () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return state >>> 0;
    };
    return Array.from({ length: cells }, () => [
      null,
      { high: next(), low: next() },
      { high: next(), low: next() }
    ]);
  }

  class Board {
    constructor(gameId, cells) {
      this.rules = GAMES[gameId] || GAMES.tictactoe;
      const total = this.rules.size * this.rules.size;
      this.lines = buildLines(this.rules.size, this.rules.need);
      this.keys = createZobristKeys(total, 0x9e3779b9);
      this.cells = new Array(total).fill(0);
      this.high = 0;
      this.low = 0;
      this.filled = 0;
      (cells || []).forEach((player, index) => {
        if (player) this.place(index, player);
      });
    }

    get turn() {
      return this.filled % 2 === 0 ? 1 : 2;
    }

    get hash() {
      return (this.high >>> 0).toString(16) + ':' + (this.low >>> 0).toString(16);
    }

    toggle(index, player) {
      this.high ^= this.keys[index][player].high;
      this.low ^= this.keys[index][player].low;
    }

    place(index, player) {
      this.cells[index] = player;
      this.filled += 1;
      this.toggle(index, player);
    }

    undo(index) {
      this.toggle(index, this.cells[index]);
      this.cells[index] = 0;
      this.filled -= 1;
    }

    /** Centre cells first, which gives alpha-beta far more cut-offs. */
    moves() {
      const { size, gravity } = this.rules;
      const middle = (size - 1) / 2;
      const list = [];
      if (gravity) {
        for (let column = 0; column < size; column += 1) {
          for (let row = size - 1; row >= 0; row -= 1) {
            if (!this.cells[row * size + column]) {
              list.push(row * size + column);
              break;
            }
          }
        }
      } else {
        this.cells.forEach((value, index) => {
          if (!value) list.push(index);
        });
      }
      const distance = (index) =>
        Math.abs(Math.floor(index / size) - middle) + Math.abs((index % size) - middle);
      return list.sort((a, b) => distance(a) - distance(b) || a - b);
    }

    winner() {
      for (const line of this.lines) {
        const first = this.cells[line[0]];
        if (first && line.every((index) => this.cells[index] === first)) return first;
      }
      return 0;
    }

    /** Open lines weighted by how full they are, from player 1's side. */
    evaluate() {
      let score = 0;
      for (const line of this.lines) {
        let ones = 0;
        let twos = 0;
        for (const index of line) {
          if (this.cells[index] === 1) ones += 1;
          else if (this.cells[index] === 2) twos += 1;
        }
        if (ones && !twos) score += ones * ones;
        if (twos && !ones) score -= twos * twos;
      }
      return score;
    }

    label(index) {
      const { size, gravity } = this.rules;
      const column = String.fromCharCode(97 + (index % size));
      return gravity ? 'column ' + column : column + (size - Math.floor(index / size));
    }
  }

  /**
   * Scores are always from player 1's side, so player 1 maximises.
   * options: mode, depth, treeDepth (levels kept for display), nodeLimit.
   */
  function search(board, options) {
    const mode = MODES.indexOf(options.mode) === -1 ? 'alphabeta' : options.mode;
    const maxDepth = Math.max(1, Math.min(options.depth || board.rules.maxDepth, board.rules.maxDepth));
    const treeDepth = options.treeDepth === undefined ? 3 : options.treeDepth;
    const nodeLimit = options.nodeLimit || 2000000;
    const table = new Map();
    const stats = { nodes: 0, evaluations: 0, cutoffs: 0, pruned: 0, hits: 0, stored: 0, aborted: false };

    function leaf(value, node, reason) {
      stats.evaluations += 1;
      if (node) {
        node.value = value;
        node.reason = reason;
      }
      return value;
    }

    function visit(depth, alpha, beta, node, ply) {
      stats.nodes += 1;
      if (node) {
        node.alpha = alpha;
        node.beta = beta;
      }
      const winner = board.winner();
      if (winner) {
        // Faster wins score higher, so the search prefers them.
        const value = (winner === 1 ? 1 : -1) * (WIN - ply);
        return leaf(value, node, MARKS[winner] + ' wins');
      }
      if (board.filled === board.cells.length) return leaf(0, node, 'draw');
      if (depth === 0 || stats.nodes >= nodeLimit) {
        if (depth !== 0) stats.aborted = true;
        return leaf(board.evaluate(), node, 'heuristic');
      }

      const maximising = board.turn === 1;
      const originalAlpha = alpha;
      const originalBeta = beta;
      // The same cells at another ply would carry a different win distance.
      const key = board.hash + '/' + ply;
      if (mode === 'zobrist' && ply > 0) {
        const entry = table.get(key);
        if (entry && entry.depth === depth) {
          if (entry.flag === 'lower') alpha = Math.max(alpha, entry.value);
          if (entry.flag === 'upper') beta = Math.min(beta, entry.value);
          if (entry.flag === 'exact' || alpha >= beta) {
            stats.hits += 1;
            if (node) {
              node.value = entry.value;
              node.reason = 'table hit (' + entry.flag + ')';
            }
            return entry.value;
          }
        }
      }

      let best = maximising ? -Infinity : Infinity;
      let bestMove = null;
      const moves = board.moves();
      for (let i = 0; i < moves.length; i += 1) {
        const move = moves[i];
        let child = null;
        if (node && ply < treeDepth) {
          child = { move, label: MARKS[board.turn] + ' ' + board.label(move), children: [] };
          node.children.push(child);
        }
        board.place(move, board.turn);
        const value = visit(depth - 1, alpha, beta, child, ply + 1);
        board.undo(move);
        if (maximising ? value > best : value < best) {
          best = value;
          bestMove = move;
        }
        if (mode !== 'minimax') {
          if (maximising) alpha = Math.max(alpha, best);
          else beta = Math.min(beta, best);
          if (alpha >= beta && i < moves.length - 1) {
            stats.cutoffs += 1;
            stats.pruned += moves.length - i - 1;
            if (node && ply < treeDepth) {
              for (const skipped of moves.slice(i + 1)) {
                node.children.push({
                  move: skipped,
                  label: MARKS[board.turn] + ' ' + board.label(skipped),
                  children: [],
                  pruned: true
                });
              }
            }
            break;
          }
        }
      }

      if (mode === 'zobrist') {
        let flag = 'exact';
        if (best <= originalAlpha) flag = 'upper';
        else if (best >= originalBeta) flag = 'lower';
        table.set(key, { value: best, depth, flag, move: bestMove });
        stats.stored = table.size;
      }
      if (node) {
        node.value = best;
        node.bestMove = bestMove;
      }
      return best;
    }

    const tree = { move: null, label: 'Root', children: [] };
    let score = 0;
    if (board.winner() || board.filled === board.cells.length) {
      score = visit(0, -Infinity, Infinity, tree, 0);
    } else {
      score = visit(maxDepth, -Infinity, Infinity, tree, 0);
    }
    const bestMove = tree.bestMove === undefined ? null : tree.bestMove;
    return { mode, depth: maxDepth, score, bestMove, stats, tree };
  }

  function compare(board, depth) {
    return MODES.map((mode) => search(board, { mode, depth, treeDepth: 0 }));
  }

  function formatBound(value) {
    if (value === Infinity) return '+inf';
    if (value === -Infinity) return '-inf';
    return String(value);
  }

  function renderNode(node) {
    const item = document.createElement('li');
    let text = node.label;
    if (node.pruned) {
      text += ' pruned';
      item.className = 'abt-pruned';
    } else {
      text += ' = ' + node.value + '  [' + formatBound(node.alpha) + ', ' + formatBound(node.beta) + ']';
      if (node.reason) text += '  ' + node.reason;
    }
    if (!node.children.length) {
      item.textContent = text;
      return item;
    }
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = text;
    details.appendChild(summary);
    // Children are built on first open to keep large trees responsive.
    details.addEventListener('toggle', () => {
      if (!details.open || details.querySelector('ul')) return;
      const list = document.createElement('ul');
      node.children.forEach((child) => list.appendChild(renderNode(child)));
      details.appendChild(list);
    });
    item.appendChild(details);
    return item;
  }

  function createStudio(container) {
    const host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host) throw new Error('AlphaBetaTreeLab: container not found');
    const options = Object.keys(GAMES)
      .map((id) => '<option value="' + id + '">' + GAMES[id].label + '</option>').join('');
    host.innerHTML = [
      '<section class="abt-studio">',
      '<h2 class="abt-title">Alpha-Beta Search Tree Lab</h2>',
      '<div class="abt-toolbar">',
      '<label>Game <select class="abt-game">' + options + '</select></label>',
      '<label>Algorithm <select class="abt-mode">',
      '<option value="minimax">Minimax</option>',
      '<option value="alphabeta" selected>Alpha-Beta</option>',
      '<option value="zobrist">Alpha-Beta with Zobrist table</option>',
      '</select></label>',
      '<label>Depth <input class="abt-depth" type="number" min="1" value="5"></label>',
      '<button type="button" data-act="search">Search</button>',
      '<button type="button" data-act="move">Play best move</button>',
      '<button type="button" data-act="reset">Reset board</button>',
      '</div>',
      '<div class="abt-board" role="grid" aria-label="Board"></div>',
      '<p class="abt-message" role="status"></p>',
      '<table class="abt-table"><thead><tr><th>Algorithm</th><th>Score</th><th>Nodes</th>',
      '<th>Evaluations</th><th>Cut-offs</th><th>Table hits</th></tr></thead><tbody></tbody></table>',
      '<ul class="abt-tree" aria-label="Search tree"></ul>',
      '</section>'
    ].join('');

    const pick = (selector) => host.querySelector(selector);
    let board = new Board('tictactoe');
    let last = null;

    function depth() {
      const field = pick('.abt-depth');
      // Plain minimax on 4x4 grows too fast to run deep in the browser.
      const ceiling = board.rules.size === 4 && pick('.abt-mode').value === 'minimax'
        ? 5 : board.rules.maxDepth;
      const value = Math.max(1, Math.min(ceiling, Number.parseInt(field.value, 10) || 1));
      field.value = value;
      field.max = ceiling;
      return value;
    }

    function drawBoard() {
      const grid = pick('.abt-board');
      grid.style.gridTemplateColumns = 'repeat(' + board.rules.size + ', 3.5rem)';
      grid.innerHTML = '';
      const legal = board.winner() ? [] : board.moves();
      board.cells.forEach((value, index) => {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.textContent = MARKS[value];
        cell.dataset.cell = index;
        cell.disabled = legal.indexOf(index) === -1;
        cell.setAttribute('aria-label', board.label(index) + ' ' + (MARKS[value] || 'empty'));
        if (last && last.bestMove === index) cell.classList.add('abt-best');
        grid.appendChild(cell);
      });
    }

    function status() {
      const winner = board.winner();
      if (winner) return MARKS[winner] + ' has won.';
      if (board.filled === board.cells.length) return 'Draw.';
      return MARKS[board.turn] + ' to move. Hash ' + board.hash;
    }

    function clear() {
      last = null;
      pick('.abt-tree').innerHTML = '';
      pick('.abt-table tbody').innerHTML = '';
      drawBoard();
      pick('.abt-message').textContent = status();
    }

    function runSearch() {
      const limit = depth();
      const mode = pick('.abt-mode').value;
      last = search(board, { mode, depth: limit, treeDepth: 3 });
      const rows = [last];
      for (const other of MODES) {
        // Skip the slow unpruned run on deep 4x4 searches.
        if (other === mode || (other === 'minimax' && board.rules.size === 4 && limit > 5)) continue;
        rows.push(search(board, { mode: other, depth: limit, treeDepth: 0 }));
      }
      rows.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode));
      const body = pick('.abt-table tbody');
      body.innerHTML = '';
      for (const result of rows) {
        const row = body.insertRow();
        const s = result.stats;
        const name = result.mode + (s.aborted ? ' (node limit)' : '');
        for (const value of [name, result.score, s.nodes, s.evaluations, s.cutoffs, s.hits]) {
          row.insertCell().textContent = value;
        }
        if (result.mode === mode) row.className = 'abt-selected';
      }
      const tree = pick('.abt-tree');
      tree.innerHTML = '';
      const rootItem = renderNode(last.tree);
      tree.appendChild(rootItem);
      const details = rootItem.querySelector('details');
      if (details) details.open = true;
      drawBoard();
      const best = last.bestMove === null ? 'No move available.' : 'Best: ' + board.label(last.bestMove) + '.';
      pick('.abt-message').textContent = status() + ' ' + best;
    }

    const actions = {
      search: runSearch,
      move: () => {
        if (!last || last.bestMove === null) runSearch();
        if (last.bestMove === null) return;
        board.place(last.bestMove, board.turn);
        clear();
      },
      reset: () => {
        board = new Board(pick('.abt-game').value);
        clear();
      }
    };

    const onClick = (event) => {
      const cell = event.target.closest('[data-cell]');
      if (cell) {
        board.place(Number(cell.dataset.cell), board.turn);
        clear();
        return;
      }
      const button = event.target.closest('[data-act]');
      if (button) actions[button.dataset.act]();
    };
    const onChange = (event) => {
      if (event.target.classList.contains('abt-game')) actions.reset();
    };
    host.addEventListener('click', onClick);
    host.addEventListener('change', onChange);
    clear();

    return {
      destroy() {
        host.removeEventListener('click', onClick);
        host.removeEventListener('change', onChange);
        host.innerHTML = '';
      }
    };
  }

  return { WIN, MODES, GAMES, Board, buildLines, createZobristKeys, search, compare, createStudio };
}));
