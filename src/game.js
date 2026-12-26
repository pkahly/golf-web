export const RANKS = [...'A23456789TJQK'];
const SUITS = [...'SHDC'];
const SPECIAL_VALUES = { A: 1, 2: -2, T: 10, J: 10, Q: 10, K: 0 };

export const COLUMNS = 3;
export const GRID_SIZE = 6;
export const INITIAL_FLIPS = 2;

export const makeDeck = () => SUITS.flatMap((suit) => RANKS.map((rank) => rank + suit));
export const cardValue = ([rank]) => SPECIAL_VALUES[rank] ?? Number(rank);

/** Deterministic random source (mulberry32) for reproducible games. */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function shuffle(cards, rng) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

/** Sums column scores; `scoreColumn` receives the top and bottom slots. */
export function sumColumns(grid, scoreColumn) {
  let total = 0;
  for (let i = 0; i < COLUMNS; i++) total += scoreColumn(grid[i], grid[i + COLUMNS]);
  return total;
}

export const isMatch = (a, b) => a.up && b.up && a.card[0] === b.card[0];

const faceUpValue = (slot) => (slot.up ? cardValue(slot.card) : 0);

/** Scores the face-up cards. */
export const scoreGrid = (grid) => sumColumns(grid, (a, b) =>
  (isMatch(a, b) ? 0 : faceUpValue(a) + faceUpValue(b)));

/** Clears face-up matching columns. Cleared slots keep their cards but are out of play. */
function clearMatches(grid) {
  for (let i = 0; i < COLUMNS; i++) {
    const [a, b] = [grid[i], grid[i + COLUMNS]];
    if (isMatch(a, b)) a.cleared = b.cleared = true;
  }
}

const allUp = (grid) => grid.every((slot) => slot.up);

function assertPhase(game, phase) {
  if (game.phase !== phase) throw new Error(`Expected phase ${phase}, but it is ${game.phase}`);
}

function assertSlot(index) {
  if (!Number.isInteger(index) || index < 0 || index >= GRID_SIZE) {
    throw new Error(`Invalid position ${index}`);
  }
}

function deal(game) {
  const deck = shuffle(makeDeck(), game.rng);
  game.grids = [0, 1].map(() => deck.splice(0, GRID_SIZE).map((card) => ({ card, up: false })));
  game.discard = [deck.pop()];
  game.stock = deck;
  game.drawn = null;
  game.closer = null;
  game.turn = (game.round - 1) % 2;
  game.phase = 'setup';
}

export function createGame({ rounds = 9, rng = Math.random } = {}) {
  const game = { rounds, rng, round: 1, totals: [0, 0], history: [] };
  deal(game);
  return game;
}

export const flipsLeft = (game, player) =>
  INITIAL_FLIPS - game.grids[player].filter((slot) => slot.up).length;

export function flipInitial(game, player, index) {
  assertPhase(game, 'setup');
  assertSlot(index);
  const slot = game.grids[player][index];
  if (slot.up || flipsLeft(game, player) <= 0) throw new Error('Card cannot be flipped');
  slot.up = true;
  clearMatches(game.grids[player]);
  if (flipsLeft(game, 0) === 0 && flipsLeft(game, 1) === 0) game.phase = 'draw';
}

export function drawStock(game) {
  assertPhase(game, 'draw');
  if (game.stock.length === 0) game.stock = shuffle(game.discard.splice(0, game.discard.length - 1), game.rng);
  game.drawn = { card: game.stock.pop(), from: 'stock' };
  game.phase = 'place';
}

export function takeDiscard(game) {
  assertPhase(game, 'draw');
  game.drawn = { card: game.discard.pop(), from: 'discard' };
  game.phase = 'place';
}

export function swapDrawn(game, index) {
  assertPhase(game, 'place');
  assertSlot(index);
  const grid = game.grids[game.turn];
  if (grid[index].cleared) throw new Error(`Position ${index} is cleared`);
  game.discard.push(grid[index].card);
  grid[index] = { card: game.drawn.card, up: true };
  clearMatches(grid);
  endTurn(game);
}

/** Discards a stock card, ending the turn, or puts back a taken discard. */
export function releaseDrawn(game) {
  assertPhase(game, 'place');
  const { card, from } = game.drawn;
  game.discard.push(card);
  if (from === 'stock') {
    endTurn(game);
  } else {
    game.drawn = null;
    game.phase = 'draw';
  }
}

function endTurn(game) {
  game.drawn = null;
  if (game.closer === null && allUp(game.grids[game.turn])) game.closer = game.turn;
  game.turn = 1 - game.turn;
  if (game.turn === game.closer) finishRound(game);
  else game.phase = 'draw';
}

function finishRound(game) {
  for (const slot of game.grids.flat()) slot.up = true;
  game.grids.forEach(clearMatches);
  const scores = game.grids.map(scoreGrid);
  game.history.push(scores);
  game.totals = game.totals.map((total, player) => total + scores[player]);
  game.phase = game.round === game.rounds ? 'gameOver' : 'roundOver';
}

export function nextRound(game) {
  assertPhase(game, 'roundOver');
  game.round++;
  deal(game);
}
