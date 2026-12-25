// Stories: a line of moves, acted out on the board one at a time, that shows what a move leads to.

import * as chess from '../engine/index.js';
import { isRecapture, positionAfter, positionAt, takeBacks } from './lines.js';
import { threatTargets, totalPoints } from './position.js';
import { andList, countPieces, nameAt, typeName } from './words.js';

/**
 * @typedef {Object} Story
 * @property {Array<Step>} steps
 * @property {string} result "You lose a knight for nothing.", or '' if nothing big changes hands.
 * @property {boolean} mate It ends in checkmate.
 * @property {Array<number>} lost The types of the pieces you lose.
 * @property {Array<number>} got The types of the pieces you take.
 * @property {Array<number>} gone What you really lose, once fair trades are taken out.
 * @property {number} traded How many pieces were fairly traded.
 * @property {number} net What you win (or, below 0, lose), counting a pawn as 1.
 * @property {string} promo Who gets a new queen: 'you', 'they' or ''.
 * @property {Position=} base The position it starts from.
 * @property {string=} kind 'good', 'bad' or 'threat', which decides its colour on the board.
 *
 * @typedef {Object} Step
 * @property {string} uci The move, like "g1f3".
 * @property {string} san The move, like "Nf3".
 * @property {number} from
 * @property {number} to
 * @property {string} who 'you' or 'they'
 * @property {string} short "takes your knight"
 * @property {string} text "Their bishop takes your knight"
 * @property {number} cap The type of the piece it takes, or 0.
 * @property {boolean} back It takes back.
 * @property {number} promo The type the pawn becomes, or 0.
 * @property {boolean} mate
 */

/** One move as a Step. `pos` is the position before it, and `you` the side the coach is talking to. */
export function stepOf(pos, move, you) {
  const isYours = pos.turn === you;
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  let captured = 0;
  if (chess.isCapture(move)) captured = pos.board[to] ? chess.typeAt(pos, to) : chess.PAWN;
  const after = positionAfter(pos, [pos.uci(move)]);
  const isMate = after.inCheck() && !after.legal().length;

  const actions = [];
  if (chess.isCastling(move)) actions.push('castles');
  if (captured) {
    const isPlainTakeBack = isRecapture(pos, move) && captured === chess.PAWN;
    actions.push(isPlainTakeBack ? 'takes back' : `takes ${isYours ? 'their' : 'your'} ${typeName(captured)}`);
  }
  if (chess.promotionOf(move)) actions.push(`becomes a ${typeName(chess.promotionOf(move))}`);
  const action = actions.join(' and ');
  const effect = isMate ? 'checkmate' : effectOf(pos, after, move, !action, isYours);
  const short = [action, effect].filter(Boolean).join(isMate ? ': ' : ', ');

  return {
    uci: pos.uci(move),
    from,
    to,
    san: pos.san(move),
    who: isYours ? 'you' : 'they',
    short,
    text: `${isYours ? 'Your' : 'Their'} ${nameAt(pos, from)} ${inSentence(short)}`,
    cap: captured,
    back: isRecapture(pos, move),
    promo: chess.promotionOf(move),
    mate: isMate,
  };
}

/** What a move does besides taking or castling. `isQuiet` is true if it does neither, so something has to be said. */
function effectOf(pos, after, move, isQuiet, isYours) {
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const isSafe = chess.threatOn(after, to) < 100;
  const targets = threatTargets(pos, move).map(square => nameAt(after, square));
  if (after.inCheck()) {
    return targets.length && isSafe && targets[0] !== 'pawn' ? `hits king and ${targets[0]}` : 'check';
  }
  if (!isQuiet) return '';
  if (pos.inCheck() && chess.typeAt(pos, from) === chess.KING) return 'steps out of check';
  if (isSafe && targets.length > 1) return `attacks ${targets[0]} and ${targets[1]}`;
  if (isSafe && targets.length) return `attacks ${isYours ? 'their' : 'your'} ${targets[0]}`;
  if (chess.threatOn(pos, from) >= 100) return 'moves to safety';
  if (pos.inCheck()) return 'blocks the check';
  return `to ${chess.squareName(to)}`;
}

/** Turns the few words next to an arrow into the end of a sentence. */
function inSentence(short) {
  return short
    .replace(/^to /, 'goes to ')
    .replace(/^check(mate)?$/, 'gives check$1')
    .replace(/: checkmate$/, ", and that's checkmate")
    .replace(/, check$/, ' with check')
    .replace(/, hits king/, ' and hits king');
}

