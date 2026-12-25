// How good a position is for the side to move, without looking ahead. Scores are in hundredths of a pawn.
// Every feature is scored twice, for the middlegame and the endgame, and the two are mixed by how many pieces are left.
// The search calls this for hundreds of thousands of positions a second, so it avoids making arrays and functions as it goes.

import {
  BISHOP,
  fileOf,
  forEachPiece,
  isAt,
  isOnBoard,
  KING,
  PAWN,
  pieceCode,
  ROOK,
  rowOf,
  sideOf,
  slides,
  SQUARES,
  STEPS,
  typeOf,
  WHITE,
} from './rules.js';

/** What each type of piece is worth in trades. */
export const VALUE = [0, 100, 320, 330, 500, 900, 20000];
/** The points that players count. */
export const POINTS = [0, 1, 3, 3, 5, 9, 0];
export const MATE = 100000;

// How good each square is for each piece, seen from White's side with the last row first. Most of these follow Tomasz Michniewski's "Simplified Evaluation Function".
// prettier-ignore
const PAWN_SQUARES = [
    0,   0,   0,   0,   0,   0,   0,   0,
   50,  50,  50,  50,  50,  50,  50,  50,
   10,  10,  20,  30,  30,  20,  10,  10,
    5,   5,  10,  25,  25,  10,   5,   5,
    0,   0,   0,  20,  20,   0,   0,   0,
    5,  -5, -10,   0,   0, -10,  -5,   5,
    5,  10,  10, -20, -20,  10,  10,   5,
    0,   0,   0,   0,   0,   0,   0,   0,
];

// prettier-ignore
const PAWN_ENDGAME_SQUARES = [
   0,  0,  0,  0,  0,  0,  0,  0,
  80, 80, 80, 80, 80, 80, 80, 80,
  50, 50, 50, 50, 50, 50, 50, 50,
  30, 30, 30, 30, 30, 30, 30, 30,
  15, 15, 15, 15, 15, 15, 15, 15,
   5,  5,  5,  5,  5,  5,  5,  5,
   0,  0,  0,  0,  0,  0,  0,  0,
   0,  0,  0,  0,  0,  0,  0,  0,
];

// prettier-ignore
const KNIGHT_SQUARES = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20,   0,   0,   0,   0, -20, -40,
  -30,   0,  10,  15,  15,  10,   0, -30,
  -30,   5,  15,  20,  20,  15,   5, -30,
  -30,   0,  15,  20,  20,  15,   0, -30,
  -30,   5,  10,  15,  15,  10,   5, -30,
  -40, -20,   0,   5,   5,   0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

// prettier-ignore
const BISHOP_SQUARES = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10,   0,   0,   0,   0,   0,   0, -10,
  -10,   0,   5,  10,  10,   5,   0, -10,
  -10,   5,   5,  10,  10,   5,   5, -10,
  -10,   0,  10,  10,  10,  10,   0, -10,
  -10,  10,  10,  10,  10,  10,  10, -10,
  -10,   5,   0,   0,   0,   0,   5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

// prettier-ignore
const ROOK_SQUARES = [
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0,
];

// prettier-ignore
const QUEEN_SQUARES = [
  -20, -10, -10,  -5,  -5, -10, -10, -20,
  -10,   0,   0,   0,   0,   0,   0, -10,
  -10,   0,   5,   5,   5,   5,   0, -10,
   -5,   0,   5,   5,   5,   5,   0,  -5,
    0,   0,   5,   5,   5,   5,   0,  -5,
  -10,   5,   5,   5,   5,   5,   0, -10,
  -10,   0,   5,   0,   0,   0,   0, -10,
  -20, -10, -10,  -5,  -5, -10, -10, -20,
];

// prettier-ignore
const KING_SQUARES = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
   20,  20,   0,   0,   0,   0,  20,  20,
   20,  30,  10,   0,   0,  10,  30,  20,
];

// prettier-ignore
const KING_ENDGAME_SQUARES = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10,   0,   0, -10, -20, -30,
  -30, -10,  20,  30,  30,  20, -10, -30,
  -30, -10,  30,  40,  40,  30, -10, -30,
  -30, -10,  30,  40,  40,  30, -10, -30,
  -30, -10,  20,  30,  30,  20, -10, -30,
  -30, -30,   0,   0,   0,   0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

