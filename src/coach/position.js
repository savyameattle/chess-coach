// Reading a position: what is attacked, what is protected, what is free to move.
//
// Squares are the engine's numbers (see engine/rules.js), and `side` is 0 for White and 1 for Black.

import * as chess from '../engine/index.js';
import { andList, ownedName } from './words.js';

/** The four squares in the middle of the board. */
export const CENTRE = [0x33, 0x34, 0x43, 0x44];

const FILE_NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7];
const ROW = 16; // one row up is 16 squares further

/** A move this close to the best one, in hundredths of a pawn, is fine to suggest: no opponent here will notice. */
export const CLOSE_ENOUGH = 30;

/** The squares of all of a side's pieces. */
export function piecesOf(pos, side) {
  const squares = [];
  chess.forEachPiece(pos, (square, piece) => {
    if (chess.sideOf(piece) === side) squares.push(square);
  });
  return squares;
}

export const valueAt = (pos, square) => chess.VALUE[chess.typeAt(pos, square)];

/** What a list of captured piece types is worth, counting a pawn as 1. */
export const totalPoints = types => types.reduce((sum, type) => sum + chess.POINTS[type], 0);

/** The square, out of `squares`, with the least valuable piece on it. */
export const cheapestOf = (pos, squares) =>
  squares.reduce((best, square) => (valueAt(pos, square) < valueAt(pos, best) ? square : best));

/** The side has nothing left but its king. */
export const bareKing = (pos, side) => piecesOf(pos, side).length === 1;

export const hasMajor = (pos, side) =>
  piecesOf(pos, side).some(square => [chess.ROOK, chess.QUEEN].includes(chess.typeAt(pos, square)));

/** How many squares a piece can go to. */
export function mobility(pos, square) {
  const side = chess.sideAt(pos, square);
  return chess.attacksFrom(pos, square).filter(to => !pos.board[to] || chess.sideAt(pos, to) !== side).length;
}

/** The knights and bishops that haven't moved yet. */
export function homeMinors(pos, side) {
  return chess.MINOR_HOME_SQUARES[side].filter(square => {
    const homeType = [1, 6].includes(chess.fileOf(square)) ? chess.KNIGHT : chess.BISHOP;
    return pos.board[square] === chess.pieceCode(homeType, side);
  });
}

/** The side's pieces that could be taken with a real loss. The king doesn't count. */
export const dangers = (pos, side) =>
  piecesOf(pos, side).filter(square => chess.typeAt(pos, square) !== chess.KING && chess.threatOn(pos, square) >= 100);

/** The pieces of `side` that could really capture (or take back) on a square: pinned ones don't count. */
export const realAttackers = (pos, square, side) =>
  chess.attackersOf(pos, square, side).filter(attacker => !chess.pinnedOff(pos, attacker, square));

/**
 * The knight or better that costs `side` the most if the other side takes it right now, or null.
 * Leaves out the piece on `skip`.
 * @return {?{sq: number, by: number, v: number}} The piece, the piece that takes it and the loss.
 */
export function hanging(pos, side, skip) {
  if (pos.inCheck() || pos.turn !== side) return null;
  const passed = pos.clone();
  passed.makeNull();
  let worst = null;
  for (const move of passed.legal()) {
    const square = chess.moveTo(move);
    if (!chess.isCapture(move) || square === skip || chess.typeAt(passed, square) < chess.KNIGHT) continue;
    const loss = chess.captureGain(passed, chess.moveFrom(move), square, false);
    if (loss >= 180 && (!worst || loss > worst.v)) worst = { sq: square, by: chess.moveFrom(move), v: loss };
  }
  return worst;
}

/** The enemy pieces a move attacks that are worth more than the piece that moved, or that nothing protects. */
export function threatTargets(pos, move) {
  const side = pos.turn;
  const to = chess.moveTo(move);
  pos.make(move);
  const targets = chess
    .attacksFrom(pos, to)
    .filter(square => pos.board[square] && chess.sideAt(pos, square) !== side)
    .filter(square => chess.typeAt(pos, square) !== chess.KING)
    .filter(square => valueAt(pos, square) > valueAt(pos, to) || !chess.attackersOf(pos, square, side ^ 1).length);
  pos.unmake();
  return targets;
}

export function givesCheck(pos, move) {
  pos.make(move);
  const isCheck = pos.inCheck();
  pos.unmake();
  return isCheck;
}

/** Whether `square` lies between two others on a straight line. */
export function between(from, to, square) {
  const rows = chess.rowOf(to) - chess.rowOf(from);
  const files = chess.fileOf(to) - chess.fileOf(from);
  const isStraight = rows === 0 || files === 0 || Math.abs(rows) === Math.abs(files);
  if (!isStraight || from === to) return false;
  const step = Math.sign(rows) * ROW + Math.sign(files);
  for (let at = from + step; at !== to; at += step) if (at === square) return true;
  return false;
}

/**
 * Moving a piece can stop it doing a job. Says whether `move` is what allowed `reply`, because the piece no longer guards
 * the square the reply goes to ("guard") or no longer stands in its way ("block"). Returns null if it isn't.
 * @return {?{kind: string, sq: number, only: (boolean|undefined)}} `only`: it was the only guard.
 */
