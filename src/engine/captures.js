// Attacks and trades: who attacks a square, who is pinned, and what a series of captures on one square comes to.

import { VALUE } from './evaluate.js';
import {
  BISHOP,
  BISHOP_STEPS,
  fileOf,
  firstPieceAlong,
  isAt,
  isCapture,
  isEnPassant,
  isOnBoard,
  KING,
  KING_STEPS,
  KNIGHT,
  KNIGHT_STEPS,
  moveFrom,
  moveTo,
  PAWN,
  pieceCode,
  QUEEN,
  ROOK,
  ROOK_STEPS,
  rowOf,
  sideAt,
  sideOf,
  slides,
  STEPS,
  typeAt,
  typeOf,
  WHITE,
} from './rules.js';

const PAWN_ATTACKS_FROM = [
  [-15, -17],
  [15, 17],
]; // where a pawn of each side stands when it attacks a square

const DIAGONALS_FIRST = [...BISHOP_STEPS, ...ROOK_STEPS];

/** The square of the cheapest piece of `side` that attacks `sq`, or -1. */
export function leastAttacker(board, sq, side) {
  const pawn = pieceCode(PAWN, side);
  const [oneSide, otherSide] = PAWN_ATTACKS_FROM[side];
  if (isAt(board, sq + oneSide, pawn)) return sq + oneSide;
  if (isAt(board, sq + otherSide, pawn)) return sq + otherSide;
  const knight = pieceCode(KNIGHT, side);
  for (let i = 0; i < 8; i++) if (isAt(board, sq + KNIGHT_STEPS[i], knight)) return sq + KNIGHT_STEPS[i];
  let queen = -1;
  for (let i = 0; i < 8; i++) {
    const found = firstPieceAlong(board, sq, DIAGONALS_FIRST[i]);
    if (found < 0) continue;
    if (board[found] === pieceCode(i < 4 ? BISHOP : ROOK, side)) return found;
    if (queen < 0 && board[found] === pieceCode(QUEEN, side)) queen = found;
  }
  if (queen >= 0) return queen;
  const king = pieceCode(KING, side);
  for (let i = 0; i < 8; i++) if (isAt(board, sq + KING_STEPS[i], king)) return sq + KING_STEPS[i];
  return -1;
}

/** The squares of every piece of `side` that attacks `sq`. */
export function attackersOf(pos, sq, side) {
  const { board } = pos;
  const isThere = type => s => board[s] === pieceCode(type, side);
  const looksAlong = (step, i) => {
    const found = firstPieceAlong(board, sq, step);
    const slider = i < 4 ? ROOK : BISHOP; // KING_STEPS starts with the four straight ones
    return isThere(slider)(found) || isThere(QUEEN)(found) ? [found] : [];
  };
  return [
    ...PAWN_ATTACKS_FROM[side].map(step => sq + step).filter(isThere(PAWN)),
    ...KNIGHT_STEPS.map(step => sq + step).filter(isThere(KNIGHT)),
    ...KING_STEPS.map(step => sq + step).filter(isThere(KING)),
    ...KING_STEPS.flatMap(looksAlong),
  ];
}

/** The squares that the piece on `sq` attacks, whatever is standing on them. */
export function attacksFrom(pos, sq) {
  const type = typeAt(pos, sq);
  if (type === PAWN) {
    const ahead = sq + (sideAt(pos, sq) === WHITE ? 16 : -16);
    return [ahead - 1, ahead + 1].filter(isOnBoard);
  }
  if (!slides(type)) return STEPS[type].map(step => sq + step).filter(isOnBoard);
  const squares = [];
  for (const step of STEPS[type]) {
    for (let s = sq + step; isOnBoard(s); s += step) {
      squares.push(s);
      if (pos.board[s]) break;
    }
  }
  return squares;
}

/**
 * What a capture comes to, in hundredths of a pawn, if both sides keep taking on that square for as long as it's good for them.
 * Every capture is played on the board, cheapest piece first, and then all of them are taken back.
 */
