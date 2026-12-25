// Questions about moves that have already been played: why they played something a few moves ago, how you lost a piece,
// and which of your moves was the mistake.

import * as chess from '../engine/index.js';
import { moveNumberAt, playedWords, positionsSoFar, yourRecords } from './game_so_far.js';
import { GRADES, SLIPS } from './grades.js';
import { shortNote } from './notes.js';
import { leftBehind } from './position.js';
import { couldHave, yourWin } from './results.js';
import { goodStory, isWin, story } from './stories.js';
import { walkThroughTheirMove } from './walk_through.js';
import { capitalise, moveWords, nameAt, paragraphs, typeName } from './words.js';

const targetOf = uci => uci.slice(2, 4);

/**
 * The latest move by `side` that fits the words.
 * @param {Context} context
 * @param {MoveWords} described See read_text.js.
 * @param {number} side
 * @return {number} Which move it was, or -1.
 */
export function findPast(context, described, side) {
  const { mover, target, isCastling, to } = described;
  if (!isCastling && !mover && !target && to === null) return -1;
  const positions = positionsSoFar(context);
  return context.moves.findLastIndex((uci, ply) => {
    const pos = positions[ply];
    return pos.turn === side && fits(pos, pos.fromUci(uci), described);
  });
}

function fits(pos, move, { mover, target, isCapture, isCastling, from, to }) {
  if (isCastling) return chess.isCastling(move);
  const start = chess.moveFrom(move);
  const end = chess.moveTo(move);
  if (mover && chess.typeAt(pos, start) !== mover) return false;
  if ((isCapture || target) && !chess.isCapture(move)) return false;
  if (target && (chess.typeAt(pos, end) || chess.PAWN) !== target) return false;
  if (to !== null && end !== to && start !== to) return false;
  return from === null || start === from;
}

/** The last time you moved a piece of this kind to a square where they took it, or -1. */
export function findSacrifice(context, type) {
  const positions = positionsSoFar(context);
  const { moves } = context;
  return moves.findLastIndex(
    (uci, ply) =>
      positions[ply].turn === context.side &&
      chess.typeAt(positions[ply], chess.parseSquare(uci.slice(0, 2))) === type &&
      ply + 1 < moves.length &&
      targetOf(moves[ply + 1]) === targetOf(uci),
  );
}

/**
 * "Why did they play that, back then?" The same walk through their thinking as for their last move.
 * @param {TypedQuestion} typed
 * @param {number} ply
 * @return {Question}
 */
export function whyThen(typed, ply) {
  const { context } = typed;
  const movesAgo = context.moves.length - 1 - ply;
  const known = (context.opp || {})[ply] || {};
  // The engine looks at whatever wasn't worked out at the time.
  const after = known.a == null || !known.am ? { before: movesAgo, after: [] } : null;
  const before = known.s == null ? { before: movesAgo + 1, after: [] } : null;
  const need = [after, before].filter(Boolean);
  return typed.about(need, results => {
    const theirMove = { ...known };
    if (after) {
      const { score, pv } = results[0];
      Object.assign(theirMove, { a: score, am: pv[0], apv: pv });
    }
    if (before) {
      const { score, pv } = results[need.indexOf(before)];
      Object.assign(theirMove, { s: score, m: pv[0], pv });
    }
    const then = {
      ...context,
      moves: context.moves.slice(0, ply + 1),
      pos: positionsSoFar(context)[ply + 1],
      theirMove,
      analysis: { move: theirMove.am, score: theirMove.a, pv: theirMove.apv || [], root: [] },
      review: true,
    };
    const answer = walkThroughTheirMove(then, null);
    if (movesAgo && answer.walk) {
      const [first] = answer.walk;
      first.html = first.html.replace('<p>', `<p>That was on move ${moveNumberAt(context, ply)}. `);
    }
    return answer;
  });
}

/** How you lost a piece: when, to what, and what let it happen. */
export function howYouLost(context, type) {
  const positions = positionsSoFar(context);
  const ply = context.moves.findLastIndex((uci, i) => {
    const pos = positions[i];
    const move = pos.fromUci(uci);
    const taken = chess.typeAt(pos, chess.moveTo(move)) || chess.PAWN;
    return pos.turn !== context.side && chess.isCapture(move) && taken === type;
  });
  if (ply < 0) return { html: paragraphs(`You haven't lost a ${typeName(type)} in this game.`) };

  const pos = positions[ply];
  const move = pos.fromUci(context.moves[ply]);
  const from = chess.moveFrom(move);
  const square = chess.moveTo(move);
  const yourMove = context.moves[ply - 1];
  return {
    html: paragraphs(
      `Their ${nameAt(pos, from)} took it on ${chess.squareName(square)}, on move ${moveNumberAt(context, ply)}.`,
      yourMove && pos.board[square] && whatLetThemTakeIt(context, ply, move, type),
    ),
    base: pos,
    last: yourMove ? [chess.parseSquare(yourMove.slice(0, 2)), chess.parseSquare(targetOf(yourMove))] : null,
    lines: [{ from, to: square, who: 'they' }],
    marks: [[square, 'r']],
  };
}

