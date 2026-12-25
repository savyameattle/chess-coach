// Plans for endgames where one method matters more than any single move.

import * as chess from '../engine/index.js';
import { positionAfter } from './lines.js';
import { bareKing, hasMajor, passedPawns, piecesOf } from './position.js';
import { MATE_SOON, mateIn } from './score.js';
import { FILES, nameAt, oneOrMany, pieceOn } from './words.js';

// Each plan here is { title, short, text }: the headline, a few words for the arrow, and the reason.

/** The plan for a side with a king on its own to beat, or null. */
export function lastKingPlan(pos, side, analysis, bestMove) {
  if (!bareKing(pos, side ^ 1)) return null;
  if (hasMajor(pos, side)) {
    const plan = boxPlan(pos, side, bestMove);
    const mate = mateIn(analysis.score);
    if (mate > 0 && mate <= MATE_SOON) plan.text += ` Checkmate is ${mate} moves away.`;
    return plan;
  }
  if (chess.moveFrom(bestMove) !== pos.kings[side] || !passedPawns(pos, side).length) return null;
  return {
    title: 'Lead with your king',
    short: 'clears the way',
    text:
      `Walk your king to ${chess.squareName(chess.moveTo(bestMove))}. The pawn can't get through on its own. ` +
      'Your king has to go ahead of it and push theirs aside.',
  };
}

/** How to checkmate a king on its own with a queen or a rook: shrink the box it can move in. */
function boxPlan(pos, side, move) {
  const them = side ^ 1;
  const from = chess.moveFrom(move);
  const to = chess.squareName(chess.moveTo(move));
  const after = positionAfter(pos, [pos.uci(move)]);
  if (chess.typeAt(pos, from) === chess.KING) {
    const helper = piecesOf(pos, side).some(square => chess.typeAt(pos, square) === chess.QUEEN) ? 'queen' : 'rook';
    const isCloser = chess.kingDistance(...after.kings) < chess.kingDistance(...pos.kings);
    return {
      title: 'Bring your king over',
      short: isCloser ? 'closer' : `helps the ${helper}`,
      text:
        `Walk your king to ${to}. A ${helper} can't give checkmate alone. ` +
        'Your king has to help by covering the squares next to theirs.',
    };
  }

  const goes = `Your ${pieceOn(pos, from)} to ${to}.`;
  if (after.inCheck()) {
    return {
      title: 'Push their king back',
      short: 'check',
      text:
        `${goes} It gives check, so their king has to step off that line. ` +
        `Then the ${nameAt(pos, from)} works like a wall it can't cross.`,
    };
  }
  const sizeNow = kingBox(pos, them).length;
  const sizeAfter = kingBox(after, them).length;
  if (sizeAfter < sizeNow) {
    return {
      title: 'Shrink the box around their king',
      short: `box: ${sizeNow} to ${sizeAfter} squares`,
      text:
        `${goes} Their king has ${sizeNow} squares to roam in now, and only ${sizeAfter} after that. ` +
        'Keep making that box smaller, then bring your own king.',
    };
  }
  return {
    title: 'Keep their king boxed in',
    short: 'keeps the wall',
    text: `${goes} The wall stays up, and now their king has to move.`,
  };
}

/** Every square that king could still walk to without being taken. */
export function kingBox(pos, side) {
  const king = pos.kings[side];
  // Take the king off the board first: it can't hide behind itself.
  const board = pos.clone();
  board.board[king] = 0;
  const reached = new Set([king]);
  // A Set visits items added while it is being walked, so this spreads out from the king until nothing new turns up.
  for (const square of reached) {
    for (const step of chess.KING_STEPS) {
      const next = square + step;
      if (chess.isOnBoard(next) && !chess.attackersOf(board, next, side ^ 1).length) reached.add(next);
    }
  }
  return [...reached];
}

/** What to say about pushing a passed pawn: can their king still catch it? */
export function passerPlan(pos, side, move) {
  const them = side ^ 1;
  const to = chess.moveTo(move);
  const pawn = `${FILES[chess.fileOf(chess.moveFrom(move))]}-pawn`;
  const push = `Push your passed ${pawn}.`;
  const theirPieces = piecesOf(pos, them);
  const isPiece = square => chess.typeAt(pos, square) !== chess.PAWN && chess.typeAt(pos, square) !== chess.KING;
  if (theirPieces.some(isPiece)) {
    return { text: `${push} No pawn can stop it, only their king or a piece. Keep your king or a rook close to it.` };
  }
  if (theirPieces.length === 1 && areKingsFacing(pos)) {
    return {
      title: 'Use a spare pawn move',
      short: 'their king must step aside',
      text:
        `Push your ${pawn} to ${chess.squareName(to)}. The kings are face to face, and that hands them the turn, ` +
        'so theirs has to step aside. Then walk yours past it.',
    };
  }
  const stepsLeft = 7 - chess.rowFromHome(to, side);
  const lastSquare = (side === chess.WHITE ? 0x70 : 0) + chess.fileOf(to);
  if (chess.kingDistance(pos.kings[them], lastSquare) > stepsLeft + 1) {
    const moves = `${stepsLeft + 1} ${oneOrMany(stepsLeft + 1, 'move', 'moves')}`;
    return {
      title: 'Run with your pawn',
      short: 'too far to catch',
      text: `${push} It needs ${moves} to become a queen, and their king is too far away to catch it.`,
    };
  }
  return { text: `${push} Their king is close enough to chase it, so bring yours along to protect it.` };
}

/** One square between them, in a straight line: whoever has to move must give way. */
function areKingsFacing(pos) {
  const [white, black] = pos.kings;
  const files = Math.abs(chess.fileOf(white) - chess.fileOf(black));
  const rows = Math.abs(chess.rowOf(white) - chess.rowOf(black));
  return (files === 0 && rows === 2) || (files === 2 && rows === 0);
}

/** Their king is tied to your passed pawn, so push another one. Returns null if that isn't what the move does. */
export function decoyPlan(pos, side, move) {
  const from = chess.moveFrom(move);
  if (chess.gamePhase(pos) !== 'endgame' || chess.typeAt(pos, from) !== chess.PAWN) return null;
  const theirKing = pos.kings[side ^ 1];
  const lastRow = side === chess.WHITE ? 0x70 : 0;
  const watched = passedPawns(pos, side).find(
    pawn =>
      pawn !== from &&
      chess.kingDistance(theirKing, lastRow + chess.fileOf(pawn)) <= 8 - chess.rowFromHome(pawn, side) &&
      chess.kingDistance(theirKing, pawn) <= 3,
  );
  if (watched === undefined) return null;
  return {
    title: 'Use your other pawns',
    short: 'while their king is busy',
    text:
      `Their king has to stay near your passed pawn on ${chess.squareName(watched)}. While it's stuck there, ` +
      `push your ${FILES[chess.fileOf(from)]}-pawn.`,
  };
}
