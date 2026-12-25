// Their last move, thought through from their side of the board, one step at a time.

import * as chess from '../engine/index.js';
import { factLine, facts } from './facts.js';
import { opponentOf, sightLine } from './levels.js';
import { positionAfter, positionAt } from './lines.js';
import { whyNotTaken } from './not_taken.js';
import { plainNote } from './notes.js';
import { cheapestOf, dangers, realAttackers, valueAt } from './position.js';
import { yourLoss, yourWin } from './results.js';
import { mateIn } from './score.js';
import { afterTake } from './taking.js';
import { readTheirMove, wantsText } from './their_move.js';
import {
  andList,
  capitalise,
  moveWords,
  nameAt,
  NUMBER_WORDS,
  ownedPiece,
  paragraphs,
  pieceOn,
  swapSides,
  uncapitalise,
} from './words.js';

/**
 * @param {Object} context The position after their move, and what the engine knows about it.
 * @param {?{skipped: SkippedMove, result: Object}} obvious The obvious move they didn't play, already looked at.
 * @return {Answer} Its `walk` lists the steps, each with its words, board, arrows and story.
 */
export function walkThroughTheirMove(context, obvious) {
  const { fen0, moves, side, level, theirMove } = context;
  const ply = moves.length - 1;
  const reading = readTheirMove({ fen0, moves, level, userColor: side }, ply, theirMove || {});
  if (!reading || reading.kind === 'end') return { html: paragraphs("There's nothing more to that move.") };
  const before = positionAt(fen0, moves.slice(0, ply));
  const scene = {
    context,
    reading,
    before,
    after: reading.base,
    move: before.fromUci(moves[ply]),
    you: side,
    opponent: side ^ 1,
    // The pieces they had in danger, the most valuable one first.
    inDanger: dangers(before, side ^ 1).sort((a, b) => valueAt(before, b) - valueAt(before, a)),
    now: { base: reading.base, last: reading.last },
  };
  const steps = [whatTheyFaced(scene)];
  if (obvious) {
    const { html, base, last, lines, story: acted } = whyNotTaken(context, obvious.skipped, obvious.result, true);
    steps.push({ html, base, last, lines, story: acted });
  }
  let start = steps[0] ? 'So they' : 'They';
  if (obvious) start = 'Instead they';
  steps.push(whatTheyChose(scene, start), whatFollows(scene));
  const shown = steps.filter(Boolean);
  const doubt = howMuchTheySaw(context, shown);
  if (doubt) shown[shown.length - 1].html += paragraphs(doubt);
  if (analysisMove(context, reading.base) && !context.review) shown.push(whatItMeansForYou(scene));
  return { walk: shown };
}

const analysisMove = ({ analysis }, after) => (analysis && analysis.move ? after.fromUci(analysis.move) : 0);

const isBigPiece = (pos, square) => chess.typeAt(pos, square) > chess.PAWN;

/** What they had to deal with before anything else, or null. */
function whatTheyFaced({ before, you, opponent, inDanger }) {
  const board = { base: before, last: null };
  if (before.inCheck()) {
    const king = before.kings[opponent];
    const checkers = chess.attackersOf(before, king, you);
    const names = andList(checkers.map(square => ownedPiece(before, square, you)));
    return {
      ...board,
      html: paragraphs(`They were in check from ${names}, so they had to deal with that first.`),
      lines: checkers.map(square => ({ from: square, to: king, who: 'you' })),
    };
  }
  const [first, second] = inDanger;
  if (first === undefined || !isBigPiece(before, first)) return null;
  const [attacker] = realAttackers(before, first, you);
  const who = attacker === undefined ? 'You' : capitalise(ownedPiece(before, attacker, you));
  const verb = attacker === undefined ? 'were' : 'was';
  const alsoInDanger =
    second !== undefined && isBigPiece(before, second)
      ? `, and ${ownedPiece(before, second, you)} was in danger too`
      : '';
  return {
    ...board,
    html: paragraphs(
      `${who} ${verb} attacking ${ownedPiece(before, first, you)}${alsoInDanger}. They had to do something about it.`,
    ),
    lines: attacker === undefined ? [] : [{ from: attacker, to: first, who: 'you' }],
    marks: [[first, 'g']],
  };
}

/** The move they played, and what it does. */
function whatTheyChose({ reading, before, after, move, opponent, inDanger, now }, start) {
  const from = chess.moveFrom(move);
  const joined = groupAttack(before, after, move, opponent);
  const does = whatItDoes(before, after, move, inDanger, joined);
  const [worst] = inDanger;
  const leftBehindIt =
    worst !== undefined &&
    !before.inCheck() &&
    worst !== from &&
    isBigPiece(before, worst) &&
    after.board[worst] === before.board[worst] &&
    chess.threatOn(after, worst) >= 100;
  const played = chess.isCastling(move) ? 'castled' : `played ${uncapitalise(moveWords(before, move))}`;
  const effect = does.length ? `${capitalise(does.join(', and '))}.` : "It doesn't attack anything of yours.";
  const left = leftBehindIt ? ` Their ${pieceOn(before, worst)} was left where you can take it.` : '';
  return {
    ...now,
    html: paragraphs(`${leftBehindIt ? 'But they' : start} ${played}. ${effect}${left}`),
    lines: joined
      ? realAttackers(after, joined.target, opponent).map(square => ({ from: square, to: joined.target, who: 'they' }))
      : reading.lines,
  };
}

