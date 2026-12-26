import * as golf from './game.js';
import * as ai from './ai.js';

const HUMAN = 0;
const COMPUTER = 1;
const RANK_NAMES = { A: 'ace', T: '10', J: 'jack', Q: 'queen', K: 'king' };
const PILE_NAMES = { stock: 'draw pile', discard: 'discard pile' };
const SUIT_NAMES = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const delayMs = Number(params.get('delay') ?? 900);
const rng = params.has('seed') ? golf.seededRng(Number(params.get('seed'))) : Math.random;
const pause = () => new Promise((resolve) => setTimeout(resolve, delayMs));

const cardUrl = (name) => `assets/cards/${name}.svg`;
const cardName = ([rank, suit]) => `${RANK_NAMES[rank] ?? rank} of ${SUIT_NAMES[suit]}`;

let game;
let changed = null;
let computerMove = '';

const makeSlots = (id, onClick) => Array.from({ length: golf.GRID_SIZE }, (_, index) => {
  const slot = document.createElement('button');
  slot.type = 'button';
  slot.addEventListener('click', () => onClick?.(index));
  $(id).append(slot);
  return slot;
});
const slots = [makeSlots('player', clickCard), makeSlots('opponent')];

/** Shows a card, its back (`up` false), or an empty space (`card` undefined). */
function show(element, { card, up = true, cleared = false, label, enabled = false, highlight = false }) {
  const down = Boolean(card) && !up;
  element.className = 'card';
  element.classList.toggle('empty', !card);
  element.classList.toggle('filled', Boolean(card));
  element.classList.toggle('down', down);
  element.classList.toggle('cleared', cleared);
  element.classList.toggle('changed', highlight);
  element.style.backgroundImage = card ? `url("${cardUrl(up ? card : 'back')}")` : '';
  const face = cleared ? 'cleared' : !card ? 'empty' : down ? 'face down' : cardName(card);
  element.setAttribute('aria-label', `${label}: ${face}`);
  if (element instanceof HTMLButtonElement) element.disabled = !enabled;
}

function statusText() {
  const last = game.history.at(-1);
  switch (game.phase) {
    case 'setup': {
      const left = golf.flipsLeft(game, HUMAN);
      return `Turn over ${left} of your cards.`;
    }
    case 'draw': {
      if (game.turn === COMPUTER) return 'Computer is thinking…';
      const prompt = game.closer === null ? 'Your turn:' : 'Last turn:';
      return `${computerMove} ${prompt} take from the draw or discard pile.`.trim();
    }
    case 'place':
      if (game.turn === COMPUTER) return `Computer took a card from the ${PILE_NAMES[game.drawn.from]}.`;
      return game.drawn.from === 'stock'
        ? 'Tap a card to replace, or tap the trash to discard.'
        : 'Tap a card to replace, or tap the trash to put it back.';
    case 'roundOver':
      return `Round ${game.round}: you ${last[HUMAN]}, computer ${last[COMPUTER]}.`;
    case 'gameOver': {
      const [you, computer] = game.totals;
      const result = you === computer ? "It's a tie" : you < computer ? 'You win' : 'Computer wins';
      return `${result}! Final score: you ${you}, computer ${computer}.`;
    }
  }
}

function render() {
  const { phase, grids, totals, drawn } = game;
  const myTurn = game.turn === HUMAN;
  const drawing = myTurn && phase === 'draw';
  const placing = myTurn && phase === 'place';

  grids.forEach((grid, player) => grid.forEach(({ card, up, cleared }, index) => show(slots[player][index], {
    card,
    up,
    cleared,
    label: `${player === HUMAN ? 'Your' : "Computer's"} card ${index + 1}`,
    enabled: player === HUMAN && ((placing && !cleared) || (phase === 'setup' && !up && golf.flipsLeft(game, HUMAN) > 0)),
    highlight: player === COMPUTER && index === changed,
  })));
  show($('stock'), { card: 'back', up: false, label: 'Draw pile', enabled: drawing });
  show($('discard'), { card: game.discard.at(-1), label: 'Discard pile', enabled: drawing });
  show($('drawn'), { card: drawn?.card, label: 'Drawn card' });
  $('held').hidden = !drawn;
  $('trash').hidden = !placing;
  $('trash').setAttribute('aria-label', drawn?.from === 'discard' ? 'Put back on the discard pile' : 'Discard');

  ['player', 'opponent'].forEach((name, player) => {
    $(`${name}-total`).textContent = totals[player];
    $(`${name}-live`).textContent = golf.scoreGrid(grids[player]);
  });
  $('round').textContent = `Round ${game.round} of ${game.rounds}`;
  $('status').textContent = statusText();
  $('action').hidden = phase !== 'roundOver' && phase !== 'gameOver';
  $('action').textContent = phase === 'gameOver' ? 'New game' : 'Next round';
}

async function computerTurn() {
  await pause();
  ai.draw(game);
  const { card, from } = game.drawn;
  render();
  await pause();
  changed = ai.place(game);
  computerMove = changed === null
    ? `Computer discarded the ${cardName(card)}.`
    : game.grids[COMPUTER][changed].cleared
      ? `Computer cleared a column with the ${cardName(card)}.`
      : `Computer kept the ${cardName(card)} from the ${PILE_NAMES[from]}.`;
  advance();
}

/** Renders, then plays for the computer if it is next. */
function advance() {
  render();
  if (game.phase === 'draw' && game.turn === COMPUTER) computerTurn();
}

function startRound() {
  changed = null;
  computerMove = '';
  for (const index of ai.setupFlips()) golf.flipInitial(game, COMPUTER, index);
  advance();
}

function newGame() {
  game = golf.createGame({ rng });
  startRound();
}

function clickCard(index) {
  if (game.phase === 'setup') golf.flipInitial(game, HUMAN, index);
  else golf.swapDrawn(game, index);
  advance();
}

function showScores() {
  const row = (label, scores) => {
    const tr = document.createElement('tr');
    tr.append(...[label, ...scores].map((text) => {
      const td = document.createElement('td');
      td.textContent = text;
      return td;
    }));
    return tr;
  };
  $('scores').querySelector('tbody').replaceChildren(...game.history.map((s, i) => row(i + 1, s)));
  $('scores').querySelector('tfoot').replaceChildren(row('Total', game.totals));
  $('scores').showModal();
}

$('stock').addEventListener('click', () => {
  golf.drawStock(game);
  advance();
});
$('discard').addEventListener('click', () => {
  golf.takeDiscard(game);
  advance();
});
$('trash').addEventListener('click', () => {
  golf.releaseDrawn(game);
  advance();
});
$('action').addEventListener('click', () => {
  if (game.phase === 'gameOver') {
    newGame();
  } else {
    golf.nextRound(game);
    startRound();
  }
});
$('scores-button').addEventListener('click', showScores);
$('rules-button').addEventListener('click', () => $('rules').showModal());

for (const name of ['back', ...golf.makeDeck()]) new Image().src = cardUrl(name);

newGame();
