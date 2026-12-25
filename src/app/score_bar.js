// The bar beside the board that shows who's winning. Like in most chess apps, the bar and its number are always about White.

import * as chess from '../engine/index.js';
import { clamp, mateIn, winChance } from '../coach/score.js';
import { settings } from './settings.js';

const MINUS = '\u2212';
const DASH = '\u2013';

/**
 * @param {Element} bar
 * @param {Object} shown
 * @param {number} shown.score From the player's side, in hundredths of a pawn.
 * @param {number} shown.side The player's colour.
 * @param {?string=} shown.result Set when the game is over at this point.
 * @param {boolean} shown.isWhiteBelow
 */
export function drawScoreBar(bar, { score, side, result, isWhiteBelow }) {
  bar.hidden = !settings.evalbar;
  if (bar.hidden) return;
  const white = side === chess.WHITE ? score : -score;
  const { fill, text, title, more } = result ? finalScore(result) : currentScore(white);
  bar.style.setProperty('--white', `${fill}%`);
  bar.classList.toggle('flip', !isWhiteBelow);
  bar.classList.toggle('dark', fill < 50);
  bar.lastElementChild.textContent = text;
  bar.dataset.title = title; // what tooltips.js shows
  bar.dataset.more = more;
  bar.setAttribute('aria-label', `Who's winning: ${title}`);
}

export const hideScoreBar = bar => (bar.hidden = true);

/** The score after so many moves, or the last one known before that. */
export function scoreAfter(evals, moveCount) {
  for (let n = moveCount; n > 0; n--) if (typeof evals[n] === 'number') return evals[n];
  return evals[0] || 0;
}

function finalScore(result) {
  if (result === '1/2-1/2') return { fill: 50, text: '\u00bd', title: 'A draw', more: '' };
  return result === '1-0'
    ? { fill: 100, text: `1${DASH}0`, title: 'White won', more: '' }
    : { fill: 0, text: `0${DASH}1`, title: 'Black won', more: '' };
}

function currentScore(white) {
  const leader = white < 0 ? 'Black' : 'White';
  const mate = mateIn(white);
  if (mate) {
    const count = Math.abs(mate);
    return {
      fill: mate > 0 ? 100 : 0,
      text: `${mate < 0 ? MINUS : ''}M${count}`,
      title: `${leader} can force checkmate`,
      more: `M${count} means checkmate in ${count} ${count === 1 ? 'move' : 'moves'}.`,
    };
  }
  const pawns = Math.abs(white) / 100;
  const isEven = pawns < 0.05;
  return {
    fill: clamp(winChance(white), 4, 96),
    text: isEven ? '0.0' : (white < 0 ? MINUS : '+') + pawns.toFixed(pawns < 9.95 ? 1 : 0),
    title: isEven ? 'Even' : `${leader} is ahead by ${pawns.toFixed(1)}`,
    more:
      'The number is counted in pawns, and a knight is worth about 3. Plus is good for White, minus is good for Black. ' +
      'It comes from looking ahead, so it also counts things like an unsafe king.',
  };
}
