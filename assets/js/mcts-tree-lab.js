/**
 * assets/js/mcts-tree-lab.js
 * Monte Carlo Tree Search (MCTS) UCB1 Playout Simulator (Connect-4 & Hex)
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MctsLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // UCB1 selection formula
  function calculateUCB1(wins, visits, parentVisits, c = 1.414) {
    if (visits === 0) return Infinity; // unvisited nodes have infinite exploration priority
    const exploitation = wins / visits;
    const exploration = c * Math.sqrt(Math.log(parentVisits) / visits);
    return exploitation + exploration;
  }

  // Connect-4 Environment (7 cols, 6 rows)
  class Connect4Board {
    constructor() {
      this.cols = 7;
      this.rows = 6;
      this.grid = new Int8Array(this.cols * this.rows); // 0: empty, 1: P1, 2: P2
      this.turn = 1;
      this.winner = 0; // 0: ongoing, 1: P1, 2: P2, 3: draw
    }

    clone() {
      const copy = new Connect4Board();
      copy.grid.set(this.grid);
      copy.turn = this.turn;
      copy.winner = this.winner;
      return copy;
    }

    getLegalMoves() {
      if (this.winner !== 0) return [];
      const moves = [];
      for (let c = 0; c < this.cols; c++) {
        if (this.grid[c] === 0) { // top cell empty
          moves.push(c);
        }
      }
      return moves;
    }

    makeMove(col) {
      if (col < 0 || col >= this.cols || this.grid[col] !== 0 || this.winner !== 0) {
        return false;
      }

      // Drop piece to bottom-most empty row
      let targetRow = this.rows - 1;
      while (targetRow >= 0 && this.grid[targetRow * this.cols + col] !== 0) {
        targetRow--;
      }

      this.grid[targetRow * this.cols + col] = this.turn;
      this.checkWin(targetRow, col);

      if (this.winner === 0) {
        if (this.getLegalMoves().length === 0) {
          this.winner = 3; // Draw
        } else {
          this.turn = this.turn === 1 ? 2 : 1;
        }
      }
      return true;
    }

    checkWin(r, c) {
      const player = this.grid[r * this.cols + c];
      const directions = [
        [0, 1],  // Horizontal
        [1, 0],  // Vertical
        [1, 1],  // Diagonal /
        [1, -1]  // Diagonal \
      ];

      for (const [dr, dc] of directions) {
        let count = 1;
        // Check forward
        let step = 1;
        while (true) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols && this.grid[nr * this.cols + nc] === player) {
            count++;
            step++;
          } else break;
        }
        // Check backward
        step = 1;
        while (true) {
          const nr = r - dr * step;
          const nc = c - dc * step;
          if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols && this.grid[nr * this.cols + nc] === player) {
            count++;
            step++;
          } else break;
        }

        if (count >= 4) {
          this.winner = player;
          return;
        }
      }
    }
  }

  // MCTS Node
  class MctsNode {
    constructor(state, move = null, parent = null) {
      this.state = state; // board clone
      this.move = move;
      this.parent = parent;
      this.children = [];
      this.untriedMoves = state.getLegalMoves();
      this.visits = 0;
      this.wins = 0;
    }

    isFullyExpanded() {
      return this.untriedMoves.length === 0;
    }

    isTerminal() {
      return this.state.winner !== 0;
    }

    selectChild(c = 1.414) {
      let bestScore = -Infinity;
      let bestChild = null;

      for (const child of this.children) {
        const ucb1 = calculateUCB1(child.wins, child.visits, this.visits, c);
        if (ucb1 > bestScore) {
          bestScore = ucb1;
          bestChild = child;
        }
      }
      return bestChild;
    }

    expand() {
      const move = this.untriedMoves.pop();
      const nextState = this.state.clone();
      nextState.makeMove(move);
      const child = new MctsNode(nextState, move, this);
      this.children.push(child);
      return child;
    }

    simulate(maxPlayoutDepth = 50) {
      let temp = this.state.clone();
      let depth = 0;

      while (temp.winner === 0 && depth < maxPlayoutDepth) {
        const moves = temp.getLegalMoves();
        if (moves.length === 0) break;
        const randomMove = moves[Math.floor(Math.random() * moves.length)];
        temp.makeMove(randomMove);
        depth++;
      }
      return temp.winner;
    }

    backpropagate(winner) {
      let node = this;
      while (node) {
        node.visits++;
        // Winner matches the parent's turn who chose this move
        if (node.parent) {
          if (winner === node.parent.state.turn) {
            node.wins += 1.0;
          } else if (winner === 3) {
            node.wins += 0.5; // Draw
          }
        }
        node = node.parent;
      }
    }
  }

  // MCTS Agent
  class MctsAgent {
    constructor(explorationC = 1.414) {
      this.explorationC = explorationC;
      this.root = null;
    }

    init(board) {
      this.root = new MctsNode(board.clone());
    }

    stepPlayout() {
      if (!this.root || this.root.isTerminal()) return;

      // 1. Selection
      let node = this.root;
      while (node.isFullyExpanded() && !node.isTerminal()) {
        node = node.selectChild(this.explorationC);
        if (!node) break;
      }

      // 2. Expansion
      if (!node.isTerminal() && !node.isFullyExpanded()) {
        node = node.expand();
      }

      // 3. Rollout / Simulation
      const winner = node.simulate();

      // 4. Backpropagation
      node.backpropagate(winner);
    }

    runSimulations(count = 100) {
      for (let i = 0; i < count; i++) {
        this.stepPlayout();
      }
    }

    getBestMove() {
      if (!this.root || this.root.children.length === 0) {
        const legal = this.root ? this.root.state.getLegalMoves() : [];
        return legal[0] !== undefined ? legal[0] : null;
      }

      // Most visited child (robust child strategy)
      let bestVisits = -1;
      let bestMove = null;

      for (const child of this.root.children) {
        if (child.visits > bestVisits) {
          bestVisits = child.visits;
          bestMove = child.move;
        }
      }
      return bestMove;
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="mcts-workbench">
        <div class="mcts-header">
          <div class="mcts-title">Monte Carlo Tree Search (MCTS) UCB1 Simulator</div>
        </div>
        <div class="mcts-grid">
          <div class="mcts-card">
            <div class="mcts-card-title">Connect-4 Board (Player 1 vs MCTS AI)</div>
            <div class="mcts-canvas-box">
              <canvas id="mcts-board-canvas" width="420" height="360" class="mcts-canvas"></canvas>
            </div>
            <div class="mcts-btn-row">
              <button class="mcts-btn mcts-btn-primary" id="mcts-btn-ai">MCTS AI Move</button>
              <button class="mcts-btn" id="mcts-btn-sim10">Simulate 50 Playouts</button>
              <button class="mcts-btn" id="mcts-btn-reset">Reset Board</button>
            </div>
          </div>
          <div class="mcts-card">
            <div class="mcts-card-title">MCTS Root Search Branches (Column Candidates)</div>
            <div class="mcts-tree-stats" id="mcts-branch-list">
              Root Playouts: 0
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#mcts-board-canvas');
    const ctx = canvas.getContext('2d');
    const branchList = container.querySelector('#mcts-branch-list');
    const aiBtn = container.querySelector('#mcts-btn-ai');
    const sim10Btn = container.querySelector('#mcts-btn-sim10');
    const resetBtn = container.querySelector('#mcts-btn-reset');

    const board = new Connect4Board();
    const agent = new MctsAgent(1.414);
    agent.init(board);

    const cellW = canvas.width / board.cols;
    const cellH = canvas.height / board.rows;

    function renderBoard() {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let r = 0; r < board.rows; r++) {
        for (let c = 0; c < board.cols; c++) {
          const val = board.grid[r * board.cols + c];
          const cx = c * cellW + cellW / 2;
          const cy = r * cellH + cellH / 2;
          const rad = Math.min(cellW, cellH) * 0.4;

          ctx.fillStyle = '#020617';
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();

          if (val === 1) {
            ctx.fillStyle = '#ef4444'; // P1 Red
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fill();
          } else if (val === 2) {
            ctx.fillStyle = '#eab308'; // P2 Yellow
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      renderBranchStats();
    }

    function renderBranchStats() {
      if (!agent.root) return;
      let html = `<div><strong>Total Root Simulations:</strong> ${agent.root.visits}</div><hr style="border:0; border-top:1px solid var(--mcts-border); margin:0.3rem 0;">`;

      const children = [...agent.root.children].sort((a, b) => b.visits - a.visits);
      if (children.length === 0) {
        html += `<div>(No playouts run for current position)</div>`;
      } else {
        for (const ch of children) {
          const winRate = ch.visits > 0 ? (ch.wins / ch.visits * 100).toFixed(1) : 0;
          const ucb1 = calculateUCB1(ch.wins, ch.visits, agent.root.visits, agent.explorationC).toFixed(3);
          const barWidth = Math.min(100, Math.round((ch.visits / agent.root.visits) * 100));

          html += `
            <div style="margin-bottom:0.4rem;">
              <div style="display:flex; justify-content:space-between;">
                <span>Col ${ch.move}: ${ch.visits} visits (${winRate}% wins)</span>
                <span>UCB1: ${ucb1}</span>
              </div>
              <div class="mcts-branch-bar">
                <div class="mcts-bar-fill" style="width: ${barWidth}%;"></div>
              </div>
            </div>
          `;
        }
      }
      branchList.innerHTML = html;
    }

    canvas.addEventListener('click', (e) => {
      if (board.winner !== 0 || board.turn !== 1) return;
      const rect = canvas.getBoundingClientRect();
      const col = Math.floor((e.clientX - rect.left) / cellW);
      if (board.makeMove(col)) {
        agent.init(board);
        renderBoard();
      }
    });

    aiBtn.addEventListener('click', () => {
      if (board.winner !== 0) return;
      agent.runSimulations(150);
      const bestMove = agent.getBestMove();
      if (bestMove !== null) {
        board.makeMove(bestMove);
        agent.init(board);
        renderBoard();
      }
    });

    sim10Btn.addEventListener('click', () => {
      if (board.winner !== 0) return;
      agent.runSimulations(50);
      renderBoard();
    });

    resetBtn.addEventListener('click', () => {
      board.grid.fill(0);
      board.turn = 1;
      board.winner = 0;
      agent.init(board);
      renderBoard();
    });

    renderBoard();

    return {
      board,
      agent
    };
  }

  return {
    calculateUCB1,
    Connect4Board,
    MctsNode,
    MctsAgent,
    initWorkbench
  };
});
