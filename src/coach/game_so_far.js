// Looking back through the game: the position before each move, and what the moves were called.

import * as chess from '../engine/index.js';
import { positionAfter } from './lines.js';
import { moveWords, uncapitalise } from './words.js';

const knownPositions = new WeakMap(); // by context, because several questions need the same list

/** The position before each move, and the one now. */
export function positionsSoFar(context) {
  let positions = knownPositions.get(context);
  if (!positions) {
    positions = [new chess.Position(context.fen0)];
    for (const uci of context.moves) positions.push(positionAfter(positions[positions.length - 1], [uci]));
    knownPositions.set(context, positions);
  }
  return positions;
}

export const moveNumberAt = (context, ply) => positionsSoFar(context)[ply].full;

/** "knight to f3" */
export function playedWords(context, ply) {
  const pos = positionsSoFar(context)[ply];
  return uncapitalise(moveWords(pos, pos.fromUci(context.moves[ply])));
}

/** Your moves so far, judged. */
export const yourRecords = ({ recs, moves }) =>
  Object.values(recs || {})
    .filter(record => record && moves[record.ply] === record.uci)
    .sort((a, b) => a.ply - b.ply);