// What each type of piece is worth on its own, and on each square, in the middlegame and the endgame
const MIDDLEGAME = { value: [0, 100, 320, 330, 500, 900, 0] };
const ENDGAME = { value: [0, 120, 290, 320, 520, 920, 0] };
const ALL_THE_SAME = new Array(64).fill(0);
MIDDLEGAME.squares = [[], PAWN_SQUARES, KNIGHT_SQUARES, BISHOP_SQUARES, ROOK_SQUARES, QUEEN_SQUARES, KING_SQUARES];
ENDGAME.squares = [
  [],
  PAWN_ENDGAME_SQUARES,
  KNIGHT_SQUARES,
  BISHOP_SQUARES,
  ALL_THE_SAME, // a rook is as good anywhere once the board is empty
  QUEEN_SQUARES,
  KING_ENDGAME_SQUARES,
];

// How many squares a piece can usually reach, and what each one more or less is worth
const USUAL_REACH = [0, 0, 4, 7, 7, 14, 0];
MIDDLEGAME.reach = [0, 0, 4, 4, 2, 1, 0];
ENDGAME.reach = [0, 0, 4, 4, 4, 2, 0];

// A passed pawn is worth more the closer it gets. By row, from its own side.
MIDDLEGAME.passed = [0, 5, 10, 15, 25, 40, 60, 0];
ENDGAME.passed = [0, 10, 20, 35, 60, 100, 150, 0];

// How many pieces are left: 24 at the start, 0 when only pawns are
const PHASE_WEIGHT = [0, 0, 1, 1, 2, 4, 0];
const FULL_BOARD = 24;

/** How many steps a square is from the four in the middle, 0 to 6. */
export function distanceToCentre(sq) {
  const row = rowOf(sq);
  const file = fileOf(sq);
  return Math.max(3 - row, row - 4, 0) + Math.max(3 - file, file - 4, 0);
}

export const kingDistance = (a, b) => Math.max(Math.abs(rowOf(a) - rowOf(b)), Math.abs(fileOf(a) - fileOf(b)));

// What the scoring functions below work on. There is one of each, used again for every position.
const middlegame = [0, 0]; // the score of each side
const endgame = [0, 0];
const pieces = [0, 0]; // what each side's pieces are worth, without pawns
const bishops = [0, 0];
const pawnsOnFile = [new Int8Array(8), new Int8Array(8)];
const pawns = [[], []]; // squares
const rooks = [[], []];

function add(side, forMiddlegame, forEndgame) {
  middlegame[side] += forMiddlegame;
  endgame[side] += forEndgame;
}

export function evaluate(pos) {
  for (let side = 0; side < 2; side++) {
    middlegame[side] = endgame[side] = pieces[side] = bishops[side] = 0;
    pawnsOnFile[side].fill(0);
    pawns[side].length = rooks[side].length = 0;
  }
  const phase = Math.min(scorePieces(pos.board), FULL_BOARD);
  for (let side = 0; side < 2; side++) {
    if (bishops[side] >= 2) add(side, 30, 50);
    scorePawns(side);
    scoreRookFiles(side);
    scoreKingSafety(pos, side);
  }
  let score = mix(0, phase) + mopUp(pos, 0) - (mix(1, phase) + mopUp(pos, 1));
  if (canHardlyWin(score > 0 ? 0 : 1)) score /= 16;
  const TEMPO = 10; // having the move is worth a little
  return Math.trunc((pos.turn === WHITE ? score : -score) + TEMPO);
}

const mix = (side, phase) => (middlegame[side] * phase + endgame[side] * (FULL_BOARD - phase)) / FULL_BOARD;

/** Scores each piece for what it is, where it stands and how many squares it can go to. Returns how full the board is. */
function scorePieces(board) {
  let phase = 0;
  for (let i = 0; i < 64; i++) {
    const sq = SQUARES[i];
    const piece = board[sq];
    if (!piece) continue;
    const type = typeOf(piece);
    const side = sideOf(piece);
    const file = fileOf(sq);
    const place = side === WHITE ? (7 - rowOf(sq)) * 8 + file : rowOf(sq) * 8 + file;
    const extra = type === PAWN || type === KING ? 0 : reachFrom(board, sq, type, side) - USUAL_REACH[type];
    add(
      side,
      MIDDLEGAME.value[type] + MIDDLEGAME.squares[type][place] + extra * MIDDLEGAME.reach[type],
      ENDGAME.value[type] + ENDGAME.squares[type][place] + extra * ENDGAME.reach[type],
    );
    phase += PHASE_WEIGHT[type];
    if (type === PAWN) {
      pawnsOnFile[side][file]++;
      pawns[side].push(sq);
    } else {
      pieces[side] += MIDDLEGAME.value[type];
      if (type === BISHOP) bishops[side]++;
      if (type === ROOK) rooks[side].push(sq);
    }
  }
  return phase;
}

