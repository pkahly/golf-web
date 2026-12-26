import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, flipCard, drawStock, takeDiscard, swapDrawn, releaseDrawn,
  nextRound, scoreGrid, cardValue, makeDeck, seededRng,
} from '../src/game.js';

const grid = (cards, up = [0, 1, 2, 3, 4, 5]) =>
  cards.split(' ').map((card, i) => ({ card, up: up.includes(i) }));

const ready = (options = {}) => createGame({ rng: seededRng(1), ...options });

function discardAndFlip(g, index) {
  drawStock(g);
  releaseDrawn(g);
  flipCard(g, index);
}

const allCards = (g) => [
  ...g.stock, ...g.discard, ...g.grids.flat().map((s) => s.card),
  ...(g.drawn ? [g.drawn.card] : []),
];

test('deck has 52 unique cards', () => {
  assert.equal(new Set(makeDeck()).size, 52);
});

test('card values', () => {
  const expected = { A: 1, 2: -2, 3: 3, 9: 9, T: 10, J: 10, Q: 10, K: 0 };
  for (const [rank, value] of Object.entries(expected)) assert.equal(cardValue(`${rank}S`), value);
});

test('matching columns score zero, including twos', () => {
  assert.equal(scoreGrid(grid('9S 2H KD 9D 2C 5C')), 5);
});

test('matching cards in a row do not cancel', () => {
  assert.equal(scoreGrid(grid('9S 9H 3D 4D 5C 6C')), 36);
});

test('deal gives six cards each with the top row face up, ready to draw', () => {
  const g = ready();
  for (const cards of g.grids) assert.deepEqual(cards.map((s) => s.up), [true, true, true, false, false, false]);
  assert.equal(g.stock.length, 39);
  assert.equal(g.discard.length, 1);
  assert.equal(g.phase, 'draw');
  assert.equal(g.turn, 0);
});

test('swapping places the drawn card face up and discards the old one', () => {
  const g = ready();
  const old = g.grids[0][5].card;
  drawStock(g);
  const { card } = g.drawn;
  swapDrawn(g, 5);
  assert.deepEqual(g.grids[0][5], { card, up: true });
  assert.equal(g.discard.at(-1), old);
  assert.equal(g.turn, 1);
  assert.equal(g.phase, 'draw');
});

test('discarding a stock card requires turning over a card to end the turn', () => {
  const g = ready();
  drawStock(g);
  const { card } = g.drawn;
  releaseDrawn(g);
  assert.equal(g.discard.at(-1), card);
  assert.equal(g.drawn, null);
  assert.equal(g.turn, 0);
  assert.equal(g.phase, 'flip');
  assert.throws(() => drawStock(g));
  assert.throws(() => flipCard(g, 0), 'already face up');
  assert.throws(() => flipCard(g, 6), 'invalid position');
  flipCard(g, 4);
  assert.equal(g.grids[0][4].up, true);
  assert.equal(g.turn, 1);
  assert.equal(g.phase, 'draw');
});

test('cannot turn over a card without discarding', () => {
  const g = ready();
  assert.throws(() => flipCard(g, 4));
  drawStock(g);
  assert.throws(() => flipCard(g, 4));
});

test('turning over the last face-down card starts the last turn', () => {
  const g = ready();
  g.grids[0] = grid('AS 3S 4S 5S 6S 7S', [0, 1, 2, 3, 4]);
  discardAndFlip(g, 5);
  assert.equal(g.closer, 0);
  assert.equal(g.phase, 'draw');
});

test('putting back a taken discard does not end the turn', () => {
  const g = ready();
  const top = g.discard.at(-1);
  takeDiscard(g);
  releaseDrawn(g);
  assert.equal(g.discard.at(-1), top);
  assert.equal(g.turn, 0);
  assert.equal(g.phase, 'draw');
});

test('cannot draw twice, or swap without drawing', () => {
  const g = ready();
  assert.throws(() => swapDrawn(g, 0));
  drawStock(g);
  assert.throws(() => drawStock(g));
  assert.throws(() => takeDiscard(g));
});

test('swap rejects an invalid position', () => {
  const g = ready();
  drawStock(g);
  assert.throws(() => swapDrawn(g, 6));
});

