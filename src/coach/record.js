// Judging a move: how good it was, what it did, what it allowed, and what would have been better.

import * as chess from '../engine/index.js';
import { factLine, facts, isIdle } from './facts.js';
import { isMiss } from './grades.js';
import { lineCost, lineGain, lineToSans, positionAfter, positionAt } from './lines.js';
import { moveCategory } from './move_category.js';
import { didPhrase, ideaPhrase } from './move_phrases.js';
import { dangers } from './position.js';
import { mateIn, winChance } from './score.js';
import { confirmMotifs, TACTICAL } from './tricks.js';
import { nameAt, pieceOn } from './words.js';

/**
 * Everything known about one move you made. Records are saved with the game, so these names can't change without
 * converting old games. "Yours" is the move you played, "best" the engine's choice, and "reply" their answer to yours.
 *
 * @typedef {Object} MoveRecord
 * @property {number} ply Its place in the game, counting from 0.
 * @property {string} uci The move, like "g1f3".
 * @property {string} san The move, like "Nf3".
 * @property {string} cls The grade: a key of GRADES.
 * @property {number} loss How much of your chance of winning it gave away, in percentage points.
 * @property {number} sb The score of the best move, in hundredths of a pawn, for you.
 * @property {number} sa The score of your move.
 * @property {boolean} soft It gave something away, but you were so far ahead or behind that your chances hardly moved.
 * @property {boolean} equal Just as good as the best move.
 * @property {boolean} found Better than anything the engine had seen.
 * @property {boolean} back It let the chance go that their last move gave you.
 * @property {boolean} only There was no other legal move.
 * @property {boolean} idle It attacks nothing and opens no line.
 * @property {string} phase 'opening', 'middlegame' or 'endgame'
 * @property {string} best The best move, like "g1f3". `bestSan`, `bestFrom` and `bestTo` are the same move.
 * @property {Array<string>} bestPv The best line, like "Nf3".
 * @property {Array<string>} bestU The same line, longer and like "g1f3".
 * @property {string} ref Their best reply. `refSan`, `refFrom`, `refTo` and `refU` as for the best move.
 * @property {string} whyU What your move does, as a sentence without a full stop.
 * @property {string} whyB The same for the best move.
 * @property {?{k: string, s: string}} factB The kind and short text of the best move's main fact.
 * @property {string} catU The category of your move: see moveCategory.
 * @property {string} catB The category of the best move.
 * @property {string} userIdea What you did: "brought out a piece".
 * @property {string} bestIdea What the best move was about: "bring out another piece".
 * @property {Array<string>} tagsU What the engine calls your move: see describe.
 * @property {Array<string>} tagsB The same for the best move.
 * @property {Array<Object>} mU The main trick in your move, if any.
 * @property {Array<Object>} mB The main trick in the best move.
 * @property {Array<Object>} mR The main trick in their reply.
 * @property {number} matBest What the best line wins, counting a pawn as 1.
 * @property {number} matRef What your move wins (or, below 0, loses).
 * @property {?{sq: number, name: string, moved: boolean, already: boolean}} hang The piece your move left to be taken.
 *     `moved`: it's the one you just moved. `already`: it was in danger before.
 * @property {number} looseNow How many of your pieces can be taken after your move.
 * @property {number} latePromo The square of a pawn that could have become a queen right away, or -1.
 * @property {Array<string>} flags What was wrong or right with it: see flagsFor.
 * @property {number} aggU How aggressive your move was. `aggB` is the same for the best move.
 * @property {?Object} risk What you leave to be taken with the best move, if anything.
 */

const LINE = 6; // how many moves of a line to show, and to count what it wins

/**
 * Judges a move.
 * @param {string} fen0 The position the game started from.
 * @param {Array<string>} moves The moves before this one.
 * @param {string} uci The move you made.
 * @param {Object} before The engine's look at the position before it.
 * @param {Object} after The engine's look at the position after it, scored for the opponent.
 * @param {{moveNo: number, was: number, repeat: boolean}} game The move number, the score before their last move, and
 *     whether you moved the same piece again with others still at home. The last two can be left out.
 * @return {MoveRecord}
 */
