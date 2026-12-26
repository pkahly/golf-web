import {
  RANKS, cardValue, isMatch, sumColumns, drawStock, takeDiscard, swapDrawn, releaseDrawn, flipCard,
} from './game.js';

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const UNKNOWN_VALUE = mean(RANKS.map(cardValue));

const slotValue = (slot) => (slot.up ? cardValue(slot.card) : UNKNOWN_VALUE);

/** Expected score, valuing face-down cards at the deck average. */
const estimate = (grid) => sumColumns(grid, (a, b) =>
  (isMatch(a, b) ? 0 : slotValue(a) + slotValue(b)));

/** Expected improvement from having `card` face up at `index`. */
const gainAt = (grid, index, card) => estimate(grid) - estimate(grid.with(index, { card, up: true }));

/** Returns the position with the highest gain, skipping those where `allowed` is false. */
const bestMove = (grid, allowed, gainOf) => grid
  .map((slot, index) => ({ index, gain: allowed(slot) ? gainOf(index) : -Infinity }))
  .reduce((best, move) => (move.gain > best.gain ? move : best));

const bestSwap = (grid, card) =>
  bestMove(grid, (slot) => !slot.cleared, (index) => gainAt(grid, index, card));

/** Takes the discard only when it beats the average gain from a random card. */
export function chooseDraw(grid, discardTop) {
  const { gain } = bestSwap(grid, discardTop);
  const stockGain = mean(RANKS.map((rank) => Math.max(0, bestSwap(grid, rank).gain)));
  return gain > 0 && gain >= stockGain ? 'discard' : 'stock';
}

/** Returns the position to replace, or null to discard the card. */
export function choosePlacement(grid, card) {
  const { index, gain } = bestSwap(grid, card);
  return gain > 0 ? index : null;
}

/** Returns the face-down position with the best average result when turned over. */
export const chooseFlip = (grid) =>
  bestMove(grid, (slot) => !slot.up, (index) => mean(RANKS.map((rank) => gainAt(grid, index, rank)))).index;

export function draw(game) {
  if (chooseDraw(game.grids[game.turn], game.discard.at(-1)) === 'discard') takeDiscard(game);
  else drawStock(game);
}

/** Swaps in the drawn card, or discards it and turns one over. Returns the changed position. */
export function place(game) {
  const grid = game.grids[game.turn];
  const index = choosePlacement(grid, game.drawn.card);
  if (index !== null) {
    swapDrawn(game, index);
    return index;
  }
  releaseDrawn(game);
  const flipped = chooseFlip(grid);
  flipCard(game, flipped);
  return flipped;
}

export function playTurn(game) {
  draw(game);
  place(game);
}
