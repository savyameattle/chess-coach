// "Why didn't they take my rook?" The obvious thing they could have done with their last move and didn't.

import * as chess from '../engine/index.js';
import { positionAfter, positionAt } from './lines.js';
import { story } from './stories.js';
import { afterTake, takeBackQuestion, tempting } from './taking.js';
import { capitalise, moveWords, nameAt, paragraphs, pieceOn, uncapitalise } from './words.js';

/**
 * @typedef {Object} SkippedMove
 * @property {number} move
 * @property {string} uci
 * @property {string} why Why it was tempting: see Temptation.
 * @property {Position} before The position they had in front of them.
 * @property {number} to
 * @property {string} take "their bishop"
 * @property {string} what "rook on c7"
 * @property {number=} pull How tempting it was.
 * @property {string=} title The question about it.
 */

/** Describes a move they could have played instead of their last one. */
export function skippedMove(before, move, why) {
  const to = chess.moveTo(move);
  return {
    move,
    uci: before.uci(move),
    why,
    before,
    to,
    take: `their ${nameAt(before, chess.moveFrom(move))}`,
    what: before.board[to] ? pieceOn(before, to) : 'pawn',
  };
}

/** The most tempting capture or new queen they passed up, or null. */
export function notTaken({ fen0, moves, side }) {
  if (!moves.length) return null;
  const before = positionAt(fen0, moves.slice(0, -1));
  const lastMove = before.fromUci(moves[moves.length - 1]);
  if (!lastMove || before.turn === side || before.legal().length === 1) return null;
  const tookThere = square => chess.isCapture(lastMove) && chess.moveTo(lastMove) === square;
  const best = tempting(before)
    .filter(({ move, why }) => move !== lastMove && ['free', 'win', 'back', 'promo', 'trade'].includes(why))
    .find(({ move }) => !tookThere(chess.moveTo(move)));
  if (!best) return null;
  // A trade is only something to wonder about when it's pieces, and nothing else was going on.
  if ((best.why === 'trade' && best.pull < 25) || (chess.isCapture(lastMove) && best.pull < 50)) return null;
  const skipped = { ...skippedMove(before, best.move, best.why), pull: best.pull };
  skipped.title =
    best.why === 'promo' ? "Why didn't they get a new queen?" : `Why didn't they take my ${skipped.what}?`;
  return skipped;
}

/**
 * The answer. `result` is what the engine found after the skipped move. `isPartOfWalk` means it's a step in the walk
 * through their thinking, so it says what the obvious move was first.
 * @return {Answer}
 */
export function whyNotTaken(context, skipped, result, isPartOfWalk) {
  const { side, analysis } = context;
  const { before, move, uci } = skipped;
  const isCapture = chess.isCapture(move);
  const yourGain = result.score - analysis.score; // how much better off you'd have been
  const answer = { base: before, last: null, lines: [{ from: chess.moveFrom(move), to: skipped.to, who: 'they' }] };

  const taking = isCapture ? afterTake(before, [], uci, result, side, true) : null;
  if (taking && (taking.mate || yourGain > 40)) {
    const canAsk = taking.couldTakeBack && !taking.back;
    const question = canAsk ? takeBackQuestion(context, before, [uci], result.score, result.pv) : null;
    return {
      ...answer,
      html: paragraphs(whyItWasRight(skipped, taking, isPartOfWalk)),
      story: taking.story,
      more: question ? [question] : [],
    };
  }

  const line = [uci, ...(result.pv || [])];
  let acted = story(before, line, { you: side, want: 'lose' });
  if (!acted.mate && !acted.result) acted = story(before, line, { you: side, want: 'show' });
  return {
    ...answer,
    html: paragraphs(
      yourGain < -120 ? theyMissedIt(skipped, isCapture, isPartOfWalk) : aboutTheSame(skipped, isCapture, yourGain),
    ),
    story: acted.steps.length > 1 ? { ...acted, base: before, kind: 'better' } : null,
  };
}

function whyItWasRight({ what }, { mate, net, text }, isPartOfWalk) {
  const start = isPartOfWalk ? `The obvious move was to take your ${what}. They didn't, because it` : 'Because it';
  let why = 'would have been worse for them.';
  if (net >= 1) why = 'would have cost them more.';
  if (mate) why = 'would have lost the game. If they take, you checkmate them.';
  return `${start} ${why} ${text}`;
}

function theyMissedIt({ what }, isCapture, isPartOfWalk) {
  if (isPartOfWalk) {
    const it = isCapture ? `taken your ${what}` : 'got a new queen';
    return `They could have ${it}. That was better for them, and they missed it.`;
  }
  const it = isCapture ? `Taking your ${what}` : 'Getting a new queen';
  return `They should have. ${it} was better for them, and they missed it.`;
}

function aboutTheSame({ take, what }, isCapture, yourGain) {
  const could = isCapture ? `${capitalise(take)} could have taken your ${what}.` : 'They could have made a new queen.';
  const verdict =
    yourGain < -40
      ? 'That would have been a little better for them than what they played.'
      : "It wouldn't have been any better for them than what they played.";
  return `${could} ${verdict}`;
}

/**
 * "Why didn't they castle?" The same, for a move they could have played that isn't a capture.
 * @return {Answer}
 */
export function whyNotPlayed({ side, analysis }, { before, move, uci, to }, { score, pv }) {
  const answer = { base: before, lines: [{ from: chess.moveFrom(move), to, who: 'they' }] };
  const after = positionAfter(before, [uci]);
  if (!pv || !pv.length) {
    const end = after.inCheck()
      ? 'They should have. That was checkmate, and they missed it.'
      : "You'd have had no legal move, so the game would have been a draw.";
    return { ...answer, html: paragraphs(end) };
  }
  const yourGain = score - analysis.score;
  let verdict = 'It would have been about as good for them.';
  if (yourGain > 60) verdict = 'It would have been worse for them.';
  if (yourGain < -60) verdict = 'It would have been better for them. They missed it.';
  const reply = uncapitalise(moveWords(after, after.fromUci(pv[0])));
  const acted = story(before, [uci, ...pv], { you: side, want: 'show', max: 4 });
  return {
    ...answer,
    html: paragraphs(`${verdict} You could answer with ${reply}.`),
    story: { ...acted, base: before, kind: 'better' },
  };
}
