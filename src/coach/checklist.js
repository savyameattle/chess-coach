// "What's my plan?": a short checklist for the opening, middlegame or endgame that ticks itself off as you play.

import * as chess from '../engine/index.js';
import { kingBox } from './endgame_plans.js';
import {
  bareKing,
  CENTRE,
  hasMajor,
  homeMinors,
  mobility,
  openFiles,
  passedPawns,
  piecesOf,
  rooksLinked,
} from './position.js';
import { andList, FILES, oneOrMany, pieceOn } from './words.js';

/**
 * @typedef {Object} Checklist
 * @property {string} title
 * @property {Array<Item>} items
 * @property {number=} done How many are ticked. Only for the opening, where they can all be done.
 *
 * @typedef {Object} Item
 * @property {string} text
 * @property {string=} note A detail in smaller type: "2 of 2".
 * @property {Array<number>} squares What to light up when you tap it.
 * @property {boolean=} ok Done.
 * @property {boolean=} bad Something to worry about.
 */

/** The Checklist for `side` in this position. */
export function gamePlan(pos, side) {
  const phase = chess.gamePhase(pos);
  if (phase === 'opening' || (phase === 'middlegame' && homeMinors(pos, side).length >= 2)) {
    const items = openingItems(pos, side);
    return { title: 'Opening checklist', items, done: items.filter(item => item.ok).length };
  }
  if (phase === 'middlegame') return { title: 'What to look at', items: middlegameItems(pos, side).slice(0, 5) };
  if (bareKing(pos, side ^ 1) && hasMajor(pos, side)) {
    return { title: 'How to finish', items: lastKingItems(pos, side) };
  }
  return { title: 'Endgame plan', items: endgameItems(pos, side) };
}

function openingItems(pos, side) {
  const atHome = type => homeMinors(pos, side).filter(square => chess.typeAt(pos, square) === type);
  const outOfTwo = left => (left.length ? `${2 - left.length} of 2` : '');
  const knights = atHome(chess.KNIGHT);
  const bishops = atHome(chess.BISHOP);
  const king = pos.kings[side];
  const homeRow = side === chess.WHITE ? 0 : 0x70;
  const isCastled = [1, 2, 6, 7].some(file => king === homeRow + file);
  const canCastle = pos.castle & (side === chess.WHITE ? 3 : 12);
  let castling = "King can't castle any more: keep it covered";
  if (canCastle) castling = 'Castle your king';
  if (isCastled) castling = 'King castled';
  return [
    { ok: hasCentrePawn(pos, side), text: 'A pawn in the centre', squares: CENTRE },
    { ok: !knights.length, text: 'Knights out', note: outOfTwo(knights), squares: knights },
    { ok: !bishops.length, text: 'Bishops out', note: outOfTwo(bishops), squares: bishops },
    { ok: isCastled, text: castling, squares: [king] },
    { ok: rooksLinked(pos, side), text: 'Rooks protect each other', squares: piecesOfType(pos, side, chess.ROOK) },
  ];
}

/** A pawn in the centre now, or both centre pawns already moved: they may have been traded. */
function hasCentrePawn(pos, side) {
  const pawn = chess.pieceCode(chess.PAWN, side);
  const [dPawnHome, ePawnHome] = side === chess.WHITE ? [0x13, 0x14] : [0x63, 0x64];
  return (
    CENTRE.some(square => pos.board[square] === pawn) ||
    (pos.board[dPawnHome] !== pawn && pos.board[ePawnHome] !== pawn)
  );
}

function middlegameItems(pos, side) {
  const items = [];
  const listPieces = squares => andList(squares.map(square => pieceOn(pos, square)));
  const atHome = homeMinors(pos, side);
  if (atHome.length) items.push({ text: `Still at home: your ${listPieces(atHome)}`, squares: atHome });

  const yours = unprotected(pos, side);
  if (yours.length) {
    items.push({ text: `Nothing protects your ${listPieces(yours.slice(0, 2))}`, squares: yours, bad: true });
  }
  const theirs = unprotected(pos, side ^ 1);
  if (theirs.length) {
    items.push({ text: `Target: nothing protects their ${listPieces(theirs.slice(0, 2))}`, squares: theirs });
  }

  const lazy = laziestPiece(pos, side);
  if (lazy !== undefined && !atHome.includes(lazy) && mobility(pos, lazy) <= 4) {
    const moves = mobility(pos, lazy);
    items.push({
      text: `Laziest piece: your ${pieceOn(pos, lazy)}`,
      note: moves ? `${moves} ${oneOrMany(moves, 'square', 'squares')}` : 'stuck',
      squares: [lazy],
    });
  }

  const rooks = piecesOfType(pos, side, chess.ROOK);
  for (const file of rooks.length ? openFiles(pos).slice(0, 2) : []) {
    const isTaken = rooks.some(square => chess.fileOf(square) === file);
    items.push({
      ok: isTaken,
      text: isTaken
        ? `Your rook has the open ${FILES[file]}-file`
        : `The ${FILES[file]}-file is open: put a rook there`,
      squares: [0, 1, 2, 3, 4, 5, 6, 7].map(row => row * 16 + file),
    });
  }
  return items.length ? items : [{ ok: true, text: 'Everything is protected and active', squares: [] }];
}