export function buildRecord(fen0, moves, uci, before, after, game) {
  const pos = positionAt(fen0, moves);
  const side = pos.turn;
  const move = pos.fromUci(uci);
  const best = before.move || uci;
  const bestMove = pos.fromUci(best) || move;
  const next = positionAfter(pos, [uci]);
  const reply = after.move ? next.fromUci(after.move) : 0;
  const bestLine = lineOf(before, best);
  const replyLine = lineOf(after, after.move);
  const yourLine = [uci, ...(after.pv || [])];
  const yourFacts = facts(pos, move, yourLine);
  const bestFacts = facts(pos, bestMove, before.pv);
  const yourTags = [...chess.describe(pos, move)];
  const bestTags = [...chess.describe(pos, bestMove)];
  const yourCategory = moveCategory(pos, move, side);
  const bestCategory = moveCategory(pos, bestMove, side);

  const record = {
    ply: moves.length,
    uci,
    san: pos.san(move),
    from: chess.moveFrom(move),
    to: chess.moveTo(move),
    sb: before.score,
    sa: -after.score,
    phase: chess.gamePhase(pos),
    only: pos.legal().length === 1,
    risk: uci === best ? before.risk || null : null,
    whyU: factLine(yourFacts),
    idle: !yourFacts.length && isIdle(pos, move),
    looseNow: dangers(next, side).length,
    tagsU: yourTags,
    catU: yourCategory,
    userIdea: didPhrase(pos, move, yourCategory, yourTags),
    mU: mainTrick(pos, move, yourLine),
    aggU: chess.aggressionOf(new Set(yourTags)),

    best,
    bestSan: pos.san(bestMove),
    bestFrom: chess.moveFrom(bestMove),
    bestTo: chess.moveTo(bestMove),
    bestPv: lineToSans(pos, bestLine, LINE),
    bestU: bestLine.slice(0, 10),
    whyB: factLine(bestFacts),
    factB: bestFacts.length ? { k: bestFacts[0].kind, s: bestFacts[0].short } : null,
    tagsB: bestTags,
    catB: bestCategory,
    bestIdea: ideaPhrase(pos, bestMove, side, bestCategory),
    mB: mainTrick(pos, bestMove, bestLine),
    aggB: chess.aggressionOf(new Set(bestTags)),
    matBest: lineGain(pos, bestLine, side, LINE),

    ref: after.move,
    refSan: reply ? next.san(reply) : '',
    refFrom: reply ? chess.moveFrom(reply) : -1,
    refTo: reply ? chess.moveTo(reply) : -1,
    refU: replyLine.slice(0, 10),
    mR: reply ? mainTrick(next, reply, replyLine, 'wins') : [],
    matRef: lineCost(pos, yourLine, side, 7),
  };
  // You took on the right square with the wrong piece, so the idea is the piece, not the taking.
  if (record.to === record.bestTo && record.from !== record.bestFrom && /^(recapture|win)$/.test(bestCategory)) {
    const sameKind = nameAt(pos, record.from) === nameAt(pos, record.bestFrom);
    const piece = sameKind ? pieceOn(pos, record.bestFrom) : nameAt(pos, record.bestFrom);
    record.bestIdea = `take ${bestCategory === 'recapture' ? 'back ' : ''}with your ${piece} instead`;
  }

  // The coach checked this move against the best one and may have suggested it. That comparison was made in one go, so it stands.
  const suggested = (before.root || []).find(option => option.move === uci);
  const work = { pos, next, side, move, bestMove, reply, yourLine, yourFacts, suggested, game };
  work.isBook = fen0 === chess.START && moves.length < 16 && chess.bookMoves(moves).includes(uci);
  work.isMate = !after.move && record.sa > chess.MATE - 1000;
  record.hang = hungPiece(record, work, after.pv || []);
  gradeMove(record, work);
  record.flags = flagsFor(record, work);
  // Their last move gave you a chance, and after yours you're about where you were before it.
  const hadChance = game.was != null && record.sb - game.was >= 120;
  record.back = hadChance && record.sa >= game.was - 60 && uci !== best;
  if (isMiss(record)) record.cls = 'miss';
  record.loss = Math.round(record.loss * 10) / 10;
  return record;
}

/** The engine's line, or just its move if there is no line. */
function lineOf(analysis, move) {
  if (analysis.pv && analysis.pv.length) return analysis.pv;
  return move ? [move] : [];
}

/** The biggest trick in a move, in a list. The list is empty if there is none. `except` is a type to leave out. */
function mainTrick(pos, move, line, except) {
  const tricks = confirmMotifs(chess.motifs(pos, move), pos, line, pos.turn);
  const top = chess.topMotif(tricks.filter(trick => TACTICAL.has(trick.type) && trick.type !== except));
  return top ? [top] : [];
}

