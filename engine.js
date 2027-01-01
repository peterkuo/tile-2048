'use strict';

(function (root) {
  const SIZE = 4;

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str ?? 'tile-2048');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
  }

  function createRng(seedValue) {
    let a = typeof seedValue === 'number' ? (seedValue >>> 0) || 1 : hashSeed(seedValue);
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function todaySeed(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function spawnTile(board, rng) {
    const empties = [];
    for (let i = 0; i < 16; i++) if (board[i] === 0) empties.push(i);
    if (!empties.length) return -1;
    const idx = empties[Math.floor(rng() * empties.length)];
    board[idx] = rng() < 0.9 ? 2 : 4;
    return idx;
  }

  function createInitialState(options = {}) {
    const seed = options.seed ? String(options.seed) : todaySeed();
    const rng = createRng(seed);
    const board = new Int32Array(16);
    spawnTile(board, rng);
    spawnTile(board, rng);
    return {
      status: 'playing', // 'playing' | 'won' | 'gameover'
      endless: false,
      seed,
      score: 0,
      moves: 0,
      maxTile: Math.max(...board),
      board,
      lastSpawn: -1,
      mergedCells: [],
      history: [],
      events: [],
      _rng: rng
    };
  }

  function slideLine(line) {
    const compact = line.filter((v) => v !== 0);
    const out = [];
    let gained = 0;
    const mergedPos = [];
    for (let i = 0; i < compact.length; i++) {
      if (i + 1 < compact.length && compact[i] === compact[i + 1]) {
        const val = compact[i] * 2;
        out.push(val);
        gained += val;
        mergedPos.push(out.length - 1);
        i++;
      } else {
        out.push(compact[i]);
      }
    }
    while (out.length < SIZE) out.push(0);
    return { out, gained, mergedPos };
  }

  function canMove(board) {
    for (let i = 0; i < 16; i++) {
      if (board[i] === 0) return true;
      const r = Math.floor(i / SIZE), c = i % SIZE;
      if (c + 1 < SIZE && board[i] === board[i + 1]) return true;
      if (r + 1 < SIZE && board[i] === board[i + SIZE]) return true;
    }
    return false;
  }

  function move(state, dir) {
    if (state.status !== 'playing') return false;
    state.events = [];
    const prev = Array.from(state.board);
    const prevScore = state.score;
    let moved = false;
    let totalGain = 0;
    const mergedCells = [];

    for (let i = 0; i < SIZE; i++) {
      const indices = [];
      for (let j = 0; j < SIZE; j++) {
        if (dir === 'left') indices.push(i * SIZE + j);
        else if (dir === 'right') indices.push(i * SIZE + (SIZE - 1 - j));
        else if (dir === 'up') indices.push(j * SIZE + i);
        else if (dir === 'down') indices.push((SIZE - 1 - j) * SIZE + i);
      }
      const line = indices.map((idx) => state.board[idx]);
      const { out, gained, mergedPos } = slideLine(line);
      totalGain += gained;
      for (let j = 0; j < SIZE; j++) {
        if (state.board[indices[j]] !== out[j]) moved = true;
        state.board[indices[j]] = out[j];
      }
      for (const mp of mergedPos) mergedCells.push(indices[mp]);
    }

    if (!moved) {
      state.events.push({ type: 'blocked' });
      return false;
    }

    state.history.push({ board: prev, score: prevScore, moves: state.moves });
    if (state.history.length > 25) state.history.shift();

    state.score += totalGain;
    state.moves += 1;
    state.mergedCells = mergedCells;
    state.lastSpawn = spawnTile(state.board, state._rng);
    state.maxTile = Math.max(...state.board);

    if (totalGain > 0) state.events.push({ type: 'merge', gained: totalGain, maxTile: state.maxTile });
    else state.events.push({ type: 'slide' });

    if (!state.endless && state.maxTile >= 2048) {
      state.status = 'won';
      state.events.push({ type: 'won', score: state.score });
    } else if (!canMove(state.board)) {
      state.status = 'gameover';
      state.events.push({ type: 'gameover', score: state.score });
    }
    return true;
  }

  function undo(state) {
    if (!state.history.length) return false;
    const snap = state.history.pop();
    state.board = Int32Array.from(snap.board);
    state.score = snap.score;
    state.moves = snap.moves;
    state.maxTile = Math.max(...state.board);
    state.status = 'playing';
    state.lastSpawn = -1;
    state.mergedCells = [];
    state.events = [{ type: 'undo' }];
    return true;
  }

  function continueEndless(state) {
    if (state.status !== 'won') return false;
    state.endless = true;
    state.status = canMove(state.board) ? 'playing' : 'gameover';
    return true;
  }

  const api = {
    SIZE,
    todaySeed,
    createInitialState,
    canMove,
    move,
    undo,
    continueEndless
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Tile2048Engine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