/**
 * Finds where to stop a line: the shortest start of it that makes the point.
 * `want` is 'win' or 'lose': whether the line is meant to show something `side` wins or loses.
 * Returns { end, diff, mate, balance }: the index of the last move, what the whole line changes for `side`, whether it
 * ends in checkmate, and what has changed after each move.
 */
function lineStop(pos, line, side, want) {
  const played = pos.clone();
  const lead = () => chess.material(played, side) - chess.material(played, side ^ 1);
  const start = lead();
  const balance = [];
  for (const uci of line) {
    const move = played.fromUci(uci);
    if (!move) break;
    played.make(move);
    balance.push(lead() - start);
    if (played.inCheck() && !played.legal().length) {
      return { end: balance.length - 1, diff: want === 'lose' ? -99 : 99, mate: true };
    }
  }
  if (!balance.length) return { end: -1, diff: 0 };

  // The line can stop in the middle of a trade, so count the last two moves at their worst for whoever gains.
  const lastTwo = balance.slice(-2);
  const diff = want === 'lose' ? Math.max(...lastTwo) : Math.min(...lastTwo);
  // Stop as soon as (nearly) all of it has happened and none of it comes back.
  const slack = Math.abs(diff) >= 3 ? 1 : 0;
  const gain = value => (want === 'lose' ? -value : value);
  const end = balance.findIndex(
    (value, i) =>
      gain(value) >= gain(diff) - slack && balance.slice(i).every(later => gain(later) >= gain(value) - slack),
  );
  return { end: end < 0 ? balance.length - 1 : end, diff, balance };
}

/** A line that goes on for too long: finds an earlier place to stop. */
function earlierEnd(line, { end, diff, balance }, want, max) {
  const gain = value => (want === 'lose' ? -value : value);
  // It starts with a new queen: the queen is the point, so stop there.
  const queen = line.findIndex(
    (uci, i) => uci.length === 5 && i < balance.length && gain(balance[i]) > 0 && gain(diff) >= gain(balance[i]),
  );
  if (queen >= 0 && queen < max) return queen;
  // More keeps being won for many moves: stop at the biggest gain within reach that is never given back.
  const kept = balance
    .slice(0, max)
    .map((value, i) => ({ i, value: gain(value) }))
    .filter(point => point.value >= 2 && balance.slice(point.i).every(later => gain(later) >= point.value - 1))
    .sort((a, b) => b.value - a.value || a.i - b.i);
  return kept.length ? kept[0].i : end;
}

/**
 * Acts out a line of moves.
 * @param {Position} pos
 * @param {Array<string>} line Moves like "e2e4".
 * @param {Object} options
 * @param {number} options.you The side the coach is talking to.
 * @param {string} options.want 'win' or 'lose' to stop when that has happened, or 'show' to just play the first moves.
 * @param {number=} options.max The most moves to show.
 * @param {boolean=} options.all Play the whole line, wherever the point of it is.
 * @param {Array<number>=} options.pre The types of pieces you took just before this.
 * @return {Story}
 */
export function story(pos, line, options) {
  const told = tell(pos, line, options);
  if (options.want === 'show' || told.mate || !told.steps.length) return told;
  if (told.result) return finishTrade(pos, line, options, told);
  // A plain capture that wins a piece can get lost in a long, messy line: then just show the capture and the best take-back.
  return plainCapture(pos, line, options) || told;
}

function tell(pos, line, { you, want, max = want === 'show' ? 3 : 6, all = false, pre = [] }) {
  let end = Math.min(line.length, max) - 1;
  if (all) {
    end = line.length - 1;
  } else if (want !== 'show') {
    const stop = lineStop(pos, line, you, want);
    ({ end } = stop);
    if (stop.balance && end >= max) end = earlierEnd(line, stop, want, max);
  }
  const isTooLong = end >= max;
  const played = playOut(pos, line.slice(0, Math.min(end + 1, max)), you, pre);
  const { steps, lost, got, promoted, mate } = played;

  const yours = promoted.filter(piece => piece.who === 'you').map(piece => piece.type);
  const theirs = promoted.filter(piece => piece.who === 'they').map(piece => piece.type);
  // A pawn that becomes a queen gains 8: the queen's 9, less the pawn.
  const promotionGain = types => totalPoints(types) - types.length;
  const net = totalPoints(got) - totalPoints(lost) + promotionGain(yours) - promotionGain(theirs);

  let outcome = { result: '', gone: lost, traded: 0 };
  if (mate) {
    outcome.result = `That's checkmate. You ${steps[steps.length - 1].who === 'you' ? 'win' : 'lose'}.`;
  } else if (!isTooLong && want !== 'show') {
    const isTakeBack = steps.length > 0 && steps[0].back;
    outcome.result = promotionResult(yours, theirs, lost, got, net);
    if (!outcome.result) outcome = tradeResult(lost, got, isTakeBack);
  }
  // No clear ending: the first moves are enough.
  if (isTooLong && !outcome.result && steps.length > 3) steps.length = 3;
  return { steps, mate, lost, got, net, ...outcome, promo: (theirs.length && 'they') || (yours.length && 'you') || '' };
}

