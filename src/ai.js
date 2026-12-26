import {
  RANKS, cardValue, sumColumns, drawStock, takeDiscard, swapDrawn, releaseDrawn,
} from './game.js';

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const UNKNOWN_VALUE = mean(RANKS.map(cardValue));

const slotValue = (slot) => (slot.up ? cardValue(slot.card) : UNKNOWN_VALUE);

/** Expected score, valuing face-down cards at the deck average. */
const estimate = (grid) => sumColumns(grid, (a, b) =>
  (a.up && b.up && a.card[0] === b.card[0] ? 0 : slotValue(a) + slotValue(b)));

function bestSwap(grid, card) {
  const before = estimate(grid);
  return grid
    .map((slot, index) => ({
      index,
      gain: slot.cleared ? -Infinity : before - estimate(grid.with(index, { card, up: true })),
    }))
    .reduce((best, swap) => (swap.gain > best.gain ? swap : best));
}

export const setupFlips = () => [0, 1];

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

export function draw(game) {
  if (chooseDraw(game.grids[game.turn], game.discard.at(-1)) === 'discard') takeDiscard(game);
  else drawStock(game);
}

/** Places the drawn card, returning the position used or null if discarded. */
export function place(game) {
  const index = choosePlacement(game.grids[game.turn], game.drawn.card);
  if (index === null) releaseDrawn(game);
  else swapDrawn(game, index);
  return index;
}

export function playTurn(game) {
  draw(game);
  place(game);
}