/** The piece this move left to be taken, or null. */
function hungPiece(record, { pos, next, side, bestMove, reply, suggested }, replyLine) {
  const describe = (square, already) => ({
    sq: square,
    name: nameAt(next, square),
    moved: square === record.to,
    already,
  });
  const isLoose = square => next.board[square] && chess.sideAt(next, square) === side;
  if (reply && chess.isCapture(reply) && isLoose(record.refTo) && chess.threatOn(next, record.refTo) >= 200) {
    return describe(record.refTo, record.refTo !== record.to && chess.threatOn(pos, record.refTo) >= 200);
  }
  // A piece they were already attacking can also be taken a move or two later: that is still why it was lost.
  if (suggested || record.uci === record.best || record.matRef > -2) return null;
  const ignored = ignoredPiece(pos, next, record, bestMove, replyLine.slice(0, 5));
  return ignored === null ? null : describe(ignored, true);
}

/**
 * You moved while one of your other pieces was already under attack. Either their answers take it, or saving it was the
 * move to play and they win something else because you still have two things to save. Returns its square, or null.
 */
function ignoredPiece(pos, next, record, bestMove, replyLine) {
  let left = dangers(pos, pos.turn).filter(
    square => square !== record.from && chess.typeAt(pos, square) > chess.PAWN && chess.threatOn(next, square) >= 200,
  );
  const afterBest = positionAfter(pos, [record.best]);
  const toSave = left.find(square => square === chess.moveFrom(bestMove) || chess.threatOn(afterBest, square) < 100);
  const later = next.clone();
  let theyWonAnother = false;
  for (let i = 0; i < replyLine.length && left.length; i++) {
    const move = later.fromUci(replyLine[i]);
    if (!move) break;
    const to = chess.moveTo(move);
    if (i % 2) {
      left = left.filter(square => square !== chess.moveFrom(move)); // you moved it away in time
    } else if (left.includes(to)) {
      return to;
    } else if (chess.typeAt(later, to) > chess.PAWN) {
      theyWonAnother = true;
    }
    later.make(move);
  }
  return theyWonAnother && toSave !== undefined ? toSave : null;
}

/** Sets the grade (`cls`) and everything that goes into it. */
function gradeMove(record, work) {
  const { sb, sa } = record;
  const { suggested, move, bestMove } = work;
  const isBest = record.uci === record.best;
  const mateForYou = mateIn(sa) > 0;

  record.loss = isBest ? 0 : Math.max(0, winChance(sb) - winChance(sa));
  if (suggested) record.loss = Math.min(record.loss, Math.max(0, winChance(sb) - winChance(suggested.score)));
  // Only one move is "the best". Another can be just as good, or better than anything the coach had seen.
  record.found = !isBest && !suggested && sa - sb >= 40;
  record.equal =
    !isBest && !work.isMate && !record.found && record.loss <= 0.6 && sb - sa <= 40 && !(mateIn(sb) > 0 && sa < sb);

  if (work.isBook && record.loss < 6) {
    record.cls = 'book';
    record.loss = Math.min(record.loss, 1);
  } else if (isBest || work.isMate || record.found) {
    record.cls = 'best';
  } else {
    record.cls = gradeByLoss(record.loss);
  }

  const missedPromotion = !isBest && chess.promotionOf(bestMove) && !chess.promotionOf(move);
  record.latePromo = missedPromotion ? record.bestFrom : -1;
  if (missedPromotion && ['best', 'excellent'].includes(record.cls)) record.cls = 'good';

  // In a decided game the winning chances barely move, so also look at what the move really gives away.
  const isOwnIdea = !isBest && !suggested;
  work.isGift = record.hang && isOwnIdea && record.cls !== 'book' && record.matRef <= -3 && sb - sa >= 200 && sa < 1500;
  if (work.isGift && record.cls !== 'blunder') record.cls = 'mistake';
  record.soft =
    !work.isGift &&
    isOwnIdea &&
    ['best', 'excellent', 'good'].includes(record.cls) &&
    !mateForYou &&
    mateIn(sb) >= 0 &&
    (mateIn(sa) < 0 || (sb - sa >= 200 && record.matRef <= -2));
  if (record.soft) record.cls = mateIn(sa) < 0 ? 'mistake' : 'inaccuracy';

  // When you're far ahead a missed checkmate hardly changes your chances, but a checkmate in one or two is the thing to
  // see. A checkmate in one always is, even when you can still force it later.
  work.missedMateNow = mateIn(sb) === 1 && !work.isMate;
  work.missedQuickMate = !isBest && (work.missedMateNow || (mateIn(sb) === 2 && !mateForYou));
  if (work.missedQuickMate && !['mistake', 'blunder'].includes(record.cls)) record.cls = 'inaccuracy';
}

