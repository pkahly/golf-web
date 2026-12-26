import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseDraw, choosePlacement, playTurn, setupFlips } from '../src/ai.js';
import { createGame, flipInitial, nextRound, seededRng } from '../src/game.js';

const grid = (cards, up) => cards.split(' ').map((card, i) => ({ card, up: up.includes(i) }));

test('opens with cards in two different columns', () => {
  const [a, b] = setupFlips();
  assert.notEqual(a % 3, b % 3);
});

test('takes a discard that completes a column', () => {
  const g = grid('9S 3H 4D 8D 5C 6C', [0, 1]);
  assert.equal(chooseDraw(g, '9H'), 'discard');
  assert.equal(choosePlacement(g, '9H'), 3);
});

test('takes a two but leaves a queen', () => {
  const g = grid('9S 3H 4D 8D 5C 6C', [0, 1]);
  assert.equal(chooseDraw(g, '2H'), 'discard');
  assert.equal(chooseDraw(g, 'QH'), 'stock');
});

test('replaces its worst visible card', () => {
  assert.equal(choosePlacement(grid('QS 3H 4D 8D 5C 6C', [0, 1]), 'KH'), 0);
});

test('declines a card that would not help', () => {
  assert.equal(choosePlacement(grid('AS 3H 4D 8D 5C 6C', [0, 1]), 'QH'), null);
});

test('does not break a matched column', () => {
  assert.notEqual(choosePlacement(grid('QS 3H 4D QD 5C 6C', [0, 1, 3]), 'AH') % 3, 0);
});

test('does not pair twos', () => {
  assert.notEqual(choosePlacement(grid('2S 3H 4D 8D 5C 6C', [0, 1]), '2H'), 3);
});

test('decisions ignore the identity of face-down cards', () => {
  const a = grid('9S 3H KD KC KH KS', [0, 1]);
  const b = grid('9S 3H QD QC QH QS', [0, 1]);
  for (const card of ['AH', '4H', '5H', '6H', 'QH', 'KH']) {
    assert.equal(chooseDraw(a, card), chooseDraw(b, card));
    assert.equal(choosePlacement(a, card), choosePlacement(b, card));
  }
});

test('two computer players finish 100 full games', () => {
  for (let seed = 0; seed < 100; seed++) {
    const g = createGame({ rng: seededRng(seed) });
    let turns = 0;
    while (g.phase !== 'gameOver') {
      if (g.phase === 'roundOver') nextRound(g);
      if (g.phase === 'setup') for (const p of [0, 1]) for (const i of setupFlips()) flipInitial(g, p, i);
      playTurn(g);
      assert.ok(++turns < 2000, `seed ${seed} stalled`);
    }
    assert.equal(g.history.length, 9);
  }
});

test('never places a card in a cleared column', () => {
  const g = grid('KS AH AD KD 2C 2S', [0, 1, 2, 3, 4, 5]);
  assert.equal(choosePlacement(g, '2H'), 0);
  g[0].cleared = g[3].cleared = true;
  assert.equal(choosePlacement(g, '2H'), null);
});