/** Your most valuable piece that they now attack with more than one piece: { target, count }, or undefined. */
function groupAttack(before, after, move, opponent) {
  const seenBefore = chess.attacksFrom(before, chess.moveFrom(move));
  return chess
    .attacksFrom(after, chess.moveTo(move))
    .filter(square => after.board[square] && chess.sideAt(after, square) !== opponent && !seenBefore.includes(square))
    .filter(square => chess.typeAt(after, square) !== chess.KING)
    .map(target => ({ target, count: realAttackers(after, target, opponent).length }))
    .filter(({ count }) => count > 1)
    .sort((a, b) => valueAt(after, b.target) - valueAt(after, a.target))[0];
}

/** At most two things the move does, in phrases. */
function whatItDoes(before, after, move, inDanger, joined) {
  const from = chess.moveFrom(move);
  const does = [];
  if (inDanger.includes(from) && chess.threatOn(after, chess.moveTo(move)) < 100) {
    does.push(`the ${nameAt(before, from)} is safe there`);
  }
  if (joined) {
    const count = NUMBER_WORDS[joined.count] || joined.count;
    does.push(`${count} of their pieces now attack your ${pieceOn(after, joined.target)}`);
  }
  const others = facts(before, move)
    .filter(fact => !['evade', 'escape'].includes(fact.kind))
    .map(fact => swapSides(fact.text))
    .filter(text => !joined || !text.includes(chess.squareName(joined.target)));
  does.push(...others);
  if (!does.length) does.push(swapSides(plainNote(before, move)));
  return does.filter(Boolean).slice(0, 2);
}

/** What they want next, or what they missed. Null if there is nothing to add. */
function whatFollows(scene) {
  const { context, reading, now } = scene;
  const { analysis, theirMove } = context;
  const { kind, short, trap, flaw, plan } = reading;
  if (mateIn(analysis.score) === 1) {
    return { ...now, html: paragraphs('What they missed: you can checkmate them right now.') };
  }
  if (trap) {
    return { ...now, html: paragraphs(`${short} If you take it, ${yourLoss(trap.result)}`), story: trap };
  }
  if (kind === 'mistake' && flaw) {
    return { ...now, html: paragraphs(`What they missed: ${yourWin(flaw.result)}`), story: flaw };
  }
  if (plan) {
    const text = kind === 'deep' ? capitalise(short.replace(/^(?:Check\. )?Looks ahead: /, '')) : wantsText(plan);
    return { ...now, html: paragraphs(text), story: plan };
  }
  const attacked = stillAttacked(scene);
  if (attacked) return attacked;
  if (mateIn(analysis.score) < 0) {
    return { ...now, html: paragraphs('From here they can force checkmate, whatever you play.') };
  }
  return theirMove && theirMove.t && analysis.score > -150
    ? { ...now, html: paragraphs('I looked a few moves ahead and found no threat behind it.') }
    : null;
}

/** A piece of yours that is still in danger, and whether that matters. Null if there is none. */
function stillAttacked({ context, after, you, opponent, now }) {
  const { analysis } = context;
  const square = dangers(after, you).find(danger => isBigPiece(after, danger));
  const bestMove = analysisMove(context, after);
  if (square === undefined || !bestMove) return null;
  const attackers = realAttackers(after, square, opponent);
  const attacker = attackers.length ? cheapestOf(after, attackers) : undefined;
  const { risk } = analysis;
  const isRisk = risk && risk.take.slice(2, 4) === chess.squareName(square);
  const taking = isRisk ? afterTake(after, [analysis.move], risk.take, risk, you) : null;

  let verdict = ', but you have something better to do first.';
  if (analysis.score < -100) verdict = ". You can't save everything here.";
  if (taking && (taking.mate || taking.net >= 1)) {
    verdict = '. It can stay there, because taking it still goes wrong for them.';
  }
  const isSaved = chess.threatOn(positionAfter(after, [analysis.move]), square) < 100;
  if (chess.moveFrom(bestMove) === square || isSaved) verdict = ', so that comes first now.';
  const from = attacker === undefined ? '' : ` from ${ownedPiece(after, attacker, you)}`;
  return {
    ...now,
    html: paragraphs(`${capitalise(ownedPiece(after, square, you))} is still under attack${from}${verdict}`),
    lines: attacker === undefined ? [] : [{ from: attacker, to: square, who: 'they' }],
  };
}

/** Whether they can really have seen all of that. */
function howMuchTheySaw(context, steps) {
  const level = opponentOf(context);
  if (context.theirMove && context.theirMove.how === 'rand') {
    return `${level.name} sometimes moves without thinking it through, and this was one of those.`;
  }
  const longest = Math.max(...steps.map(step => (step.story ? step.story.steps.length : 0)));
  return longest > level.sees + 2
    ? `${sightLine(level)} So they may not have seen all of this. It still works out the same.`
    : '';
}

function whatItMeansForYou({ context, after, now }) {
  const { analysis } = context;
  const bestMove = analysisMove(context, after);
  const found = facts(after, bestMove);
  let why = factLine(found);
  if (mateIn(analysis.score) < 0) {
    why = 'it holds out the longest';
  } else if (analysis.threat && mateIn(analysis.threat.score) > 0 && !found.some(fact => fact.kind === 'mate')) {
    why = ['it stops the checkmate', ...found.slice(0, 1).map(fact => fact.text)].join(', and ');
  }
  return {
    ...now,
    html: paragraphs(`Your best answer is <b>${uncapitalise(moveWords(after, bestMove))}</b>${why ? `: ${why}` : ''}.`),
    lines: [{ from: chess.moveFrom(bestMove), to: chess.moveTo(bestMove), who: 'you' }],
  };
}
