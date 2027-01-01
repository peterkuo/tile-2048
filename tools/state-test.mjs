import test from 'node:test';
import assert from 'node:assert/strict';
import E from '../engine.js';

test('merges equal tiles once per slide and supports undo', () => {
  const s = E.createInitialState({ seed: 'merge-test' });
  s.board = Int32Array.from([2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(E.move(s, 'left'), true);
  assert.equal(s.board[0], 4);
  assert.equal(s.board[1], 4);
  assert.equal(s.score, 8);
  assert.equal(E.undo(s), true);
  assert.equal(s.board[0], 2);
  assert.equal(s.score, 0);
});

test('reaching 2048 sets won status and allows endless continuation', () => {
  const s = E.createInitialState({ seed: 'win-test' });
  s.board = Int32Array.from([1024, 1024, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  E.move(s, 'left');
  assert.equal(s.status, 'won');
  assert.equal(E.continueEndless(s), true);
  assert.equal(s.status, 'playing');
  assert.equal(s.endless, true);
});