/** How many squares a piece can move to, captures included. */
function reachFrom(board, from, type, side) {
  const steps = STEPS[type];
  const keepsGoing = slides(type);
  let count = 0;
  for (let i = 0; i < steps.length; i++) {
    let to = from + steps[i];
    while (isOnBoard(to)) {
      if (board[to]) {
        if (sideOf(board[to]) !== side) count++;
        break;
      }
      count++;
      if (!keepsGoing) break;
      to += steps[i];
    }
  }
  return count;
}

function scorePawns(side) {
  const own = pawnsOnFile[side];
  for (let i = 0; i < pawns[side].length; i++) {
    const sq = pawns[side][i];
    const file = fileOf(sq);
    if (own[file] > 1) add(side, -10, -20); // two on one file get in each other's way
    const hasNeighbour = (file > 0 && own[file - 1] > 0) || (file < 7 && own[file + 1] > 0);
    if (!hasNeighbour) add(side, -10, -15); // no other pawn can protect it
    if (isPassed(sq, side)) {
      const row = side === WHITE ? rowOf(sq) : 7 - rowOf(sq);
      add(side, MIDDLEGAME.passed[row], ENDGAME.passed[row]);
    }
  }
}

/** Whether no enemy pawn can stop it or take it on the way. */
function isPassed(sq, side) {
  const enemies = pawns[side ^ 1];
  for (let i = 0; i < enemies.length; i++) {
    const isAhead = side === WHITE ? rowOf(enemies[i]) > rowOf(sq) : rowOf(enemies[i]) < rowOf(sq);
    if (isAhead && Math.abs(fileOf(enemies[i]) - fileOf(sq)) <= 1) return false;
  }
  return true;
}

function scoreRookFiles(side) {
  for (let i = 0; i < rooks[side].length; i++) {
    const file = fileOf(rooks[side][i]);
    if (pawnsOnFile[side][file]) continue;
    if (pawnsOnFile[side ^ 1][file]) {
      add(side, 10, 5);
    } else {
      add(side, 20, 10);
    }
  }
}

/** Only for the middlegame: a king at the side wants pawns in front of it, and a king in the middle is in danger. */
function scoreKingSafety(pos, side) {
  const king = pos.kings[side];
  const file = fileOf(king);
  if (file === 3 || file === 4) {
    if (pieces[side ^ 1] >= 1300) add(side, -20, 0);
    return;
  }
  const ahead = side === WHITE ? 16 : -16;
  const pawn = pieceCode(PAWN, side);
  for (let f = Math.max(0, file - 1); f <= Math.min(7, file + 1); f++) {
    const next = king - file + f + ahead;
    if (isAt(pos.board, next, pawn) || isAt(pos.board, next + ahead, pawn)) continue;
    add(side, pawnsOnFile[side][f] ? -18 : -28, 0);
  }
}

/** Against a king on its own: drive it to the edge, and bring your own king closer. */
function mopUp(pos, side) {
  const them = side ^ 1;
  if (pawns[them].length || pieces[them]) return 0;
  if (pieces[side] < 500 && !pawns[side].length) return 0;
  return 12 * distanceToCentre(pos.kings[them]) + 6 * (7 - kingDistance(pos.kings[0], pos.kings[1]));
}

/** One knight or bishop and no pawns can't give checkmate. */
const canHardlyWin = side => !pawns[side].length && pieces[side] <= 330;

/** The points of a side's pieces and pawns. */
export function material(pos, side) {
  let points = 0;
  forEachPiece(pos, (sq, piece) => {
    if (sideOf(piece) === side) points += POINTS[typeOf(piece)];
  });
  return points;
}

/** 'opening', 'middlegame' or 'endgame' */
export function gamePhase(pos) {
  let left = 0;
  forEachPiece(pos, (sq, piece) => {
    if (typeOf(piece) !== PAWN) left += MIDDLEGAME.value[typeOf(piece)];
  });
  if (left <= 2600) return 'endgame';
  return pos.full <= 10 ? 'opening' : 'middlegame';
}
