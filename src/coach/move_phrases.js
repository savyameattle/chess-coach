// What a move was for, in a few words. The category comes from moveCategory.

import * as chess from '../engine/index.js';
import { freedBy } from './move_category.js';
import { CENTRE, homeMinors, threatTargets } from './position.js';
import { andList, FILES, nameAt, orList, pieceOn, takenPiece } from './words.js';

const DID = {
  develop: 'brought out a piece',
  castle: 'castled',
  center: 'pushed a centre pawn',
  free: 'moved a pawn to free a piece',
  break: 'pushed a pawn into theirs',
  rook: 'put a rook on an open file',
  passer: 'pushed your passed pawn',
  kingActive: 'brought your king forward',
  connect: 'moved your queen up',
  improve: 'moved a piece to a better square',
  attack: 'made a threat',
  regroup: 'pulled a piece back',
};

const DID_CAPTURE = { recapture: 'took back', win: 'won', capture: 'took' };

/** What you did: "took back their knight on f6". Finishes a sentence that starts with "You". */
export function didPhrase(pos, move, category, tags) {
  if (tags.includes('queenEarly')) return 'brought your queen out early';
  if (tags.includes('kingWalk')) return 'moved your king';
  if (tags.includes('flankPawn')) return 'moved a pawn on the side of the board';
  if (DID_CAPTURE[category]) {
    const to = chess.moveTo(move);
    return `${DID_CAPTURE[category]} their ${pos.board[to] ? nameAt(pos, to) : 'pawn'} on ${chess.squareName(to)}`;
  }
  const name = nameAt(pos, chess.moveFrom(move));
  return DID[category] || (name === 'pawn' ? 'pushed a pawn' : `moved your ${name}`);
}

/** What a better move was about, without naming it: "castle and get your king safe". */
export function ideaPhrase(pos, move, side, category) {
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const listPieces = (squares, join) => join(squares.map(square => pieceOn(pos, square)));
  switch (category) {
    case 'recapture':
      return `take back: their ${pieceOn(pos, to)} had just captured and could be taken`;
    case 'develop': {
      const atHome = homeMinors(pos, side);
      return atHome.length > 2
        ? `bring out a new piece, like your ${pieceOn(pos, from)}`
        : `bring out another piece${atHome.length ? ` (your ${listPieces(atHome, orList)})` : ''}`;
    }
    case 'castle':
      return 'castle and get your king safe';
    case 'free':
      return `free your ${pieceOn(pos, freedBy(pos, move, side)[0])} by moving a pawn out of its way`;
    case 'center': {
      if (!CENTRE.includes(from)) return 'put a pawn in the centre';
      // It was there already, so say where it goes and what it hits.
      const targets = threatTargets(pos, move);
      return (
        `push your pawn to ${chess.squareName(to)}` +
        (targets.length ? ` and attack their ${listPieces(targets, andList)}` : '')
      );
    }
    case 'rook':
      return `put a rook on the ${FILES[chess.fileOf(to)]}-file, where none of your pawns block it`;
    case 'break':
      return 'push a pawn into theirs to open lines';
    case 'passer':
      return 'push your passed pawn';
    case 'kingActive':
      return 'bring your king toward the centre';
    case 'connect':
      return 'connect your rooks';
    case 'improve':
      return `move your ${pieceOn(pos, from)} to a square where it does more`;
    case 'attack': {
      const targets = threatTargets(pos, move);
      return targets.length
        ? `attack their ${listPieces(targets, andList)} with your ${nameAt(pos, from)}`
        : `give check with your ${nameAt(pos, from)}`;
    }
    case 'win':
      return `win something: their ${takenPiece(pos, move)} wasn't defended enough`;
    case 'capture':
      return chess.typeAt(pos, from) === chess.PAWN && takenPiece(pos, move).startsWith('pawn')
        ? 'trade pawns'
        : 'trade pieces';
    case 'regroup':
      return `move your ${nameAt(pos, from)} to a better square`;
  }
  return 'make a quiet, safe improving move';
}