test('empty stock is refilled from the discards, keeping the top card', () => {
  const g = ready();
  g.discard = [...g.stock, ...g.discard];
  g.stock = [];
  const top = g.discard.at(-1);
  drawStock(g);
  assert.deepEqual(g.discard, [top]);
  assert.equal(g.stock.length, 38);
  assert.equal(new Set(allCards(g)).size, 52);
});

function closeRound(g) {
  const closer = g.turn;
  g.grids[closer] = grid('AS 3S 4S 5S 6S 7S', [0, 1, 2, 3, 4]);
  g.grids[1 - closer] = grid('AH 3H 4H 5H 6H 7H', [0, 1]);
  drawStock(g);
  g.drawn.card = 'KS';
  swapDrawn(g, 5);
}

test('opponent gets one final turn, then all cards are revealed and scored', () => {
  const g = ready();
  closeRound(g);
  assert.equal(g.closer, 0);
  assert.equal(g.phase, 'draw');
  discardAndFlip(g, 5);
  assert.equal(g.phase, 'roundOver');
  assert.ok(g.grids.flat().every((s) => s.up));
  assert.deepEqual(g.history, [[19, 26]]);
  assert.deepEqual(g.totals, [19, 26]);
});

test('next round redeals and alternates the starting player', () => {
  const g = ready();
  closeRound(g);
  discardAndFlip(g, 5);
  nextRound(g);
  assert.equal(g.round, 2);
  assert.equal(g.phase, 'draw');
  assert.equal(g.closer, null);
  assert.equal(g.turn, 1);
  assert.equal(new Set(allCards(g)).size, 52);
});

test('game ends after the last round', () => {
  const g = ready({ rounds: 1 });
  closeRound(g);
  discardAndFlip(g, 5);
  assert.equal(g.phase, 'gameOver');
  assert.throws(() => nextRound(g));
});

test('a game lasts nine rounds by default', () => {
  assert.equal(createGame().rounds, 9);
});

const clearedAt = (g, player) => g.grids[player].flatMap((s, i) => (s.cleared ? [i] : []));

test('completing a matching column clears it and locks its positions', () => {
  const g = ready();
  g.grids[0] = grid('9S 3H 4D 8D 5C 6C', [0, 1]);
  drawStock(g);
  g.drawn.card = '9H';
  swapDrawn(g, 3);
  assert.deepEqual(clearedAt(g, 0), [0, 3]);
  assert.equal(g.discard.at(-1), '8D');
  discardAndFlip(g, 5);
  drawStock(g);
  assert.throws(() => swapDrawn(g, 0));
  assert.throws(() => swapDrawn(g, 3));
  assert.equal(g.phase, 'place');
});

test('a face-down match is not cleared or hinted at', () => {
  const g = ready();
  g.grids[0] = grid('9S 3H 4D 9D 5C 6C', [0, 1]);
  drawStock(g);
  swapDrawn(g, 2);
  assert.deepEqual(clearedAt(g, 0), []);
});

test('turning over a match clears the column', () => {
  const g = ready();
  g.grids[0] = grid('9S 3H 4D 9D 5C 6C', [0, 1, 2]);
  discardAndFlip(g, 3);
  assert.deepEqual(clearedAt(g, 0), [0, 3]);
});

test('matches revealed at the end of a round are cleared and score zero', () => {
  const g = ready();
  g.grids[0] = grid('AS 3S 4S 5S 6S 7S', [0, 1, 2, 3, 4]);
  g.grids[1] = grid('AH 3H 4H AD 6H 7H', [0, 1]);
  drawStock(g);
  g.drawn.card = 'KS';
  swapDrawn(g, 5);
  discardAndFlip(g, 5);
  assert.deepEqual(clearedAt(g, 1), [0, 3]);
  assert.deepEqual(g.history, [[19, 20]]);
});

test('score counts only face-up cards', () => {
  assert.equal(scoreGrid(grid('9S 3H 4D 8D 5C 6C', [])), 0);
  assert.equal(scoreGrid(grid('9S 3H 4D 8D 5C 6C', [0, 4])), 14);
  assert.equal(scoreGrid(grid('9S 3H 4D 9D 5C 6C', [0, 1])), 12);
  assert.equal(scoreGrid(grid('9S 3H 4D 9D 5C 6C', [0, 1, 3])), 3);
});
