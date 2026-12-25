// "Why did they leave their bishop?" Finds the moment you mean, and works out whether it was a mistake, a trade, a trap,
// or not really there to take.

import * as chess from '../engine/index.js';
import { facts } from './facts.js';
import { moveNumberAt, playedWords, positionsSoFar } from './game_so_far.js';
import { opponentOf } from './levels.js';
import { capturesOn, positionAfter } from './lines.js';
import { piecesOf, realAttackers, valueAt } from './position.js';
import { yourLoss } from './results.js';
import { isLoss, isWin, story } from './stories.js';
import { playedInHaste } from './their_move.js';
import {
  capitalise,
  moveWords,
  nameAt,
  ownedPiece,
  paragraphs,
  pieceOn,
  swapSides,
  typeName,
  uncapitalise,
} from './words.js';

/**
 * @typedef {Object} LeftPiece A piece of theirs that you could take after one of their moves.
 * @property {number} ply Which move.
 * @property {number} square Where the piece stood.
 * @property {Position} before The position before their move.
 * @property {Position} after The position after it.
 * @property {number} capture Your best way to take it.
 * @property {boolean} isFree Whether taking it wins something.
 */

/**
 * The last time they left something to be taken.
 * @param {Context} context
 * @param {?number} type The kind of piece you named, if you did.
 * @param {?number} square The square you named, if you did.
 * @return {?LeftPiece}
 */
export function leftToTake(context, type, square) {
  const positions = positionsSoFar(context);
  const isNamed = !!type || square !== null;
  const lastPly = context.moves.length - 1;
  let protectedOne = null;
  for (let ply = lastPly; ply >= 0; ply--) {
    const movesAgo = lastPly - ply;
    if (protectedOne && movesAgo >= 3) break; // what's on the board now comes before something long ago
    if (!isNamed && movesAgo > 5) break;
    const before = positions[ply];
    const after = positions[ply + 1];
    if (before.turn === context.side) continue;
    const found = bestToTake(after, context.side ^ 1, type, square);
    if (!found) continue;
    const left = { ply, before, after, ...found };
    if (left.isFree) return left;
    // If you didn't name it, a protected piece isn't something they "left".
    if (isNamed && !protectedOne) protectedOne = left;
  }
  return protectedOne;
}

function bestToTake(pos, owner, type, square) {
  const [target] = piecesOf(pos, owner)
    .filter(at => chess.typeAt(pos, at) !== chess.KING)
    .filter(at => (!type || chess.typeAt(pos, at) === type) && (square === null || at === square))
    .filter(at => capturesOn(pos, at).length)
    .sort((a, b) => chess.threatOn(pos, b) - chess.threatOn(pos, a));
  if (target === undefined) return null;
  const gain = move => chess.captureGain(pos, chess.moveFrom(move), target, false);
  const [capture] = capturesOn(pos, target).sort(
    (a, b) => gain(b) - gain(a) || valueAt(pos, chess.moveFrom(a)) - valueAt(pos, chess.moveFrom(b)),
  );
  return { square: target, capture, isFree: chess.threatOn(pos, target) >= 100 };
}

/** What is known about the move that left it. */
function engineViewOf({ opp, moves, theirMove }, ply) {
  return (opp || {})[ply] || (ply === moves.length - 1 && theirMove) || {};
}

/** The positions the engine has to look at before `whyLeft` can answer. */
export function needForLeft(context, { ply, after, capture }) {
  const movesAgo = context.moves.length - 1 - ply;
  const need = [{ before: movesAgo, after: [after.uci(capture)] }];
  if (movesAgo && engineViewOf(context, ply).a == null) need.push({ before: movesAgo, after: [] });
  return need;
}

/**
 * @param {Context} context
 * @param {LeftPiece} left
 * @param {Array<Object>} results What the engine found in the positions from `needForLeft`.
 * @param {string} ask 'why' did they leave it, is it 'free', or is it a 'trap'?
 * @return {Answer}
 */
export function whyLeft(context, left, [afterTaking, afterTheirs], ask) {
  const { ply, square, before, after, capture } = left;
  const isPast = ply < context.moves.length - 1;
  const engineView = engineViewOf(context, ply);
  const move = before.fromUci(context.moves[ply]);
  let yourBest = context.analysis.score;
  if (isPast) yourBest = engineView.a != null ? engineView.a : afterTheirs.score;
  const scene = {
    ...left,
    context,
    side: context.side,
    ask,
    isPast,
    engineView,
    move,
    to: chess.moveTo(move),
    yourBest,
    scoreIfTaken: scoreAfterTaking(afterTaking),
    reply: afterTaking.pv && afterTaking.pv[0],
    line: [after.uci(capture), ...(afterTaking.pv || [])],
    piece: nameAt(after, square),
    taker: nameAt(after, chess.moveFrom(capture)),
  };
  const { say, acted } = asTrade(scene) || asBait(scene) || asProtected(scene) || asFree(scene);
  return {
    html: paragraphs(...say),
    base: isPast ? after : undefined,
    last: isPast ? [chess.moveFrom(move), chess.moveTo(move)] : undefined,
    story: acted && acted.steps.length ? { kind: 'good', ...acted, base: after } : null,
    lines: [{ from: chess.moveFrom(capture), to: square, who: 'you' }],
    marks: [[square, 'g']],
  };
}

