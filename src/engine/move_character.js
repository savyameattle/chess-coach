// What a move is like: a check, a retreat, a developing move, and how attacking it is.

import { attackersOf, attacksFrom, threatOn } from './captures.js';
import { distanceToCentre, gamePhase, VALUE } from './evaluate.js';
import {
  BISHOP,
  canStillCastle,
  fileOf,
  isCapture,
  isCastling,
  KING,
  KNIGHT,
  moveFrom,
  moveTo,
  PAWN,
  pieceCode,
  promotionOf,
  QUEEN,
  ROOK,
  rowOf,
  sideAt,
  SQUARES,
  typeAt,
  WHITE,
} from './rules.js';

/** Where each side's knights and bishops start. */
export const MINOR_HOME_SQUARES = [
  [0x01, 0x06, 0x02, 0x05],
  [0x71, 0x76, 0x72, 0x75],
];

export const isRetreat = (move, side) => rowFromHome(moveTo(move), side) < rowFromHome(moveFrom(move), side);

/** 0 for your own last row, 7 for theirs. */
export const rowFromHome = (sq, side) => (side === WHITE ? rowOf(sq) : 7 - rowOf(sq));

/**
 * What a move does, as a set of words.
 * @param {Position} pos The position before it.
 * @param {number} move
 * @return {Set<string>}
 */
export function describe(pos, move) {
  const side = pos.turn;
  const from = moveFrom(move);
  const to = moveTo(move);
  const type = typeAt(pos, from);
  const isMinor = type === KNIGHT || type === BISHOP;
  const isEndgame = gamePhase(pos) === 'endgame';
  const file = fileOf(to);
  const row = rowOf(to);

  const tags = {
    castle: isCastling(move),
    capture: isCapture(move),
    promote: promotionOf(move) !== 0,
    develop: isMinor && MINOR_HOME_SQUARES[side].includes(from),
    queenEarly: type === QUEEN && pos.full <= 8 && minorsAtHome(pos, side) >= 2,
    retreat: type !== PAWN && type !== KING && isRetreat(move, side),
    advance: type !== PAWN && rowFromHome(to, side) >= 4 && rowFromHome(from, side) < 4,
    center: (file === 3 || file === 4) && (row === 3 || row === 4),
    flankPawn: type === PAWN && (file <= 1 || file >= 6) && !isCapture(move) && !isEndgame,
    ...(type === KING && !isCastling(move) && describeKingMove(pos, from, to, isEndgame)),
    ...(type === ROOK && describeRookMove(pos, from, to)),
    ...(type === PAWN && describePawnMove(pos, from, to)),
    ...describeResult(pos, move),
  };
  return new Set(Object.keys(tags).filter(tag => tags[tag]));
}

const minorsAtHome = (pos, side) =>
  MINOR_HOME_SQUARES[side].filter(
    sq => sideAt(pos, sq) === side && (typeAt(pos, sq) === KNIGHT || typeAt(pos, sq) === BISHOP),
  ).length;

function describeKingMove(pos, from, to, isEndgame) {
  const side = pos.turn;
  if (isEndgame) return { kingActive: distanceToCentre(to) < distanceToCentre(from) };
  const goesForward = rowFromHome(to, side) > rowFromHome(from, side);
  return { kingWalk: !pos.inCheck() && (goesForward || canStillCastle(pos, side)) };
}

/** Whether a rook moves to a file without your own pawns ("semi-open"), or without any ("open"). */
function describeRookMove(pos, from, to) {
  if (fileOf(from) === fileOf(to)) return {};
  const pawns = SQUARES.filter(sq => fileOf(sq) === fileOf(to) && typeAt(pos, sq) === PAWN);
  if (pawns.some(sq => sideAt(pos, sq) === pos.turn)) return {};
  return pawns.length ? { rookSemiOpen: true } : { rookOpen: true };
}

function describePawnMove(pos, from, to) {
  const side = pos.turn;
  const enemyPawn = pieceCode(PAWN, side ^ 1);
  const isInTheWay = sq =>
    pos.board[sq] === enemyPawn &&
    Math.abs(fileOf(sq) - fileOf(to)) <= 1 &&
    rowFromHome(sq, side) > rowFromHome(from, side);
  const ahead = to + (side === WHITE ? 16 : -16);
  return {
    passer: !SQUARES.some(isInTheWay),
    pawnBreak: pos.board[ahead - 1] === enemyPawn || pos.board[ahead + 1] === enemyPawn,
  };
}

/** What is true once the move has been played. */
function describeResult(pos, move) {
  const them = pos.turn ^ 1;
  const to = moveTo(move);
  if (!pos.make(move)) return {};
  const worth = VALUE[typeAt(pos, to)];
  const isGoodTarget = sq =>
    pos.board[sq] &&
    sideAt(pos, sq) === them &&
    typeAt(pos, sq) !== KING &&
    (VALUE[typeAt(pos, sq)] > worth || !attackersOf(pos, sq, them).length);
  const result = {
    check: pos.inCheck(),
    attack: attacksFrom(pos, to).some(isGoodTarget),
    hangsMover: threatOn(pos, to) >= 200,
  };
  pos.unmake();
  return result;
}

const AGGRESSION = {
  capture: 1,
  check: 1,
  advance: 1,
  attack: 1,
  pawnBreak: 0.5,
  flankPawn: -0.5,
  retreat: -1,
};

/** How attacking a move is, from its tags. Below 0 is defensive. */
export const aggressionOf = tags => [...tags].reduce((sum, tag) => sum + (AGGRESSION[tag] || 0), 0);