function whatLetThemTakeIt(context, ply, take, type) {
  const positions = positionsSoFar(context);
  const [before, pos] = [positions[ply - 1], positions[ply]];
  const square = chess.moveTo(take);
  const name = chess.squareName(square);

  const next = context.moves[ply + 1];
  if (next && targetOf(next) === name) {
    const taker = chess.typeAt(pos, chess.moveFrom(take));
    const difference = (chess.POINTS[taker] || 0) - chess.POINTS[type];
    let result = 'an even one.';
    if (difference > 0) result = 'you came out ahead.';
    if (difference < 0) result = `your ${typeName(type)} is worth more, so you lost out.`;
    return `You took their ${typeName(taker)} back, so it was a trade: ${result}`;
  }

  const yourMove = before.fromUci(context.moves[ply - 1]);
  if (chess.moveTo(yourMove) === square) {
    return chess.isCapture(yourMove)
      ? `It had just taken their ${before.board[square] ? nameAt(before, square) : 'pawn'} there.`
      : 'You had just moved it there, where they could take it.';
  }
  const played = playedWords(context, ply - 1);
  if (chess.threatOn(before, square) >= 100) {
    return `It was already under attack, and you played ${played} instead of saving it.`;
  }
  if (chess.threatOn(pos, square) < 100) return 'It was protected, but nobody took back.';
  const left = leftBehind(before, yourMove, take);
  let how = ', and that left it without enough protection.';
  if (left) how = left.kind === 'guard' ? '. That piece had been protecting it.' : '. That opened the way to it.';
  return `The move before, you played ${played}${how}`;
}

/** One of your moves, judged the way it was when you played it. */
export function aboutYourMove(context, record, lead = '') {
  const pos = positionsSoFar(context)[record.ply];
  const game = { fen0: context.fen0, moves: context.moves };
  const isSlip = SLIPS.includes(record.cls);
  const chance = isSlip && record.best !== record.uci ? goodStory(game, record) : null;
  const wins = chance && isWin(chance);

  let reason = record.whyU;
  if (isSlip) {
    reason = shortNote(game, record);
    // The next sentence says what was better, so this one only says what the move cost.
    if (/more useful|better to|could have|starting with/.test(reason)) reason = '';
  }
  const why = record.whyB ? `: ${record.whyB}.` : '.';
  const better = `${capitalise(moveWords(pos, pos.fromUci(record.best)))} was better`;
  const played = `${capitalise(playedWords(context, record.ply))} was ${GRADES[record.cls].a}`;
  return {
    html: paragraphs(
      `${lead}${played}${reason ? `: ${reason}` : ''}.`,
      isSlip && better + (wins ? `: ${couldHave(chance.result)}` : why),
    ),
    base: pos,
    last: null,
    story: chance,
    lines: [{ from: record.from, to: record.to, who: 'you' }],
  };
}

/** "What was my mistake?" */
export function worstSoFar(context) {
  const records = yourRecords(context);
  if (!records.length) {
    return { html: paragraphs("I haven't seen you make a move yet, so there's nothing to go on.") };
  }
  const slips = records.filter(({ cls }) => SLIPS.includes(cls)).sort((a, b) => b.loss - a.loss);
  if (!slips.length) return { html: paragraphs('None so far. None of your moves has cost you much.') };
  const start = slips.length > 1 ? 'Your most costly one so far was' : 'There was one,';
  return aboutYourMove(context, slips[0], `${start} on move ${moveNumberAt(context, slips[0].ply)}. `);
}

/** "Was that a mistake?" about their last move. */
export function wasItAMistake(typed) {
  const { context } = typed;
  const { pos, side, analysis, theirMove } = context;
  const known = theirMove ? theirMove.s : null;
  return typed.about(known == null ? [{ before: 1, after: [] }] : [], ([result]) => {
    const theirBest = known == null ? result.score : known;
    const givenAway = theirBest + analysis.score; // in hundredths of a pawn
    const played = capitalise(playedWords(context, context.moves.length - 1));
    let verdict = `No. ${played} was fine`;
    if (givenAway >= 40) verdict = `A small one. ${played} was a slip`;
    if (givenAway >= 80) verdict = `Yes. ${played} was a mistake`;
    if (givenAway >= 170) verdict = `Yes. ${played} was a blunder`;
    const gift = story(pos, analysis.pv || [analysis.move], { you: side, want: 'win', max: 6 });
    const wins = givenAway >= 40 && isWin(gift);
    return {
      html: paragraphs(verdict + (wins ? `: ${yourWin(gift.result)}` : '.')),
      story: wins ? { ...gift, base: pos, kind: 'good' } : null,
    };
  });
}
