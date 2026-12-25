// Why a move you tried isn't allowed.

import * as chess from '../engine/index.js';
import { HOW_IT_MOVES } from '../coach/word_questions.js';

/** Returns an empty string when there's nothing useful to say, as when you were only picking another piece. */
export function whyNotAllowed(pos, from, to, isDragged) {
  const piece = pos.board[from];
  const type = chess.typeOf(piece);
  const side = chess.sideOf(piece);
  const isOwnPiece = pos.board[to] && chess.sideAt(pos, to) === side;
  if (!piece || side !== pos.turn || isOwnPiece) return '';
  if (pos.inCheck()) {
    return "You're in check, so you have to deal with that first: move the king, block, or take the checking piece.";
  }
  if (couldReach(pos, from, to)) {
    if (type === chess.KING) return 'Your king would be in check there.';
    return `That ${chess.PIECE_NAMES[type]} is pinned: moving it would leave your king in check.`;
  }
  if (type === chess.KING && isCastlingTry(from, to)) {
    return chess.canStillCastle(pos, side)
      ? "You can't castle yet: the squares between must be empty, and the king can't cross a square they attack."
      : "You can't castle any more: the king or rook has already moved.";
  }
  return isDragged ? HOW_IT_MOVES[type] : '';
}

/** Whether the piece moves that way, never mind the king. */
function couldReach(pos, from, to) {
  const isPawnStep = chess.typeAt(pos, from) === chess.PAWN && !pos.board[to];
  if (!isPawnStep) return chess.attacksFrom(pos, from).includes(to);
  const side = chess.sideAt(pos, from);
  const forward = side === chess.WHITE ? 16 : -16;
  if (to === from + forward) return true;
  return to === from + 2 * forward && !pos.board[from + forward] && chess.rowFromHome(from, side) === 1;
}

const isCastlingTry = (from, to) =>
  chess.rowOf(from) === chess.rowOf(to) && Math.abs(chess.fileOf(to) - chess.fileOf(from)) === 2;