/** Your score after taking it. With no answer left to them it's checkmate or stalemate. */
function scoreAfterTaking({ score, pv }) {
  if (pv && pv.length) return -score;
  return score > -chess.MATE / 2 ? 0 : chess.MATE;
}

/** "On move 12, ", or nothing if it was just now. */
const whenItWas = ({ context, ply }) =>
  context.moves.length - ply <= 2 ? '' : `On move ${moveNumberAt(context, ply)}, `;

/** It had just taken something of the same value there: a trade, not a gift. */
function asTrade(scene) {
  const { ask, before, after, move, to, square, piece } = scene;
  if (to !== square || !chess.isCapture(move)) return null;
  const taken = chess.typeAt(before, to) || chess.PAWN;
  const difference = chess.POINTS[chess.typeAt(after, square)] - chess.POINTS[taken];
  if (difference > 0) return null;
  const lead = {
    why: "They didn't give it away.",
    free: 'You can take it, but it is a trade.',
    trap: "It's not a trap, it's a trade.",
  }[ask];
  const what = `${whenItWas(scene)}their ${piece} had just taken your ${typeName(taken)} on ${chess.squareName(square)}.`;
  const result = difference ? 'Taking it only gets back part of that.' : 'Taking it makes that even.';
  return { say: [`${lead} ${capitalise(what)} ${result}`] };
}

/** It only looks free. */
function asBait(scene) {
  const { context, side, ask, after, capture, isFree, yourBest, scoreIfTaken, reply, line, taker } = scene;
  const acted = story(after, line, { you: side, want: 'lose', max: 7 });
  const losesSomething = isLoss(acted);
  if (!isFree || scoreIfTaken > yourBest - 150 || !(losesSomething || scoreIfTaken < -60)) return null;
  const lead = {
    why: 'Because taking it goes wrong for you.',
    free: "No, it isn't really free.",
    trap: 'Yes, careful.',
  }[ask];
  if (!reply) return { say: [`${lead} If your ${taker} takes it, they have no legal move, and that's a draw.`] };
  const taken = positionAfter(after, [after.uci(capture)]);
  const answer = `they answer with ${uncapitalise(moveWords(taken, taken.fromUci(reply)))}`;
  const cost = losesSomething ? yourLoss(acted.result) : "you're worse off.";
  const isDeep = acted.steps.length - 1 > opponentOf(context).sees;
  return {
    say: [
      `${lead} If your ${taker} takes it, ${answer}, and ${cost}`,
      isDeep && `${context.name} doesn't usually look that far ahead, so it may not be on purpose. It still works.`,
    ],
    acted: { ...acted, kind: 'bait' },
  };
}

function asProtected({ side, ask, after, square, capture, isFree, piece, taker }) {
  if (isFree) return null;
  const lead = {
    why: "It wasn't really there to take.",
    free: "No, it isn't free.",
    trap: "It's not a trap, but it isn't free either.",
  }[ask];
  const start = `${lead} Your ${taker} can take their ${piece} on ${chess.squareName(square)}, but`;
  const guard = realAttackers(after, square, side ^ 1).find(other => other !== square);
  if (guard === undefined) return { say: [`${start} you don't win anything by it.`] };
  const yours = chess.POINTS[chess.typeAt(after, chess.moveFrom(capture))] || 0;
  const theirs = chess.POINTS[chess.typeAt(after, square)];
  let verdict = "That's an even trade";
  if (yours > theirs) verdict = "That's a bad trade for you";
  if (yours < theirs) verdict = 'You would come out ahead';
  return {
    say: [
      `${start} ${ownedPiece(after, guard, side)} protects it and takes back. ` +
        `${verdict}: your ${taker} for their ${piece}.`,
    ],
  };
}

/** It really is there to take. How did that happen? */
function asFree(scene) {
  const { context, side, ask, before, after, move, line, isPast, engineView } = scene;
  const { how, isForced } = howItHappened(scene);
  const mistake = isForced ? "They couldn't save it." : 'It was a mistake.';
  const lead = {
    why: mistake,
    free: isPast ? 'Yes, it was free.' : "Yes, it's free.",
    trap: `No, it isn't a trap. ${isForced ? "They just couldn't save it." : mistake}`,
  }[ask];
  const when = whenItWas(scene);

  const distractions = ['win', 'attack', 'trade', 'back', 'check', 'promo', 'escape', 'protect'];
  const other = facts(before, move).find(({ kind }) => distractions.includes(kind));
  let slip = playedInHaste(engineView, context.name);
  if (!slip && context.level <= 4) {
    slip = `${context.name} misses things like this now and then, the way a person at that level does.`;
  }
  const lookedElsewhere = other
    ? `They were probably looking at something else: ${swapSides(other.text)}. ${slip}`
    : slip;

  const acted = story(after, line, { you: side, want: 'win', max: 6 });
  return {
    say: [
      `${lead} ${when}${when ? uncapitalise(how) : how}`,
      isForced || ask === 'free' ? '' : lookedElsewhere.trim(),
      isPast ? whatYouDid(scene) : whatToDoNow(scene, acted),
    ],
    acted: acted.result || acted.mate ? acted : null,
  };
}

