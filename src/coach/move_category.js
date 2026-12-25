// Sorts moves by what they are for: developing a piece, castling, winning something, and so on.

import * as chess from '../engine/index.js';
import { isRecapture, positionAfter } from './lines.js';
import { homeMinors, mobility, piecesOf, rooksSplitByQueen } from './position.js';

/** The categories with a lesson in them. For the others, the coach just says what the move does. */
export const INSTRUCTIVE = new Set([
  'recapture',
  'win',
  'castle',
  'develop',
  'free',
  'center',
  'connect',
  'rook',
  'break',
  'passer',
  'kingActive',
  'improve',
  'attack',
]);

/** One of INSTRUCTIVE, or 'capture' (a trade), 'regroup' (a piece pulled back) or 'quiet'. */
export function moveCategory(pos, move, side) {
  const tags = chess.describe(pos, move);
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const type = chess.typeAt(pos, from);
  const isCapture = tags.has('capture');
  if (tags.has('castle')) return 'castle';
  if (isCapture && isRecapture(pos, move)) return 'recapture';
  if (isCapture && chess.captureGain(pos, from, to, chess.isEnPassant(move)) >= 100) return 'win';
  if (tags.has('develop')) return 'develop';
  if (type === chess.PAWN) {
    const category = pawnCategory(pos, move, side, tags);
    if (category) return category;
  }
  if (tags.has('rookOpen') || tags.has('rookSemiOpen')) return 'rook';
  if (tags.has('kingActive')) return 'kingActive';
  if (type === chess.QUEEN && connectsRooks(pos, from, side)) return 'connect';
  if (isCapture) return 'capture';
  if (tags.has('check') || tags.has('attack')) return 'attack';
  if (type !== chess.PAWN && type !== chess.KING) {
    const after = positionAfter(pos, [pos.uci(move)]);
    if (mobility(after, to) >= mobility(pos, from) + 3) return 'improve';
  }
  return tags.has('retreat') ? 'regroup' : 'quiet';
}

function pawnCategory(pos, move, side, tags) {
  const phase = chess.gamePhase(pos);
  const isCapture = tags.has('capture');
  if (tags.has('center') && phase === 'opening' && !isCapture) return 'center';
  if (phase !== 'endgame' && freedBy(pos, move, side).length) return 'free';
  if (tags.has('passer') && phase === 'endgame') return 'passer';
  if (tags.has('pawnBreak') && !isCapture) return 'break';
  if (tags.has('passer') && chess.rowFromHome(chess.moveTo(move), side) >= 4) return 'passer';
  return '';
}

/** The queen leaves the back row, where it was the last thing between the two rooks. */
function connectsRooks(pos, from, side) {
  return (
    chess.gamePhase(pos) !== 'endgame' &&
    chess.rowFromHome(from, side) === 0 &&
    !homeMinors(pos, side).length &&
    rooksSplitByQueen(pos, side, from)
  );
}

/** The bishops that were boxed in and get a way out when this move is played. */
export function freedBy(pos, move, side) {
  const stuck = piecesOf(pos, side).filter(
    square => chess.typeAt(pos, square) === chess.BISHOP && mobility(pos, square) <= 2,
  );
  if (!stuck.length) return [];
  const after = positionAfter(pos, [pos.uci(move)]);
  return stuck.filter(square => after.board[square] && mobility(after, square) >= mobility(pos, square) + 2);
}