function gradeByLoss(loss) {
  if (loss <= 2) return 'excellent';
  if (loss <= 5) return 'good';
  if (loss <= 10) return 'inaccuracy';
  return loss <= 20 ? 'mistake' : 'blunder';
}

// The flags for something that happened on the board. If there is one, the move wasn't bad because of a habit.
const TACTICAL_FLAGS = [
  'hung',
  'allowedTactic',
  'missedTactic',
  'missedWin',
  'missedMate',
  'allowedMate',
  'ignoredThreat',
];

/** Lists what was wrong (or right) with the move. The coach's words, your habits and the report are built from these. */
function flagsFor(record, work) {
  const { sb, sa, loss, matRef, matBest, hang, tagsU, tagsB, mB, mR } = record;
  const { pos, move, side, game } = work;
  const flags = [];
  const has = (...names) => names.some(name => flags.includes(name));
  const addIf = (isTrue, name) => {
    if (isTrue) flags.push(name);
  };

  // What it allowed.
  const isBad = (loss >= 5 || work.isGift || record.soft || work.missedQuickMate) && record.cls !== 'book';
  addIf(isBad && mateIn(sa) < 0 && mateIn(sb) >= 0, 'allowedMate');
  const canForceMate = mateIn(sb) > 0 && mateIn(sb) <= 5;
  addIf(isBad && canForceMate && (work.missedMateNow || mateIn(sa) <= 0), 'missedMate');
  addIf(isBad && hang && matRef <= -2, 'hung');
  addIf(isBad && hang && hang.already && matRef <= -2, 'ignoredThreat');
  const isMateTrick = mR.length && ['mate', 'backrank'].includes(mR[0].type);
  addIf(isBad && mR.length && !has('allowedMate') && (matRef <= -2 || isMateTrick), 'allowedTactic');
  addIf(loss >= 10 && matRef <= -2 && !has('hung', 'allowedMate', 'allowedTactic'), 'deep');

  // What it missed. You only missed a win if your own move doesn't win about as much.
  addIf(isBad && mB.length && record.uci !== record.best && !has('missedMate'), 'missedTactic');
  const extra = matBest - lineGain(pos, work.yourLine, side, LINE);
  const isSameTake = record.catB === 'recapture' && record.to === record.bestTo;
  addIf(isBad && matBest >= 2 && extra >= 2 && !isSameTake && !has('missedTactic', 'missedMate'), 'missedWin');

  // Habits.
  const didOnly = (tag, minLoss) => tagsU.includes(tag) && loss >= minLoss;
  const wasAttacked = chess.attackersOf(pos, record.from, side ^ 1).length > 0;
  const isCapture = chess.isCapture(move);
  addIf(didOnly('retreat', 3) && !wasAttacked && !tagsB.includes('retreat') && !isCapture, 'scared');
  const isActive = work.yourFacts.some(fact =>
    ['attack', 'check', 'win', 'trade', 'space', 'free', 'open'].includes(fact.kind),
  );
  addIf(loss >= 4 && !isActive && record.aggU < record.aggB - 0.9 && !has(...TACTICAL_FLAGS), 'passive');
  addIf(loss >= 10 && record.aggU >= 1 && record.aggU > record.aggB && matRef <= -1, 'reckless');
  if (record.phase === 'opening' || game.moveNo <= 12) {
    const develops = tags => tags.includes('develop') || tags.includes('castle');
    addIf(didOnly('queenEarly', 2), 'queenEarly');
    addIf(didOnly('flankPawn', 3), 'flankPawn');
    addIf(didOnly('kingWalk', 3), 'kingWalk');
    addIf(loss >= 3 && develops(tagsB) && !develops(tagsU), 'underdev');
    addIf(loss >= 2 && game.repeat, 'repeatPiece');
  }
  const kingShouldMove = tagsB.includes('kingActive') && !tagsU.includes('kingActive');
  addIf(record.phase === 'endgame' && loss >= 3 && kingShouldMove, 'endgameKing');

  addIf(loss >= 5 && !has(...TACTICAL_FLAGS), 'positional');
  addIf(record.mU.length && loss <= 2 && !work.missedQuickMate, 'foundTactic');
  return flags;
}