/** @return {{how: string, isForced: boolean}} */
function howItHappened(scene) {
  const { context, side, ply, square, before, after, capture, to, isPast, engineView, yourBest } = scene;
  const their = `their ${nameAt(after, square)} on ${chess.squareName(square)}`;
  const by = chess.moveFrom(capture);
  if (to === square) {
    // Name the piece the suggestion takes it with, so the two don't disagree.
    const best = context.analysis.move ? context.pos.fromUci(context.analysis.move) : 0;
    const taker = !isPast && best && chess.moveTo(best) === square ? chess.moveFrom(best) : by;
    const can = isPast ? 'could' : 'can';
    return {
      how: `They moved their ${nameAt(after, square)} to ${chess.squareName(square)}, where your ${pieceOn(after, taker)} ${can} take it.`,
      isForced: before.inCheck(),
    };
  }

  const isLosingAnyway = engineView.s != null && yourBest != null && engineView.s + yourBest <= 60;
  const instead = playedWords(context, ply);
  let how = `Your ${pieceOn(after, firstAttacker(scene))} was attacking ${their}, and they played ${instead} instead of saving it.`;
  if (before.inCheck()) how = `They were in check and had to deal with that first, so ${their} had to stay.`;
  if (chess.threatOn(before, square) < 100) {
    how = realAttackers(before, square, side).length
      ? `They played ${instead}, and that left ${their} without enough protection.`
      : `They played ${instead}, and that let your ${pieceOn(after, by)} reach ${their}.`;
  }
  if (isLosingAnyway && !before.inCheck()) {
    how += ' Nothing they had was better, so they were losing something either way.';
  }
  return { how, isForced: before.inCheck() || isLosingAnyway };
}

/** The piece whose move started the attack, if it's still one of the attackers. */
function firstAttacker({ context, side, ply, square, after, capture }) {
  const positions = positionsSoFar(context);
  let first = ply;
  while (
    first >= 2 &&
    positions[first - 1].board[square] === after.board[square] &&
    context.moves[first].slice(2, 4) !== chess.squareName(square) &&
    chess.threatOn(positions[first - 1], square) >= 100
  ) {
    first -= 2;
  }
  const yourMove = first > 0 ? context.moves[first - 1].slice(2, 4) : '';
  const started = realAttackers(after, square, side).find(from => chess.squareName(from) === yourMove);
  return started === undefined ? chess.moveFrom(capture) : started;
}

function whatYouDid({ context, ply, square, after, yourBest, scoreIfTaken }) {
  const yourMove = context.moves[ply + 1];
  if (yourMove.slice(2, 4) === chess.squareName(square)) {
    return scoreIfTaken >= yourBest - 60
      ? 'You took it, and that was the right thing to do.'
      : 'You took it, and that was fine, though you had something even better.';
  }
  const isGone = context.pos.board[square] !== after.board[square];
  return isGone ? "You didn't take it then, and it's not there any more." : '';
}

function whatToDoNow({ context, square, after, capture, taker, yourBest, scoreIfTaken }, acted) {
  const { pos, analysis } = context;
  let prize = '';
  if (isWin(acted)) prize = acted.mate ? 'it leads to checkmate' : uncapitalise(acted.result).replace(/\.$/, '');

  const best = pos.fromUci(analysis.move);
  const takesIt = chess.moveTo(best) === square;
  if (analysis.move !== after.uci(capture) && !takesIt && yourBest - scoreIfTaken > 60) {
    const better = `<b>${uncapitalise(moveWords(pos, best))}</b>`;
    return `You can take it${prize ? ` (${prize})` : ''}, but you have something even better: ${better}.`;
  }
  return `Take it with your ${takesIt ? nameAt(pos, chess.moveFrom(best)) : taker}${prize ? `: ${prize}` : ''}.`;
}

/** The answer when you named a piece of theirs that you can't take at all. */
export function outOfReach({ pos, side }, type, square) {
  const found = piecesOf(pos, side ^ 1).find(
    at => chess.typeAt(pos, at) === type && (square === null || at === square),
  );
  if (found === undefined) {
    const where = square === null ? '' : ` on ${chess.squareName(square)}`;
    return { html: paragraphs(`They don't have a ${typeName(type)}${where} any more.`) };
  }
  return {
    html: paragraphs(
      `None of your pieces can take ${ownedPiece(pos, found, side)} right now, so they don't need to move it.`,
    ),
    marks: [[found, 'b']],
  };
}