/** Plays the moves and keeps count of what is taken. `promoted` lists the pieces that were a pawn when the line began. */
function playOut(pos, line, you, pre) {
  const steps = [];
  const lost = [];
  const got = pre.slice();
  const promoted = [];
  for (const uci of line) {
    const move = pos.fromUci(uci);
    if (!move) break;
    const step = stepOf(pos, move, you);
    pos.make(move);
    steps.push(step);
    // Capturing a piece that was a pawn a moment ago only undoes the promotion.
    const undone = promoted.findIndex(piece => piece.square === step.to && piece.who !== step.who);
    if (undone >= 0) {
      promoted.splice(undone, 1);
      step.cap = chess.PAWN;
    }
    if (step.cap) (step.who === 'you' ? got : lost).push(step.cap);
    const moved = promoted.find(piece => piece.square === step.from && piece.who === step.who);
    if (moved) moved.square = step.to;
    if (step.promo) promoted.push({ square: step.to, who: step.who, type: step.promo });
    if (step.mate) break;
  }
  steps.forEach(() => pos.unmake());
  return { steps, lost, got, promoted, mate: steps.some(step => step.mate) };
}

/** The result when somebody gets a new queen that decides it, or ''. */
function promotionResult(yours, theirs, lost, got, net) {
  if (yours.length && theirs.length) return 'Both of you get a new queen.';
  if (theirs.length && net < 0) {
    const start = `They get a new ${typeName(theirs[0])}`;
    if (totalPoints(lost) - totalPoints(got) >= 2) return `${start}, and you lose ${countPieces(lost)}.`;
    return got.length ? `${start}, and you only get ${countPieces(got)}.` : `${start}.`;
  }
  if (yours.length && net > 0) {
    const start = `You get a new ${typeName(yours[0])}`;
    if (totalPoints(got) - totalPoints(lost) >= 2) return `${start}, and win ${countPieces(got)}.`;
    return lost.length ? `${start} for ${countPieces(lost)}.` : `${start}.`;
  }
  return '';
}

/** What you win or lose once fair trades are taken out and named separately. */
function tradeResult(lost, got, isTakeBack) {
  const lostLeft = lost.slice();
  const gotLeft = got.slice();
  const takeOut = (yours, theirs) => {
    if (!lostLeft.includes(yours) || !gotLeft.includes(theirs)) return false;
    lostLeft.splice(lostLeft.indexOf(yours), 1);
    gotLeft.splice(gotLeft.indexOf(theirs), 1);
    return true;
  };
  const same = lost.filter(type => takeOut(type, type));
  // A knight and a bishop are worth the same, so that is a fair trade too.
  const mixed = [];
  for (const [yours, theirs] of [
    [chess.KNIGHT, chess.BISHOP],
    [chess.BISHOP, chess.KNIGHT],
  ]) {
    while (takeOut(yours, theirs)) mixed.push(`your ${typeName(yours)} for their ${typeName(theirs)}`);
  }

  // "Two pawns after trading pawns": the count already says it.
  const isAllPawns = !mixed.length && [...same, ...lostLeft, ...gotLeft].every(type => type === chess.PAWN);
  const swaps = [...new Set(same)].sort((a, b) => b - a).map(type => `${typeName(type)}s`);
  const names = [...swaps, ...mixed];
  const afterTrades = names.length && !isAllPawns ? ` after trading ${andList(names)}` : '';
  let result = '';
  if (totalPoints(lostLeft) > totalPoints(gotLeft)) {
    let inReturn = afterTrades ? '' : ' for nothing';
    if (gotLeft.length) inReturn = ` and only get ${countPieces(gotLeft)}`;
    result = `You lose ${countPieces(lostLeft)}${inReturn}${afterTrades}.`;
  } else if (totalPoints(gotLeft) > totalPoints(lostLeft)) {
    const win = isTakeBack && !afterTrades ? 'You win back' : 'You win';
    result = `${win} ${countPieces(gotLeft)}${lostLeft.length ? ` for ${countPieces(lostLeft)}` : ''}${afterTrades}.`;
  }
  return { result, gone: lostLeft, traded: same.length + mixed.length };
}