export function captureGain(pos, from, to, isPassing) {
  const { board } = pos;
  const lifted = [];
  const lift = sq => {
    lifted.push(sq, board[sq]);
    board[sq] = 0;
  };
  const mover = board[from];
  const gains = [isPassing ? VALUE[PAWN] : VALUE[typeOf(board[to])]];
  let atRisk = VALUE[typeOf(mover)]; // the piece standing on the square now
  lift(from);
  if (isPassing) lift(to + (sideOf(mover) === WHITE ? -16 : 16));
  let side = sideOf(mover) ^ 1;
  for (;;) {
    const next = leastAttacker(board, to, side);
    if (next < 0) break;
    if (typeOf(board[next]) === KING && leastAttacker(board, to, side ^ 1) >= 0) break; // the king can't take something protected
    gains.push(atRisk - gains[gains.length - 1]);
    atRisk = VALUE[typeOf(board[next])];
    lift(next);
    side ^= 1;
  }
  // Working back from the last capture: each side only takes if it's better than stopping
  for (let i = gains.length - 1; i > 0; i--) gains[i - 1] = Math.min(gains[i - 1], -gains[i]);
  for (let i = lifted.length - 2; i >= 0; i -= 2) board[lifted[i]] = lifted[i + 1];
  return gains[0];
}

/** Whether the piece on `sq` is pinned to its own king, so that it isn't allowed to take on `to`. */
export function pinnedOff(pos, sq, to) {
  const { board } = pos;
  const side = sideOf(board[sq]);
  const king = pos.kings[side];
  if (!board[sq] || king === sq) return false;
  const rows = rowOf(sq) - rowOf(king);
  const files = fileOf(sq) - fileOf(king);
  const isStraight = rows === 0 || files === 0;
  if (!isStraight && Math.abs(rows) !== Math.abs(files)) return false;
  const step = Math.sign(rows) * 16 + Math.sign(files);
  if (firstPieceAlong(board, king, step) !== sq) return false;
  const pinner = firstPieceAlong(board, sq, step);
  if (pinner < 0 || sideOf(board[pinner]) === side) return false;
  if (![QUEEN, isStraight ? ROOK : BISHOP].includes(typeOf(board[pinner]))) return false;
  // Taking along the line of the pin is still allowed
  for (let s = king + step; s !== pinner + step; s += step) if (s === to) return false;
  return true;
}

/** How much the other side wins by taking the piece on `sq`. 0 if they can't, or if it isn't worth it. */
export function threatOn(pos, sq) {
  const { board } = pos;
  if (!board[sq] || typeOf(board[sq]) === KING) return 0;
  const enemy = sideOf(board[sq]) ^ 1;
  // Attackers that are pinned can't take, so lift them off the board for a moment
  const pinned = attackersOf(pos, sq, enemy)
    .filter(attacker => pinnedOff(pos, attacker, sq))
    .map(attacker => [attacker, board[attacker]]);
  for (const [attacker] of pinned) board[attacker] = 0;
  const attacker = leastAttacker(board, sq, enemy);
  const gain = attacker < 0 ? 0 : captureGain(pos, attacker, sq, false);
  for (const [square, piece] of pinned) board[square] = piece;
  return Math.max(0, gain);
}

const CERTAIN = 99999; // checkmate, or no answer at all

/**
 * The least that the side that just moved can still win with a capture, whatever the other side answers. It stops counting
 * once that is below `enough`.
 */
export function guaranteedGain(pos, enough) {
  let least = CERTAIN;
  for (const reply of pos.legal()) {
    pos.make(reply);
    const moves = pos.legal();
    const gains = moves
      .filter(isCapture)
      .map(move => captureGain(pos, moveFrom(move), moveTo(move), isEnPassant(move)));
    least = Math.min(least, !moves.length && pos.inCheck() ? CERTAIN : Math.max(0, ...gains));
    pos.unmake();
    if (least < enough) break;
  }
  return least;
}