const piecesOfType = (pos, side, type) => piecesOf(pos, side).filter(square => chess.typeAt(pos, square) === type);

/** Everything but pawns and the king that none of your own pieces protects. */
function unprotected(pos, side) {
  return piecesOf(pos, side).filter(
    square =>
      ![chess.PAWN, chess.KING].includes(chess.typeAt(pos, square)) && !chess.attackersOf(pos, square, side).length,
  );
}

/** The knight, bishop or rook with the fewest squares to go to. Rooks wake up late, so they get some slack. */
function laziestPiece(pos, side) {
  const laziness = square => mobility(pos, square) + (chess.typeAt(pos, square) === chess.ROOK ? 1.5 : 0);
  return piecesOf(pos, side)
    .filter(square => [chess.KNIGHT, chess.BISHOP, chess.ROOK].includes(chess.typeAt(pos, square)))
    .sort((a, b) => laziness(a) - laziness(b))[0];
}

/** Checkmating a king on its own with a queen or a rook. */
function lastKingItems(pos, side) {
  const box = kingBox(pos, side ^ 1);
  const distance = chess.kingDistance(...pos.kings);
  const isClose = distance <= 2;
  return [
    {
      text: 'Shrink the box around their king',
      note: `${box.length} ${oneOrMany(box.length, 'square', 'squares')}`,
      squares: box,
    },
    {
      ok: isClose,
      text: isClose ? 'Your king is close enough to help' : 'Bring your king closer',
      note: isClose ? '' : `${distance} steps apart`,
      squares: [pos.kings[side]],
    },
    { text: "Always leave it a move, unless it's checkmate", squares: [] },
  ];
}

function endgameItems(pos, side) {
  const them = side ^ 1;
  const items = [];
  const yours = furthestPassedPawn(pos, side);
  const king = kingItem(pos, side, yours);
  if (king) items.push(king);
  if (yours !== undefined) {
    items.push({
      text: `Get your pawn on ${chess.squareName(yours)} to the last row`,
      note: `${stepsToGo(yours, side)} to go`,
      squares: passedPawns(pos, side),
    });
  }
  const theirs = furthestPassedPawn(pos, them);
  if (theirs !== undefined) {
    items.push({
      text: `Stop their passed pawn on ${chess.squareName(theirs)}`,
      note: `${stepsToGo(theirs, them)} to go`,
      squares: passedPawns(pos, them),
    });
  }
  const lead = chess.material(pos, side) - chess.material(pos, them);
  if (lead >= 2) {
    items.push({
      text: `You're ${lead} points up. Trade pieces, so they have less to fight back with, and keep your pawns`,
      squares: [],
    });
  } else if (lead <= -2) {
    items.push({
      text: `You're ${-lead} points down. Trade pawns, so they have fewer that can become a queen, and keep your pieces`,
      squares: [],
    });
  }
  return items;
}

/** What your king should do. `passer` is your furthest passed pawn, if you have one. */
function kingItem(pos, side, passer) {
  const king = pos.kings[side];
  if (passer !== undefined && bareKing(pos, side ^ 1)) {
    if (stepsToGo(passer, side) <= 2) return null; // the pawn hardly needs help any more
    const leads = chess.rowFromHome(king, side) > chess.rowFromHome(passer, side);
    return {
      ok: leads,
      text: leads ? 'Your king is ahead of your pawn' : 'Get your king ahead of your pawn',
      squares: [king],
    };
  }
  const yours = chess.distanceToCentre(king);
  const theirs = chess.distanceToCentre(pos.kings[side ^ 1]);
  const isIn = yours <= 1;
  let note = `theirs is ${theirs} steps away`;
  if (theirs <= 1) note = isIn ? 'theirs is too' : 'theirs is already there';
  return {
    ok: isIn,
    text: isIn ? 'Your king is in the middle' : `Bring your king in: ${yours} steps from the middle`,
    note,
    squares: [king],
  };
}

const stepsToGo = (pawn, side) => 7 - chess.rowFromHome(pawn, side);

const furthestPassedPawn = (pos, side) =>
  passedPawns(pos, side).sort((a, b) => stepsToGo(a, side) - stepsToGo(b, side))[0];
