// "What should I do?" and "Why?": the suggested move and the reason for it.

import * as chess from '../engine/index.js';
import { factLine, facts } from './facts.js';
import { positionAfter } from './lines.js';
import { hanging } from './position.js';
import { mateIn } from './score.js';
import { cantSave } from './ways_out.js';
import { comesNext } from './what_next.js';
import { capitalise, moveWords, paragraphs, pieceOn, uncapitalise } from './words.js';

/**
 * @param {Context} context
 * @param {boolean=} saysMove Start by naming the move, for when you asked what to play.
 * @return {Answer}
 */
export function whyThisMove(context, saysMove) {
  const { pos, analysis } = context;
  const move = pos.fromUci(analysis.move);
  const words = `<b>${uncapitalise(moveWords(pos, move))}</b>`;
  const next = comesNext(context);
  const after = positionAfter(pos, [analysis.move]);
  if (!after.legal().length && after.inCheck()) {
    return { ...next, html: paragraphs(`Play ${words}. That's checkmate, and it wins the game.`) };
  }

  const found = facts(pos, move, analysis.pv);
  const movesToMate = mateIn(analysis.score);
  // An even trade that wins something later: what comes next says so, and it shouldn't be said first.
  const winsNow = next.wins && !found.some(({ kind }) => kind === 'trade');
  let result = winsNow ? next.wins : '';
  if (movesToMate > 1) result = `That forces checkmate in ${movesToMate} moves.`;
  if (movesToMate < 0) result = "You can't stop their checkmate for good, but this holds out the longest.";
  const reason = found.length ? `${capitalise(factLine(found))}.` : withoutFacts(context, move);
  const isSaid = winsNow && !(movesToMate > 1);
  return {
    ...next,
    html:
      paragraphs([saysMove && `Play ${words}.`, result, reason].filter(Boolean).join(' ')) +
      (isSaid ? next.html.replace(` ${next.wins}`, '') : next.html),
  };
}

/** @return {Question} */
export const whatToPlayQuestion = typed => typed.about([], () => whyThisMove(typed.context, true));

/** For a move with nothing special to point at. It must never say that all is well while something is hanging. */
function withoutFacts({ pos, side, analysis }, move) {
  const danger = pos.inCheck() ? null : hanging(pos, side);
  if (danger && hanging(pos, side, danger.sq)) {
    const why = cantSave(pos, side, analysis, danger.sq);
    if (why) return why;
  }
  if (chess.isCapture(move)) return "They can take back, but it's still the best trade you have.";
  if (danger) return `Your ${pieceOn(pos, danger.sq)} is in danger, but this does more than saving it would.`;
  if (pos.inCheck()) return 'It gets you out of check.';
  if (analysis.score < -150) return "It doesn't win anything back. It loses the least.";
  return 'Nothing needs fixing right now, so this just improves your position a little.';
}
