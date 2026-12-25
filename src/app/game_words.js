// How a finished game went, in words, for the pages that look back at one.

import { opponentOf } from '../coach/levels.js';
import { moveNumber, positionAt } from '../coach/lines.js';
import { shortNote } from '../coach/notes.js';
import { reportOf } from '../coach/report.js';
import { andList, capitalise, escapeHtml, moveWords, oneOrMany } from '../coach/words.js';
import { badgeHTML } from './badges.js';
import { I } from './icons.js';

/** "knight takes pawn on e5". `record` can be anything with a ply and a uci. */
export function moveWordsAt(game, record) {
  const pos = positionAt(game.fen0, game.moves.slice(0, record.ply));
  return moveWords(pos, pos.fromUci(record.uci)).toLowerCase();
}

export const goodCount = ({ counts }) => counts.best + counts.excellent + counts.good + counts.book;

/** "24 of your 30 moves were good, with 4 slips and 2 blunders" */
export function howYouPlayed(report) {
  const { moveCount } = report;
  const good = goodCount(report);
  const slips = countWords(report);
  const start = good === moveCount ? `All ${moveCount} of your moves` : `${good} of your ${moveCount} moves`;
  return `${start} were good${slips ? `, with ${slips}` : ''}`;
}

/** "4 slips and 2 blunders", or an empty string if there were none. */
export function countWords({ counts }) {
  const words = [
    [counts.inaccuracy, 'slip', 'slips'],
    [counts.miss, 'miss', 'misses'],
    [counts.mistake, 'mistake', 'mistakes'],
    [counts.blunder, 'blunder', 'blunders'],
  ];
  return andList(words.filter(([n]) => n).map(([n, one, many]) => `${n} ${oneOrMany(n, one, many)}`));
}

/** How a finished game went for you. */
export const resultWord = game => ({ win: 'Won', loss: 'Lost', draw: 'Drew' })[reportOf(game).result];

export const dateOf = game => new Date(game.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** "Move 14 against Marlow" */
export const whenAndWho = (game, record) =>
  `Move ${moveNumber(game.fen0, record.ply)} against ${opponentOf(game).name}`;

/** The up to three moves that cost you most, in the order you played them. */
export function costliestMoves(game) {
  return Object.values(game.recs)
    .filter(record => record.loss >= 7 || record.flags.includes('hung'))
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 3)
    .sort((a, b) => a.ply - b.ply);
}

export function costliestMovesHTML(game) {
  return costliestMoves(game)
    .map(record => {
      const title = `Move ${moveNumber(game.fen0, record.ply)}: ${moveWordsAt(game, record)}`;
      const note = escapeHtml(capitalise(shortNote(game, record)));
      return `<button data-ply="${record.ply}">${badgeHTML(record.cls)}<span><b>${title}</b> ${note}.</span>${I.next}</button>`;
    })
    .join('');
}