export function leftBehind(pos, move, reply) {
  const from = chess.moveFrom(move);
  const square = chess.moveTo(reply);
  const replyFrom = chess.moveFrom(reply);
  if (square === chess.moveTo(move) || square === from) return null;
  const after = pos.clone();
  after.make(move);
  const isGuard = chess.attacksFrom(pos, from).includes(square) && !chess.pinnedOff(pos, from, square);
  if (isGuard && !chess.attacksFrom(after, chess.moveTo(move)).includes(square)) {
    return { kind: 'guard', sq: square, only: !realAttackers(after, square, pos.turn).length };
  }
  const wasInTheWay = chess.typeAt(pos, replyFrom) !== chess.KNIGHT && between(replyFrom, square, from);
  return wasInTheWay ? { kind: 'block', sq: square } : null;
}

/** The side to move is in check. Says what covers the squares around its king, or '' if the king can move. */
export function kingStuck(pos, you) {
  const side = pos.turn;
  const king = pos.kings[side];
  if (pos.legal().some(move => chess.moveFrom(move) === king)) return '';
  const around = chess.KING_STEPS.map(step => king + step)
    .filter(chess.isOnBoard)
    .filter(square => !pos.board[square] || chess.sideAt(pos, square) !== side);
  const name = side === you ? 'Your king' : 'Their king';
  if (!around.length) return `${name} can't move, because its own pieces are in the way.`;

  const withoutKing = pos.clone(); // the king can't hide behind itself
  withoutKing.board[king] = 0;
  const coveredBy = new Map();
  for (const square of around) {
    const [guard] = chess.attackersOf(withoutKing, square, side ^ 1);
    if (guard === undefined) return '';
    coveredBy.set(guard, [...(coveredBy.get(guard) || []), chess.squareName(square)]);
  }
  if (coveredBy.size > 3) return `${name} can't move: every square around it is covered.`;
  const guards = [...coveredBy].map(([guard, squares]) => `${ownedName(pos, guard, you)} covers ${andList(squares)}`);
  return `${name} can't move, because ${andList(guards)}.`;
}

/** The side can still castle toward the h-file, and nothing stands in between. */
export function castleClear(pos, side) {
  const home = side === chess.WHITE ? 0 : 7 * ROW;
  const right = side === chess.WHITE ? 1 : 4;
  return !!(pos.castle & right) && !pos.board[home + 5] && !pos.board[home + 6];
}

/** What stands between the two rooks on their back row, or null if they aren't both there. */
function betweenRooks(pos, side) {
  const home = side === chess.WHITE ? 0 : 7 * ROW;
  const rook = chess.pieceCode(chess.ROOK, side);
  const [first, second, third] = FILE_NUMBERS.filter(file => pos.board[home + file] === rook);
  if (second === undefined || third !== undefined) return null;
  return FILE_NUMBERS.slice(first + 1, second)
    .map(file => home + file)
    .filter(square => pos.board[square]);
}

/** The two rooks protect each other along the back row. */
export function rooksLinked(pos, side) {
  const inBetween = betweenRooks(pos, side);
  return !!inBetween && !inBetween.length;
}

/** The queen is the only thing between the two rooks. */
export function rooksSplitByQueen(pos, side, queen) {
  const inBetween = betweenRooks(pos, side);
  return !!inBetween && inBetween.length === 1 && inBetween[0] === queen;
}

/** Whether a pawn of `side` could ever attack this square. */
export function pawnCanHit(pos, square, side) {
  return piecesOf(pos, side).some(pawn => {
    if (chess.typeAt(pos, pawn) !== chess.PAWN || Math.abs(chess.fileOf(pawn) - chess.fileOf(square)) !== 1) {
      return false;
    }
    return side === chess.WHITE ? chess.rowOf(pawn) < chess.rowOf(square) : chess.rowOf(pawn) > chess.rowOf(square);
  });
}

/** The files without any pawns, as numbers from 0 to 7. */
export function openFiles(pos) {
  const blocked = new Set(
    [...piecesOf(pos, chess.WHITE), ...piecesOf(pos, chess.WHITE ^ 1)]
      .filter(square => chess.typeAt(pos, square) === chess.PAWN)
      .map(chess.fileOf),
  );
  return FILE_NUMBERS.filter(file => !blocked.has(file));
}

/** The pawns with no enemy pawn in front of them, on their own file or the ones next to it. */
export function passedPawns(pos, side) {
  const pawnsOf = owner => piecesOf(pos, owner).filter(square => chess.typeAt(pos, square) === chess.PAWN);
  const theirs = pawnsOf(side ^ 1);
  const isAhead = (pawn, other) =>
    side === chess.WHITE ? chess.rowOf(other) > chess.rowOf(pawn) : chess.rowOf(other) < chess.rowOf(pawn);
  return pawnsOf(side).filter(
    pawn => !theirs.some(other => Math.abs(chess.fileOf(other) - chess.fileOf(pawn)) <= 1 && isAhead(pawn, other)),
  );
}