/**
 * The line stops at a capture, but there is a plain take-back on that square. Plays it out too, so that nobody reads
 * "for nothing" while looking at a protected piece.
 */
function finishTrade(pos, line, options, told) {
  const last = told.steps[told.steps.length - 1];
  const played = told.steps.map(step => step.uci);
  const more = last.cap ? takeBacks(pos, played, last.to) : [];
  if (!more.length) return told;
  const whole = [...played, ...more];
  const finished = tell(pos, whole, { ...options, all: true, max: whole.length });
  if (!finished.mate) {
    const stillStands = options.want === 'lose' ? finished.net < 0 : finished.net > 0;
    if (stillStands && finished.result && whole.length <= Math.max(6, options.max || 6)) return finished;
    // The line simply ended in the middle of a fair trade: nothing is lost or won.
    if (!stillStands && played.length === line.length) return { ...finished, result: '' };
  }
  told.result = told.result.replace(' for nothing', '');
  return told;
}

function plainCapture(pos, line, options) {
  const move = line.length ? pos.fromUci(line[0]) : 0;
  const isTheOneToGain = (pos.turn === options.you) === (options.want === 'win');
  if (!move || !isTheOneToGain || !chess.isCapture(move) || !pos.board[chess.moveTo(move)]) return null;
  const to = chess.moveTo(move);
  if (chess.captureGain(pos, chess.moveFrom(move), to, false) < 90) return null;
  const short = [line[0], ...takeBacks(pos, [line[0]], to).slice(0, 1)];
  const told = tell(pos, short, { ...options, all: true });
  return told.result && (options.want === 'lose' ? told.net < 0 : told.net > 0) ? told : null;
}

const endsWithMateBy = ({ steps }, who) => steps[steps.length - 1].who === who;

/** The story ends with you checkmating them, or at least a pawn ahead of where you started. */
export const isWin = acted => (acted.mate ? endsWithMateBy(acted, 'you') : !!acted.result && acted.net >= 1);

/** The story ends with them checkmating you, or with you behind where you started. */
export const isLoss = acted => (acted.mate ? endsWithMateBy(acted, 'they') : !!acted.result && acted.net < 0);

/**
 * What a threat costs you. A long line may never settle within a few moves: then this uses the shortest start of it that
 * already loses something real. Returns null if there isn't one.
 */
export function lossStory(pos, line, you) {
  const whole = story(pos, line, { you, want: 'lose', max: 5 });
  if (whole.mate) return isLoss(whole) ? whole : null;
  if (whole.steps.length && whole.result) return whole;
  let worst = null;
  for (let length = 1; length <= Math.min(9, line.length); length++) {
    const loss = story(pos, line.slice(0, length), { you, want: 'lose', max: length });
    if (!isLoss(loss)) continue;
    if (!worst || loss.mate || loss.net < worst.net - 1) worst = loss;
    if (loss.mate || worst.net <= -2) break;
  }
  return worst;
}

/** What the best line wins for you, or just its first moves if it wins nothing. */
export function gainStory(pos, line, you) {
  const { mate, diff } = lineStop(pos, line, you, 'win');
  const wins = mate || diff >= 1;
  return { ...story(pos, line, { you, want: wins ? 'win' : 'show' }), wins };
}

// The very first saved games don't have the full lines (refU and bestU), so there is no story for those.

/** What happens after the move in `record`. Returns null if nothing is known about it. */
export function badStory(game, record) {
  const pos = positionAt(game.fen0, game.moves.slice(0, record.ply));
  const you = pos.turn;
  const move = pos.fromUci(record.uci);
  if (!move) return null;
  const captured = chess.isCapture(move) ? [chess.typeAt(pos, chess.moveTo(move)) || chess.PAWN] : [];
  pos.make(move);
  const told = story(pos, record.refU || [], { you, want: 'lose', pre: captured });
  return told.steps.length ? { ...told, base: pos.clone(), kind: 'bad' } : null;
}

/** What the better move would have done. Returns null if nothing is known about it. */
export function goodStory(game, record) {
  const pos = positionAt(game.fen0, game.moves.slice(0, record.ply));
  const { wins, ...told } = gainStory(pos, record.bestU || [], pos.turn);
  if (!told.steps.length) return null;
  if (!wins && record.factB && record.factB.s) told.steps[0].short = record.factB.s;
  return { ...told, base: pos, kind: 'good' };
}
